import { EventEmitter } from 'events'
import { PassThrough } from 'stream'
import { readFileSync } from 'fs'
import { join } from 'path'
import type { ChildProcessWithoutNullStreams } from 'child_process'
import { describe, expect, it } from 'vitest'
import { AcpAgyAdapter, type AcpPermissionAsk } from '../src/main/services/agent/acpAdapter'
import {
  buildAcpArgs,
  decidePermission,
  isAgentSlashCommand,
  mapAcpUpdate,
  parseAcpLine,
  pickPermissionOption,
  stepIndexOf
} from '../src/main/services/agent/acpProtocol'
import { AgentRouter } from '../src/main/services/agent/agentRouter'
import type { AgyStreamEvent, SendPromptPayload } from '@ehub/shared/types'

// ---- ACP server giả: phát lại các dòng NDJSON đã ghi từ `agy acp` 1.5.31 chạy thật ----

const FIXTURES = join(__dirname, 'fixtures', 'acp')
const readJson = (name: string): Record<string, unknown> =>
  JSON.parse(readFileSync(join(FIXTURES, name), 'utf8')) as Record<string, unknown>
const readLines = (name: string): string[] =>
  readFileSync(join(FIXTURES, name), 'utf8').split('\n').filter((l) => l.trim())

type PromptScript = string | { hold: true } | { lines: string[] }

interface FakeServer {
  proc: ChildProcessWithoutNullStreams
  args: string[]
  received: Array<Record<string, unknown>>
  killed: () => boolean
  methods: () => string[]
}

interface FakeOptions {
  /** Kịch bản cho từng `session/prompt` theo thứ tự (tên tệp fixture hoặc tùy biến). */
  prompts: PromptScript[]
  /** session/load trả lỗi (phiên cũ không còn). */
  loadFails?: boolean
  /** Huỷ chậm 40 ms và từ chối lời nhắc mới trong lúc đang huỷ (như agy 1.5.31 thật). */
  slowCancel?: boolean
  /** Lõi phớt lờ session/cancel (treo). */
  ignoreCancel?: boolean
  /** Lỗi JSON-RPC thay cho kết quả của lượt đầu. */
  promptError?: string
}

const tick = (): Promise<void> => new Promise((r) => setImmediate(r))
const waitFor = async (cond: () => boolean, ms = 2000): Promise<void> => {
  const start = Date.now()
  while (!cond()) {
    if (Date.now() - start > ms) throw new Error('hết thời gian chờ')
    await new Promise((r) => setTimeout(r, 5))
  }
}

function createFakeAcp(args: string[], opts: FakeOptions): FakeServer {
  const ee = new EventEmitter() as ChildProcessWithoutNullStreams
  const stdin = new PassThrough()
  const stdout = new PassThrough()
  const stderr = new PassThrough()
  const received: Array<Record<string, unknown>> = []
  const shared = (opts as FakeOptions & { _n?: { i: number } })
  shared._n ??= { i: 0 }
  const counter = shared._n
  const state = { killed: false, sessionId: 'SID-1', busy: false }
  const queue: Array<{ id: number; script: PromptScript; index: number }> = []
  const replyWaiters = new Map<string | number, () => void>()
  let held: { id: number } | null = null
  let cancelling = false

  const out = (obj: unknown): void => {
    stdout.write((typeof obj === 'string' ? obj : JSON.stringify(obj)) + '\n')
  }
  const subst = (line: string, promptId?: number): string =>
    line.replaceAll('SID', state.sessionId).replaceAll('"__PROMPT_ID__"', String(promptId))

  async function playPrompt(item: { id: number; script: PromptScript; index: number }): Promise<void> {
    state.busy = true
    if (typeof item.script === 'object' && 'hold' in item.script) {
      out({
        jsonrpc: '2.0',
        method: 'session/update',
        params: {
          sessionId: state.sessionId,
          update: { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'đang viết…' }, messageId: 'step-1' }
        }
      })
      held = { id: item.id }
      return // chờ session/cancel
    }
    if (opts.promptError && item.index === 0) {
      out({ jsonrpc: '2.0', id: item.id, error: { code: -32000, message: opts.promptError } })
      state.busy = false
      return
    }
    const lines = typeof item.script === 'string' ? readLines(item.script) : item.script.lines
    for (const raw of lines) {
      const line = subst(raw, item.id)
      await tick()
      const parsed = JSON.parse(line) as { method?: string; id?: string | number }
      // Đăng ký chờ phản hồi TRƯỚC khi ghi: stream có thể phát dữ liệu đồng bộ.
      const waitReply =
        parsed.method === 'session/request_permission' && parsed.id !== undefined
          ? new Promise<void>((resolve) => replyWaiters.set(parsed.id as string | number, resolve))
          : null
      out(line)
      if (waitReply) await waitReply
    }
    state.busy = false
    next()
  }

  function next(): void {
    if (state.busy) return
    const item = queue.shift()
    if (item) void playPrompt(item)
  }

  function handle(msg: Record<string, unknown>): void {
    received.push(msg)
    const id = msg.id as number | string | undefined
    const method = msg.method as string | undefined
    if (!method) {
      if (id !== undefined) replyWaiters.get(id)?.()
      return
    }
    switch (method) {
      case 'initialize':
        return out({ jsonrpc: '2.0', id, result: readJson('initialize.json') })
      case 'session/new':
        return out({ jsonrpc: '2.0', id, result: { ...readJson('session-new.json'), sessionId: state.sessionId } })
      case 'session/load': {
        if (opts.loadFails) return out({ jsonrpc: '2.0', id, error: { code: -32602, message: 'Session not found' } })
        const requested = (msg.params as { sessionId: string }).sessionId
        state.sessionId = requested
        for (const line of readLines('load-replay.ndjson')) out(subst(line))
        return out({ jsonrpc: '2.0', id, result: { ...readJson('session-new.json'), sessionId: requested } })
      }
      case 'session/set_mode':
      case 'session/set_model':
      case 'session/set_config_option':
        return out({ jsonrpc: '2.0', id, result: {} })
      case 'session/prompt': {
        if (cancelling) {
          return out({
            jsonrpc: '2.0',
            id,
            error: { code: -32603, message: 'the running prompt is being cancelled; wait for it to finish' }
          })
        }
        const script = opts.prompts[counter.i] ?? 'simple.ndjson'
        queue.push({ id: id as number, script, index: counter.i++ })
        return next()
      }
      case 'session/cancel':
        if (held && !opts.ignoreCancel) {
          const h = held
          held = null
          const finish = (): void => {
            cancelling = false
            out({
              jsonrpc: '2.0',
              id: h.id,
              result: { stopReason: 'cancelled', usage: { inputTokens: 1, outputTokens: 1, thoughtTokens: 0, cachedReadTokens: 0, totalTokens: 2 } }
            })
            state.busy = false
            next()
          }
          if (opts.slowCancel) {
            cancelling = true
            setTimeout(finish, 40)
          } else finish()
        }
        return
    }
  }

  let buf = ''
  stdin.on('data', (c: Buffer) => {
    buf += c.toString('utf8')
    const lines = buf.split('\n')
    buf = lines.pop() ?? ''
    for (const l of lines) if (l.trim()) handle(JSON.parse(l) as Record<string, unknown>)
  })

  Object.assign(ee, {
    stdin,
    stdout,
    stderr,
    exitCode: null,
    killed: false,
    kill: () => {
      state.killed = true
      ;(ee as unknown as { killed: boolean }).killed = true
      ee.emit('exit', null, 'SIGTERM')
      ee.emit('close', null, 'SIGTERM')
      return true
    }
  })
  return {
    proc: ee,
    args,
    received,
    killed: () => state.killed,
    methods: () => received.map((m) => String(m.method ?? 'response'))
  }
}

function makePayload(overrides?: Partial<SendPromptPayload>): SendPromptPayload {
  return {
    conversationId: 'conv-1',
    messageId: 'msg-1',
    projectPath: 'C:\\proj',
    prompt: 'Xin chào',
    computerUseEnabled: false,
    mode: 'default',
    ...overrides
  }
}

function setup(
  opts: FakeOptions,
  adapterOpts?: {
    requestPermission?: (ask: AcpPermissionAsk) => Promise<{ allow: boolean; always?: boolean }>
    getMaxParallel?: () => number
    cancelGraceMs?: number
  }
): { adapter: AcpAgyAdapter; spawned: FakeServer[] } {
  const spawned: FakeServer[] = []
  const adapter = new AcpAgyAdapter({
    resolveBinaryFn: async () => 'C:\\App\\agy.exe',
    spawnFn: ((_bin: string, args: string[]) => {
      const fake = createFakeAcp(args, opts)
      spawned.push(fake)
      return fake.proc
    }) as unknown as typeof import('child_process').spawn,
    ...adapterOpts
  })
  return { adapter, spawned }
}

function collect(): { events: AgyStreamEvent[]; on: (e: AgyStreamEvent) => void } {
  const events: AgyStreamEvent[] = []
  return { events, on: (e) => events.push(e) }
}
const ofType = <T extends AgyStreamEvent['type']>(
  events: AgyStreamEvent[],
  type: T
): Array<Extract<AgyStreamEvent, { type: T }>> =>
  events.filter((e): e is Extract<AgyStreamEvent, { type: T }> => e.type === type)
const finished = (events: AgyStreamEvent[]): boolean =>
  events.some((e) => e.type === 'result' || e.type === 'error' || e.type === 'aborted')

// ---- Kiểm thử ----

describe('AcpAgyAdapter: lượt trả lời đơn giản', () => {
  it('bắt tay ACP rồi phát text_delta, tiêu đề, mức dùng ngữ cảnh và kết quả', async () => {
    const { adapter, spawned } = setup({ prompts: ['simple.ndjson'] })
    const c = collect()
    await adapter.sendPrompt(makePayload(), undefined, c.on)
    await waitFor(() => finished(c.events))

    expect(spawned[0].args).toEqual(['acp'])
    expect(spawned[0].args).not.toContain('--dangerously-skip-permissions')
    expect(spawned[0].methods().slice(0, 3)).toEqual(['initialize', 'session/new', 'session/set_mode'])
    const init = spawned[0].received[0] as { params: { protocolVersion: number } }
    expect(init.params.protocolVersion).toBe(1)

    const initEv = ofType(c.events, 'init')[0]
    expect(initEv.agyConversationId).toBe('SID-1')
    expect(ofType(c.events, 'session_title')[0].title).toBe('One-Word Greeting Response')
    expect(ofType(c.events, 'usage_update').some((u) => u.used === 10231 && u.size === 1048576)).toBe(true)
    expect(ofType(c.events, 'text_delta').map((e) => e.delta).join('')).toBe('xin chào')

    const result = ofType(c.events, 'result')[0]
    expect(result.status).toBe('SUCCESS')
    expect(result.response).toBe('xin chào')
    expect(result.agyConversationId).toBe('SID-1')
    expect(result.usage).toEqual({
      inputTokens: 10133,
      outputTokens: 98,
      thinkingTokens: 95,
      cacheReadTokens: 0,
      totalTokens: 10231
    })
    expect(ofType(c.events, 'thinking_done')[0].thinkingTokens).toBe(95)
  })

  it('lời nhắc gồm hướng dẫn phiên và nội dung người dùng; lệnh /compact gửi nguyên văn', async () => {
    const { adapter, spawned } = setup({ prompts: ['simple.ndjson', 'simple.ndjson'] })
    const c = collect()
    await adapter.sendPrompt(makePayload({ prompt: 'Soạn công văn' }), undefined, c.on)
    await waitFor(() => finished(c.events))
    const first = spawned[0].received.find((m) => m.method === 'session/prompt') as {
      params: { prompt: Array<{ text: string }> }
    }
    expect(first.params.prompt[0].text).toContain('Quy tắc soạn thảo văn bản')
    expect(first.params.prompt[0].text).toContain('Soạn công văn')

    const c2 = collect()
    await adapter.sendPrompt(
      makePayload({ messageId: 'msg-2', prompt: '/compact', agyConversationId: 'SID-1' }),
      undefined,
      c2.on
    )
    await waitFor(() => finished(c2.events))
    const prompts = spawned[0].received.filter((m) => m.method === 'session/prompt') as Array<{
      params: { prompt: Array<{ text: string }> }
    }>
    expect(prompts).toHaveLength(2)
    expect(prompts[1].params.prompt[0].text).toBe('/compact')
    expect(spawned).toHaveLength(1) // dùng lại cùng tiến trình
  })

  it('áp mô hình và chế độ qua session/set_model, session/set_mode', async () => {
    const { adapter, spawned } = setup({ prompts: ['simple.ndjson'] })
    const c = collect()
    await adapter.sendPrompt(makePayload({ modelId: 'claude-sonnet-5-5-low', mode: 'plan' }), undefined, c.on)
    await waitFor(() => finished(c.events))
    const mode = spawned[0].received.find((m) => m.method === 'session/set_mode') as { params: { modeId: string } }
    const model = spawned[0].received.find((m) => m.method === 'session/set_model') as { params: { modelId: string } }
    expect(mode.params.modeId).toBe('plan')
    expect(model.params.modelId).toBe('claude-sonnet-5-5-low')
  })

  it('đổi lỗi quá tải của máy chủ thành thông báo thân thiện', async () => {
    const { adapter } = setup({
      prompts: ['simple.ndjson'],
      promptError: 'transport error (Unavailable, HTTP 503): No capacity available for model'
    })
    // lượt thứ nhất của fake là chỉ số 1 sau khi tăng; cho promptError áp dụng ngay lượt đầu
    const c = collect()
    await adapter.sendPrompt(makePayload(), undefined, c.on)
    await waitFor(() => finished(c.events))
    const err = ofType(c.events, 'error')[0]
    expect(err.error).toContain('quá tải')
  })
})

describe('AcpAgyAdapter: công cụ và suy nghĩ', () => {
  it('tách agent_thought_chunk khỏi câu trả lời và gom tool_call thành tool_update', async () => {
    const { adapter } = setup({ prompts: ['tools.ndjson'] }, {})
    const c = collect()
    await adapter.sendPrompt(makePayload({ mode: 'accept-edits' }), undefined, c.on)
    await waitFor(() => finished(c.events))

    const thoughts = ofType(c.events, 'thinking_delta')
    expect(thoughts.length).toBeGreaterThanOrEqual(2)
    const text = ofType(c.events, 'text_delta').map((e) => e.delta).join('')
    expect(text).not.toContain('Targeted text file')
    expect(text).toContain('note.txt')

    const tools = ofType(c.events, 'tool_update').map((e) => e.toolCall)
    const read = tools.filter((t) => t.toolName === 'read_file')
    expect(read.map((t) => t.state)).toEqual(['ACTIVE', 'DONE'])
    expect(read[0].stepIndex).toBe(read[1].stepIndex)
    expect(read[1].output).toContain('xin chao')
    const write = tools.filter((t) => t.toolName === 'write_file')
    expect(write.map((t) => t.state)).toEqual(['ACTIVE', 'DONE'])
    expect(write[0].stepIndex).not.toBe(read[0].stepIndex)
    expect(write[0].parameters).toMatchObject({ Content: 'xin chao', Overwrite: true })
    expect(ofType(c.events, 'result')).toHaveLength(1)
  })
})

describe('AcpAgyAdapter: session/request_permission', () => {
  it('hỏi cán bộ khi chạy lệnh và trả đúng phương án cho lõi (cho phép)', async () => {
    const asks: AcpPermissionAsk[] = []
    const { adapter, spawned } = setup(
      { prompts: ['permission.ndjson'] },
      {
        requestPermission: async (ask) => {
          asks.push(ask)
          return { allow: true }
        }
      }
    )
    const c = collect()
    await adapter.sendPrompt(makePayload(), undefined, c.on)
    await waitFor(() => finished(c.events))

    expect(asks).toHaveLength(1)
    expect(asks[0]).toMatchObject({ conversationId: 'conv-1', messageId: 'msg-1', toolName: 'run_command', kind: 'execute' })
    const reply = spawned[0].received.find((m) => m.id === '1') as {
      result: { outcome: { outcome: string; optionId: string } }
    }
    expect(reply.result.outcome).toEqual({ outcome: 'selected', optionId: 'allow' })
    expect(ofType(c.events, 'result')).toHaveLength(1)
  })

  it('từ chối khi cán bộ bấm Không cho phép, và khi chưa có hàm hỏi', async () => {
    const denied = setup({ prompts: ['permission.ndjson'] }, { requestPermission: async () => ({ allow: false }) })
    const c = collect()
    await denied.adapter.sendPrompt(makePayload(), undefined, c.on)
    await waitFor(() => finished(c.events))
    const reply = denied.spawned[0].received.find((m) => m.id === '1') as {
      result: { outcome: { optionId: string } }
    }
    expect(reply.result.outcome.optionId).toBe('deny')

    const noHandler = setup({ prompts: ['permission.ndjson'] })
    const c2 = collect()
    await noHandler.adapter.sendPrompt(makePayload(), undefined, c2.on)
    await waitFor(() => finished(c2.events))
    const reply2 = noHandler.spawned[0].received.find((m) => m.id === '1') as {
      result: { outcome: { optionId: string } }
    }
    expect(reply2.result.outcome.optionId).toBe('deny')
  })

  it('lượt không người duyệt tự từ chối lệnh, không hỏi ai', async () => {
    let asked = 0
    const { adapter, spawned } = setup(
      { prompts: ['permission.ndjson'] },
      {
        requestPermission: async () => {
          asked++
          return { allow: true }
        }
      }
    )
    const c = collect()
    await adapter.sendPrompt(makePayload({ unattended: true }), undefined, c.on)
    await waitFor(() => finished(c.events))
    expect(asked).toBe(0)
    const reply = spawned[0].received.find((m) => m.id === '1') as { result: { outcome: { optionId: string } } }
    expect(reply.result.outcome.optionId).toBe('deny')
  })
})

describe('decidePermission / pickPermissionOption', () => {
  const chat = { unattended: false, computerUseEnabled: false, mode: 'default' as const }
  it('đọc tệp tự cho phép; chạy lệnh và ghi tệp phải hỏi; sửa tệp tự cho phép khi "Tự sửa tệp"', () => {
    expect(decidePermission({ name: 'read_file', kind: 'read' }, chat)).toBe('allow')
    expect(decidePermission({ name: 'run_command', kind: 'execute' }, chat)).toBe('ask')
    expect(decidePermission({ name: 'write_file', kind: 'edit' }, chat)).toBe('ask')
    expect(decidePermission({ name: 'write_file', kind: 'edit' }, { ...chat, mode: 'accept-edits' })).toBe('allow')
    expect(decidePermission({ name: 'run_command', kind: 'execute' }, { ...chat, mode: 'accept-edits' })).toBe('ask')
  })
  it('công cụ điều khiển máy chỉ cho phép khi bật Điều khiển máy; công cụ văn phòng luôn được', () => {
    expect(decidePermission({ name: 'desktop_click', kind: 'other' }, chat)).toBe('deny')
    expect(decidePermission({ name: 'desktop_ask_user', kind: 'other' }, chat)).toBe('allow')
    expect(decidePermission({ name: 'desktop_click', kind: 'other' }, { ...chat, computerUseEnabled: true })).toBe('allow')
    expect(decidePermission({ name: 'egovai-desktop/xlsx_read_range', kind: 'other' }, chat)).toBe('allow')
  })
  it('không người duyệt: chỉ đọc', () => {
    const un = { ...chat, unattended: true }
    expect(decidePermission({ name: 'read_file', kind: 'read' }, un)).toBe('allow')
    expect(decidePermission({ name: 'xlsx_read_range', kind: 'other' }, un)).toBe('allow')
    expect(decidePermission({ name: 'write_file', kind: 'edit' }, un)).toBe('deny')
    expect(decidePermission({ name: 'run_command', kind: 'execute' }, un)).toBe('deny')
  })
  it('chọn phương án theo kind', () => {
    const opts = [
      { optionId: 'a', kind: 'allow_once' },
      { optionId: 'b', kind: 'allow_always' },
      { optionId: 'c', kind: 'reject_once' }
    ]
    expect(pickPermissionOption(opts, true)).toBe('a')
    expect(pickPermissionOption(opts, true, true)).toBe('b')
    expect(pickPermissionOption(opts, false)).toBe('c')
    expect(pickPermissionOption([], true)).toBeNull()
  })
})

describe('AcpAgyAdapter: session/load', () => {
  it('mở lại hội thoại bằng session/load, không phát lại lịch sử ra giao diện', async () => {
    const { adapter, spawned } = setup({ prompts: ['simple.ndjson'] })
    const c = collect()
    await adapter.sendPrompt(makePayload({ agyConversationId: 'OLD-SESSION' }), undefined, c.on)
    await waitFor(() => finished(c.events))
    const methods = spawned[0].methods()
    expect(methods).toContain('session/load')
    expect(methods).not.toContain('session/new')
    const load = spawned[0].received.find((m) => m.method === 'session/load') as {
      params: { sessionId: string; cwd: string }
    }
    expect(load.params.sessionId).toBe('OLD-SESSION')
    expect(load.params.cwd).toBe('C:\\proj')
    // Lịch sử phát lại (câu hỏi cũ, kết quả công cụ cũ) không lọt vào lượt mới.
    expect(ofType(c.events, 'tool_update')).toHaveLength(0)
    expect(ofType(c.events, 'text_delta').map((e) => e.delta).join('')).toBe('xin chào')
    expect(ofType(c.events, 'result')[0].agyConversationId).toBe('OLD-SESSION')
  })

  it('phiên cũ không còn thì mở phiên mới và báo cho cán bộ', async () => {
    const { adapter, spawned } = setup({ prompts: ['simple.ndjson'], loadFails: true })
    const c = collect()
    await adapter.sendPrompt(makePayload({ agyConversationId: 'GONE' }), undefined, c.on)
    await waitFor(() => finished(c.events))
    expect(spawned[0].methods()).toEqual(expect.arrayContaining(['session/load', 'session/new']))
    expect(ofType(c.events, 'status').some((s) => s.message.includes('bắt đầu phiên mới'))).toBe(true)
    expect(ofType(c.events, 'result')[0].agyConversationId).toBe('SID-1')
  })
})

describe('AcpAgyAdapter: Dừng và gửi thêm lời nhắc giữa lượt', () => {
  it('Dừng gửi session/cancel và không báo kết quả/lỗi cho lượt đã huỷ', async () => {
    const { adapter, spawned } = setup({ prompts: [{ hold: true }, 'simple.ndjson'] })
    const c = collect()
    await adapter.sendPrompt(makePayload(), undefined, c.on)
    await waitFor(() => ofType(c.events, 'text_delta').length > 0)
    expect(adapter.abort('conv-1')).toBe(true)
    await waitFor(() => spawned[0].methods().includes('session/cancel'))
    await tick()
    expect(c.events.some((e) => e.type === 'result' || e.type === 'error')).toBe(false)
    expect(spawned[0].killed()).toBe(false) // phiên vẫn dùng lại được

    const c2 = collect()
    await adapter.sendPrompt(
      makePayload({ messageId: 'msg-2', agyConversationId: 'SID-1' }),
      undefined,
      c2.on
    )
    await waitFor(() => finished(c2.events))
    expect(ofType(c2.events, 'result')).toHaveLength(1)
    expect(spawned).toHaveLength(1)
  })

  it('lời nhắc gửi ngay sau khi Dừng được giữ lại đến khi lượt huỷ kết thúc (lõi từ chối nhận sớm)', async () => {
    const { adapter, spawned } = setup({ prompts: [{ hold: true }, 'simple.ndjson'], slowCancel: true })
    const c = collect()
    await adapter.sendPrompt(makePayload(), undefined, c.on)
    await waitFor(() => ofType(c.events, 'text_delta').length > 0)
    adapter.abort('conv-1')
    const c2 = collect()
    await adapter.sendPrompt(makePayload({ messageId: 'msg-2', agyConversationId: 'SID-1' }), undefined, c2.on)
    await waitFor(() => finished(c2.events))
    expect(ofType(c2.events, 'error')).toHaveLength(0)
    expect(ofType(c2.events, 'result')).toHaveLength(1)
    expect(spawned[0].methods().filter((m) => m === 'session/prompt')).toHaveLength(2)
  })

  it('dừng cứng tiến trình khi lõi không trả lời huỷ kịp', async () => {
    const { adapter, spawned } = setup({ prompts: [{ hold: true }], ignoreCancel: true }, { cancelGraceMs: 30 })
    const c = collect()
    await adapter.sendPrompt(makePayload(), undefined, c.on)
    await waitFor(() => ofType(c.events, 'text_delta').length > 0)
    expect(adapter.abort('conv-1')).toBe(true)
    await waitFor(() => spawned[0].killed())
    expect(adapter.isRunning('conv-1')).toBe(false)
    expect(c.events.some((e) => e.type === 'error' || e.type === 'result')).toBe(false)
  })

  it('gửi thêm lời nhắc khi lõi đang làm: xếp nối đuôi cùng phiên, mỗi lượt đúng messageId', async () => {
    const { adapter, spawned } = setup({ prompts: ['tools.ndjson', 'simple.ndjson'] })
    const c1 = collect()
    const c2 = collect()
    await adapter.sendPrompt(makePayload({ mode: 'accept-edits' }), undefined, c1.on)
    await waitFor(() => spawned[0].methods().includes('session/prompt'))
    await adapter.sendPrompt(
      makePayload({ messageId: 'msg-2', prompt: 'Đổi ý: chỉ trả lời DUNG', agyConversationId: 'SID-1', mode: 'accept-edits' }),
      undefined,
      c2.on
    )
    await waitFor(() => finished(c1.events) && finished(c2.events))

    expect(spawned).toHaveLength(1)
    expect(spawned[0].methods().filter((m) => m === 'session/prompt')).toHaveLength(2)
    expect(ofType(c1.events, 'result')).toHaveLength(1)
    expect(ofType(c2.events, 'result')).toHaveLength(1)
    expect(c1.events.every((e) => e.messageId === 'msg-1')).toBe(true)
    expect(c2.events.every((e) => e.messageId === 'msg-2')).toBe(true)
    expect(ofType(c2.events, 'text_delta').map((e) => e.delta).join('')).toBe('xin chào')
  })
})

describe('AcpAgyAdapter: đa nhiệm có hàng đợi', () => {
  it('vượt số hội thoại song song thì xếp hàng, có chỗ thì tự chạy', async () => {
    const { adapter, spawned } = setup(
      { prompts: [{ hold: true }, 'simple.ndjson'] },
      { getMaxParallel: () => 1 }
    )
    const a = collect()
    const b = collect()
    await adapter.sendPrompt(makePayload(), undefined, a.on)
    await waitFor(() => ofType(a.events, 'text_delta').length > 0)
    await adapter.sendPrompt(makePayload({ conversationId: 'conv-2', messageId: 'msg-b' }), undefined, b.on)

    expect(adapter.runningCount()).toBe(1)
    expect(adapter.waitingCount()).toBe(1)
    const queued = ofType(b.events, 'status')[0]
    expect(queued.queued).toBe(true)
    expect(queued.message).toContain('xếp hàng')
    expect(spawned).toHaveLength(1)

    // Hội thoại đầu dừng → hội thoại chờ tự chạy.
    adapter.abort('conv-1')
    await waitFor(() => finished(b.events))
    expect(ofType(b.events, 'result')).toHaveLength(1)
    expect(adapter.waitingCount()).toBe(0)
    expect(spawned).toHaveLength(2)
  })

  it('chạy song song đến giới hạn, mỗi hội thoại một tiến trình riêng', async () => {
    const { adapter, spawned } = setup({ prompts: ['simple.ndjson', 'simple.ndjson', 'simple.ndjson'] }, { getMaxParallel: () => 3 })
    const sinks = [collect(), collect(), collect()]
    for (let i = 0; i < 3; i++) {
      await adapter.sendPrompt(makePayload({ conversationId: `c${i}`, messageId: `m${i}` }), undefined, sinks[i].on)
    }
    expect(adapter.waitingCount()).toBe(0)
    await waitFor(() => sinks.every((s) => finished(s.events)))
    expect(spawned).toHaveLength(3)
    for (const s of sinks) expect(ofType(s.events, 'result')).toHaveLength(1)
  })

  it('Dừng một hội thoại đang xếp hàng thì bỏ khỏi hàng đợi', async () => {
    const { adapter } = setup({ prompts: [{ hold: true }] }, { getMaxParallel: () => 1 })
    const a = collect()
    const b = collect()
    await adapter.sendPrompt(makePayload(), undefined, a.on)
    await waitFor(() => ofType(a.events, 'text_delta').length > 0)
    await adapter.sendPrompt(makePayload({ conversationId: 'conv-2', messageId: 'm2' }), undefined, b.on)
    expect(adapter.waitingCount()).toBe(1)
    expect(adapter.abort('conv-2')).toBe(true)
    expect(adapter.waitingCount()).toBe(0)
  })
})

describe('mapAcpUpdate và tiện ích', () => {
  const ctx = { conversationId: 'c', messageId: 'm', toolIndexFor: () => 1 }
  it('bỏ qua các cập nhật chưa dùng đến', () => {
    expect(mapAcpUpdate({ sessionUpdate: 'available_commands_update', availableCommands: [] }, ctx)).toEqual([])
    expect(mapAcpUpdate({ sessionUpdate: 'current_mode_update', currentModeId: 'plan' }, ctx)).toEqual([])
    expect(mapAcpUpdate({ sessionUpdate: 'user_message_chunk', content: { type: 'text', text: 'x' } }, ctx)).toEqual([])
    expect(mapAcpUpdate({ sessionUpdate: 'khong_biet' }, ctx)).toEqual([])
  })
  it('trạng thái failed thành ERROR', () => {
    const [ev] = mapAcpUpdate({ sessionUpdate: 'tool_call_update', toolCallId: 't', name: 'x', status: 'failed' }, ctx)
    expect(ev.type === 'tool_update' && ev.toolCall.state).toBe('ERROR')
  })
  it('stepIndexOf, parseAcpLine, isAgentSlashCommand, buildAcpArgs', () => {
    expect(stepIndexOf('step-5')).toBe(5)
    expect(stepIndexOf(undefined)).toBe(0)
    expect(parseAcpLine('không phải json')).toBeNull()
    expect(parseAcpLine('{"id":1}')).toEqual({ id: 1 })
    expect(isAgentSlashCommand('/goal làm gì đó')).toBe(true)
    expect(isAgentSlashCommand('/compact')).toBe(true)
    expect(isAgentSlashCommand('/goalx')).toBe(false)
    expect(isAgentSlashCommand('soạn /goal')).toBe(false)
    expect(
      buildAcpArgs(makePayload({ useSandbox: true, globalSkillDirs: ['D:\\skills', 'C:\\PROJ'] }))
    ).toEqual(['acp', '--sandbox', '--add-dir', 'D:\\skills'])
  })
})

describe('AgentRouter', () => {
  function stub(): { calls: string[]; adapter: ConstructorParameters<typeof AgentRouter>[0] } {
    const calls: string[] = []
    return {
      calls,
      adapter: {
        sendPrompt: async (p) => void calls.push(`send:${p.conversationId}`),
        abort: (id) => (calls.push(`abort:${id}`), true),
        abortAll: () => void calls.push('abortAll')
      }
    }
  }
  it('chọn adapter theo cờ; tác vụ định kỳ luôn đi stream-json', async () => {
    const sj = stub()
    const acp = stub()
    let protocol: 'acp' | 'stream-json' = 'acp'
    const router = new AgentRouter(sj.adapter, acp.adapter, () => protocol)
    const edit = makePayload({ mode: 'accept-edits' })
    await router.sendPrompt(edit, undefined, () => {})
    expect(acp.calls).toEqual(['send:conv-1'])
    await router.sendPrompt(makePayload({ unattended: true, conversationId: 'job' }), undefined, () => {})
    expect(sj.calls).toEqual(['send:job'])
    protocol = 'stream-json'
    await router.sendPrompt(edit, undefined, () => {})
    // đổi giao thức: đóng phiên bên ACP của hội thoại đó trước khi chạy bên stream-json
    expect(acp.calls).toEqual(['send:conv-1', 'abort:conv-1'])
    expect(sj.calls).toEqual(['send:job', 'send:conv-1'])
  })

  it('chỉ dùng ACP khi đã chọn Tự sửa tệp, vì ACP không chặn được việc ghi tệp', () => {
    const router = new AgentRouter(stub().adapter, stub().adapter, () => 'acp')
    expect(router.protocolFor(makePayload({ mode: 'accept-edits' }))).toBe('acp')
    expect(router.protocolFor(makePayload({ mode: 'default' }))).toBe('stream-json')
    expect(router.protocolFor(makePayload({ mode: 'plan' }))).toBe('stream-json')
    expect(router.protocolFor(makePayload({ mode: undefined }))).toBe('stream-json')
    expect(router.protocolFor(makePayload({ mode: 'default', prompt: '/goal sửa mọi tệp' }))).toBe('stream-json')
    expect(router.protocolFor(makePayload({ mode: 'default', prompt: '/compact' }))).toBe('acp')
  })

  it('đổi đường thì đóng hẳn phiên ACP đang rảnh, không chỉ huỷ lượt', async () => {
    const { adapter, spawned: servers } = setup({ prompts: ['simple.ndjson', 'simple.ndjson'] })
    const router = new AgentRouter(stub().adapter, adapter, () => 'acp')
    const events: AgyStreamEvent[] = []
    await router.sendPrompt(makePayload({ mode: 'accept-edits' }), undefined, (e) => events.push(e))
    await waitFor(() => events.some((e) => e.type === 'result'))
    expect(servers[0].killed()).toBe(false)
    await router.sendPrompt(makePayload({ mode: 'default', agyConversationId: 'SID-1' }), undefined, () => {})
    expect(servers[0].killed()).toBe(true)
    await router.sendPrompt(makePayload({ mode: 'accept-edits', agyConversationId: 'SID-1' }), undefined, () => {})
    await waitFor(() => servers.length === 2 && servers[1].methods().includes('session/load'))
    adapter.abortAll()
  })
})
