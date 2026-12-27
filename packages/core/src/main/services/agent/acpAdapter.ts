import { spawn, type ChildProcessWithoutNullStreams } from 'child_process'
import type { AgyStreamEvent, SendPromptPayload } from '@ehub/shared/types'
import { DEFAULT_MAX_PARALLEL_CONVERSATIONS } from '@ehub/shared/types'
import { resolveAgentDesktopBinary } from '../desktop/computerUseService'
import { buildComposedPrompt, computeSessionPreambleKey } from './agyAdapter'
import { getAgyBinaryPath } from './agyBinary'
import { NdjsonLineBuffer } from './ndjsonParser'
import { describeSpawnError } from './spawnError'
import { buildToolPath } from './toolPath'
import { friendlyOverloadError, isOverloadError } from './overloadFallback'
import {
  acpThoughtLevel,
  buildAcpArgs,
  buildAcpSessionKey,
  decidePermission,
  isAgentSlashCommand,
  mapAcpUpdate,
  mapAcpUsage,
  parseAcpLine,
  pickPermissionOption,
  type AcpMessage,
  type AcpPermissionOption
} from './acpProtocol'

/** Một yêu cầu cấp quyền cần cán bộ quyết định (hiện ở InteractionModal). */
export interface AcpPermissionAsk {
  conversationId: string
  messageId: string
  toolName: string
  kind: string
  title: string
  input?: Record<string, unknown>
}

export interface AcpPermissionAnswer {
  allow: boolean
  /** "Luôn cho phép trong phiên" */
  always?: boolean
}

export interface AcpAdapterOptions {
  keepAlive?: boolean
  idleTtlMs?: number
  /** Số hội thoại chạy song song tối đa; vượt thì xếp hàng. Đọc lại mỗi lần gửi. */
  getMaxParallel?: () => number
  spawnFn?: typeof spawn
  resolveBinaryFn?: (overridePath?: string) => Promise<string | null>
  /** Hỏi cán bộ khi lõi xin quyền. Không đặt = từ chối mọi yêu cầu cần hỏi. */
  requestPermission?: (ask: AcpPermissionAsk) => Promise<AcpPermissionAnswer>
  /** Thời gian chờ lõi trả lời `session/cancel` trước khi dừng cứng tiến trình. */
  cancelGraceMs?: number
  /** Báo khi số lượt đang chạy/đang chờ đổi (cho thanh bên, thông báo). */
  onActivityChange?: () => void
}

const DEFAULT_IDLE_TTL_MS = 10 * 60 * 1000
const DEFAULT_CANCEL_GRACE_MS = 5000
const INIT_TIMEOUT_MS = 30000

interface AcpTurn {
  messageId: string
  onEvent: (event: AgyStreamEvent) => void
  promptRpcId: number | null
  text: string
  startedAt: number
  toolIndex: Map<string, number>
  cancelled: boolean
  /** Lõi từ chối nhận lời nhắc mới khi lượt trước còn đang huỷ: giữ lại, gửi sau khi lượt đó kết thúc. */
  deferredStart: (() => void) | null
}

interface Pending {
  resolve: (msg: AcpMessage) => void
  timer: ReturnType<typeof setTimeout> | null
}

interface AcpSession {
  conversationId: string
  child: ChildProcessWithoutNullStreams
  binaryPath: string
  sessionKey: string
  payload: SendPromptPayload
  acpSessionId: string | null
  ready: Promise<boolean>
  /** Đang phát lại lịch sử sau session/load: bỏ qua các cập nhật. */
  replaying: boolean
  turns: AcpTurn[]
  nextId: number
  pending: Map<number, Pending>
  closed: boolean
  killed: boolean
  stderrText: string
  idleTimer: ReturnType<typeof setTimeout> | null
  cancelTimer: ReturnType<typeof setTimeout> | null
  lastPreambleKey: string
  applied: { mode?: string; model?: string; thought?: string }
  /** Các yêu cầu cấp quyền đang chờ cán bộ (để trả "đã huỷ" khi bấm Dừng). */
  permissionWaiters: Set<() => void>
}

interface WaitingItem {
  payload: SendPromptPayload
  binaryPath: string
  onEvent: (event: AgyStreamEvent) => void
}

export class AcpAgyAdapter {
  private sessions = new Map<string, AcpSession>()
  private waiting: WaitingItem[] = []
  private readonly keepAlive: boolean
  private readonly idleTtlMs: number
  private readonly getMaxParallel: () => number
  private readonly spawnFn: typeof spawn
  private readonly resolveBinaryFn: (overridePath?: string) => Promise<string | null>
  private readonly requestPermission?: AcpAdapterOptions['requestPermission']
  private readonly cancelGraceMs: number
  private readonly onActivityChange?: () => void

  constructor(options?: AcpAdapterOptions) {
    this.keepAlive = options?.keepAlive ?? true
    this.idleTtlMs = options?.idleTtlMs ?? DEFAULT_IDLE_TTL_MS
    this.getMaxParallel = options?.getMaxParallel ?? (() => DEFAULT_MAX_PARALLEL_CONVERSATIONS)
    this.spawnFn = options?.spawnFn ?? spawn
    this.resolveBinaryFn = options?.resolveBinaryFn ?? getAgyBinaryPath
    this.requestPermission = options?.requestPermission
    this.cancelGraceMs = options?.cancelGraceMs ?? DEFAULT_CANCEL_GRACE_MS
    this.onActivityChange = options?.onActivityChange
  }

  /** Số hội thoại đang có lượt chạy. */
  runningCount(): number {
    let n = 0
    for (const s of this.sessions.values()) if (s.turns.length > 0) n++
    return n
  }

  /** Số hội thoại đang xếp hàng chờ chỗ chạy. */
  waitingCount(): number {
    return this.waiting.length
  }

  isRunning(conversationId: string): boolean {
    return (this.sessions.get(conversationId)?.turns.length ?? 0) > 0
  }

  private maxParallel(): number {
    const n = Math.floor(this.getMaxParallel())
    return Number.isFinite(n) && n >= 1 ? n : DEFAULT_MAX_PARALLEL_CONVERSATIONS
  }

  private hasCapacity(): boolean {
    return this.runningCount() < this.maxParallel()
  }

  // ---- Gửi lời nhắc ----

  async sendPrompt(
    payload: SendPromptPayload,
    overrideBinaryPath: string | undefined,
    onEvent: (event: AgyStreamEvent) => void
  ): Promise<void> {
    const binaryPath = await this.resolveBinaryFn(overrideBinaryPath)
    if (!binaryPath) {
      onEvent({
        type: 'error',
        conversationId: payload.conversationId,
        messageId: payload.messageId,
        error: 'Chưa cài đặt lõi AI (agy.exe). Vui lòng cài đặt trước khi trò chuyện.'
      })
      return
    }

    // Gửi thêm lời nhắc khi lõi đang làm: xếp nối đuôi cùng phiên (lõi tự xử lý lần lượt).
    const existing = this.sessions.get(payload.conversationId)
    if (existing && !existing.closed && existing.turns.length > 0) {
      this.addTurn(existing, payload, onEvent)
      return
    }

    // Đã có việc chờ cùng hội thoại: thay bằng lời nhắc mới nhất.
    this.waiting = this.waiting.filter((w) => w.payload.conversationId !== payload.conversationId)

    if (!this.hasCapacity()) {
      this.waiting.push({ payload, binaryPath, onEvent })
      onEvent({
        type: 'status',
        conversationId: payload.conversationId,
        messageId: payload.messageId,
        message: `Đang xếp hàng chờ (vị trí ${this.waiting.length}): đang có ${this.maxParallel()} hội thoại chạy cùng lúc, hội thoại này sẽ tự chạy khi có chỗ.`,
        transient: true,
        queued: true
      })
      this.onActivityChange?.()
      return
    }
    this.launch(payload, binaryPath, onEvent)
  }

  private drain(): void {
    while (this.waiting.length > 0 && this.hasCapacity()) {
      const item = this.waiting.shift()!
      this.launch(item.payload, item.binaryPath, item.onEvent)
    }
    this.onActivityChange?.()
  }

  private launch(
    payload: SendPromptPayload,
    binaryPath: string,
    onEvent: (event: AgyStreamEvent) => void
  ): void {
    const key = buildAcpSessionKey(binaryPath, payload)
    let session = this.sessions.get(payload.conversationId)
    if (session) {
      const reusable =
        this.keepAlive &&
        !session.closed &&
        session.sessionKey === key &&
        session.child.exitCode === null &&
        session.child.stdin.writable &&
        Boolean(payload.agyConversationId) &&
        payload.agyConversationId === session.acpSessionId
      if (!reusable) {
        this.closeSession(session, false)
        session = undefined
      }
    }
    if (session) {
      this.clearIdle(session)
      session.payload = payload
    } else {
      session = this.spawnSession(binaryPath, payload, key)
    }
    this.addTurn(session, payload, onEvent)
    this.onActivityChange?.()
  }

  private addTurn(
    session: AcpSession,
    payload: SendPromptPayload,
    onEvent: (event: AgyStreamEvent) => void
  ): void {
    const turn: AcpTurn = {
      messageId: payload.messageId,
      onEvent,
      promptRpcId: null,
      text: '',
      startedAt: Date.now(),
      toolIndex: new Map(),
      cancelled: false,
      deferredStart: null
    }
    session.turns.push(turn)
    const preambleKey = computeSessionPreambleKey(payload)
    // Lời nhắc dài (hướng dẫn phiên) chỉ gửi lần đầu của một phiên đang sống.
    const omitSessionPreamble = session.acpSessionId !== null && session.lastPreambleKey === preambleKey
    session.lastPreambleKey = preambleKey
    session.payload = payload
    void session.ready.then((ok) => {
      if (!ok || session.closed || turn.cancelled) return
      const start = (): void => void this.startPrompt(session, turn, payload, omitSessionPreamble)
      // agy báo lỗi nếu nhận lời nhắc mới trong lúc lượt trước đang được huỷ (quan sát ở agy 1.5.31).
      if (session.turns.some((t) => t !== turn && t.cancelled)) turn.deferredStart = start
      else start()
    })
  }

  // ---- Tiến trình `agy acp` ----

  private spawnSession(binaryPath: string, payload: SendPromptPayload, sessionKey: string): AcpSession {
    const { binDir } = resolveAgentDesktopBinary()
    const mergedPath = buildToolPath(binDir)
    const child = this.spawnFn(binaryPath, buildAcpArgs(payload), {
      cwd: payload.projectPath,
      windowsHide: true,
      env: { ...process.env, PATH: mergedPath, Path: mergedPath, PYTHONIOENCODING: 'utf-8' }
    })

    const session: AcpSession = {
      conversationId: payload.conversationId,
      child,
      binaryPath,
      sessionKey,
      payload,
      acpSessionId: null,
      ready: Promise.resolve(false),
      replaying: false,
      turns: [],
      nextId: 0,
      pending: new Map(),
      closed: false,
      killed: false,
      stderrText: '',
      idleTimer: null,
      cancelTimer: null,
      lastPreambleKey: '',
      applied: {},
      permissionWaiters: new Set()
    }
    this.sessions.set(payload.conversationId, session)
    child.stdin.on('error', () => {})

    const buffer = new NdjsonLineBuffer()
    child.stdout.setEncoding('utf8')
    child.stdout.on('data', (chunk: string) => {
      for (const line of buffer.push(chunk)) this.handleLine(session, line)
    })
    child.stderr.setEncoding('utf8')
    child.stderr.on('data', (chunk: string) => {
      session.stderrText = (session.stderrText + chunk).slice(-4000)
    })
    child.on('error', (err) => {
      this.failSession(session, describeSpawnError(err, binaryPath, payload.projectPath))
    })
    child.on('close', (code, signal) => {
      for (const line of buffer.flush()) this.handleLine(session, line)
      if (session.killed || signal === 'SIGTERM' || signal === 'SIGKILL') {
        this.detach(session)
        return
      }
      const reason =
        session.stderrText.trim() || `Tiến trình lõi AI dừng đột ngột (mã ${code ?? 'không rõ'}).`
      this.failSession(session, reason)
    })

    session.ready = this.initialize(session, payload)
    return session
  }

  private async initialize(session: AcpSession, payload: SendPromptPayload): Promise<boolean> {
    const init = await this.rpc(session, 'initialize', {
      protocolVersion: 1,
      clientCapabilities: {},
      clientInfo: { name: 'eGovAI', version: '1' }
    }, INIT_TIMEOUT_MS)
    if (!init || init.error) {
      this.failSession(session, this.rpcErrorText(init, 'Lõi AI không trả lời khi khởi động.'))
      return false
    }

    const cwd = payload.projectPath
    if (payload.agyConversationId) {
      // Mở lại hội thoại: lõi phát lại lịch sử qua session/update rồi mới trả kết quả.
      session.replaying = true
      const loaded = await this.rpc(session, 'session/load', {
        sessionId: payload.agyConversationId,
        cwd,
        mcpServers: []
      }, INIT_TIMEOUT_MS)
      session.replaying = false
      if (loaded && !loaded.error) {
        session.acpSessionId = payload.agyConversationId
      } else {
        // Phiên cũ không còn trên máy: mở phiên mới, giữ nguyên hội thoại trên giao diện.
        this.emitToHead(session, (t) => ({
          type: 'status',
          conversationId: session.conversationId,
          messageId: t.messageId,
          message: 'Không mở lại được phiên cũ của lõi AI nên bắt đầu phiên mới (lịch sử hiển thị vẫn được giữ).',
          transient: true
        }))
      }
    }
    if (!session.acpSessionId) {
      const created = await this.rpc(session, 'session/new', { cwd, mcpServers: [] }, INIT_TIMEOUT_MS)
      const sid = created?.result?.sessionId
      if (!created || created.error || typeof sid !== 'string') {
        this.failSession(session, this.rpcErrorText(created, 'Không tạo được phiên làm việc với lõi AI.'))
        return false
      }
      session.acpSessionId = sid
    }
    return true
  }

  private async applyConfig(session: AcpSession, payload: SendPromptPayload): Promise<void> {
    const sid = session.acpSessionId
    if (!sid) return
    const mode = payload.unattended ? 'default' : (payload.mode ?? 'default')
    if (session.applied.mode !== mode) {
      session.applied.mode = mode
      await this.rpc(session, 'session/set_mode', { sessionId: sid, modeId: mode })
    }
    if (payload.modelId) {
      if (session.applied.model !== payload.modelId) {
        session.applied.model = payload.modelId
        await this.rpc(session, 'session/set_model', { sessionId: sid, modelId: payload.modelId })
      }
    } else {
      const thought = acpThoughtLevel(payload.effort)
      if (thought && session.applied.thought !== thought) {
        session.applied.thought = thought
        await this.rpc(session, 'session/set_config_option', {
          sessionId: sid,
          configId: 'thought_level',
          value: thought
        })
      }
    }
  }

  private async startPrompt(
    session: AcpSession,
    turn: AcpTurn,
    payload: SendPromptPayload,
    omitSessionPreamble: boolean
  ): Promise<void> {
    // Lượt trước (vừa huỷ hoặc đang chạy) đã đổi cấu hình thì áp lại trước lời nhắc này.
    await this.applyConfig(session, payload)
    if (session.closed || turn.cancelled || !session.turns.includes(turn)) return
    const sid = session.acpSessionId
    if (!sid) return

    turn.onEvent({
      type: 'init',
      conversationId: session.conversationId,
      messageId: turn.messageId,
      agyConversationId: sid,
      cwd: payload.projectPath
    })

    const text = isAgentSlashCommand(payload.prompt)
      ? payload.prompt.trim()
      : buildComposedPrompt(payload, { omitSessionPreamble, acp: true })
    this.send(
      session,
      'session/prompt',
      { sessionId: sid, prompt: [{ type: 'text', text }] },
      turn
    )
  }

  // ---- JSON-RPC ----

  private writeLine(session: AcpSession, obj: unknown): void {
    if (session.closed || !session.child.stdin.writable) return
    session.child.stdin.write(JSON.stringify(obj) + '\n', 'utf8')
  }

  /** Gửi yêu cầu, trả về `id`; kết quả đi qua `session.pending` hoặc `onPromptResponse`. */
  private send(
    session: AcpSession,
    method: string,
    params: Record<string, unknown>,
    turn: AcpTurn
  ): number {
    const id = ++session.nextId
    // Gán trước khi ghi: phản hồi có thể về ngay trong cùng nhịp.
    turn.promptRpcId = id
    session.pending.set(id, { resolve: (msg) => this.onPromptResponse(session, id, msg), timer: null })
    this.writeLine(session, { jsonrpc: '2.0', id, method, params })
    return id
  }

  private rpc(
    session: AcpSession,
    method: string,
    params: Record<string, unknown>,
    timeoutMs?: number
  ): Promise<AcpMessage | null> {
    return new Promise((resolve) => {
      if (session.closed) return resolve(null)
      const id = ++session.nextId
      const timer = timeoutMs
        ? setTimeout(() => {
            session.pending.delete(id)
            resolve(null)
          }, timeoutMs)
        : null
      timer?.unref?.()
      session.pending.set(id, {
        resolve: (msg) => {
          if (timer) clearTimeout(timer)
          resolve(msg)
        },
        timer
      })
      this.writeLine(session, { jsonrpc: '2.0', id, method, params })
    })
  }

  private rpcErrorText(msg: AcpMessage | null, fallback: string): string {
    return msg?.error?.message ? `${fallback} (${msg.error.message})` : fallback
  }

  private handleLine(session: AcpSession, line: string): void {
    const msg = parseAcpLine(line)
    if (!msg) return

    if (msg.method) {
      if (msg.id !== undefined && msg.id !== null) {
        void this.handleAgentRequest(session, msg)
      } else if (msg.method === 'session/update') {
        this.handleUpdate(session, msg.params ?? {})
      }
      return
    }

    if (typeof msg.id === 'number') {
      const pending = session.pending.get(msg.id)
      if (pending) {
        session.pending.delete(msg.id)
        pending.resolve(msg)
      }
    }
  }

  private handleUpdate(session: AcpSession, params: Record<string, unknown>): void {
    if (session.replaying) return
    const update = params.update as Record<string, unknown> | undefined
    if (!update) return
    const turn = session.turns[0]
    if (!turn || turn.cancelled) return
    const events = mapAcpUpdate(update, {
      conversationId: session.conversationId,
      messageId: turn.messageId,
      toolIndexFor: (id) => {
        let idx = turn.toolIndex.get(id)
        if (idx === undefined) {
          idx = turn.toolIndex.size + 1
          turn.toolIndex.set(id, idx)
        }
        return idx
      }
    })
    for (const ev of events) {
      if (ev.type === 'text_delta') turn.text += ev.delta
      turn.onEvent(ev)
    }
  }

  private async handleAgentRequest(session: AcpSession, msg: AcpMessage): Promise<void> {
    const reply = (result: Record<string, unknown>): void =>
      this.writeLine(session, { jsonrpc: '2.0', id: msg.id, result })

    if (msg.method !== 'session/request_permission') {
      this.writeLine(session, {
        jsonrpc: '2.0',
        id: msg.id,
        error: { code: -32601, message: `Không hỗ trợ ${msg.method}` }
      })
      return
    }

    const params = msg.params ?? {}
    const options = (params.options as AcpPermissionOption[] | undefined) ?? []
    const tool = (params.toolCall ?? {}) as {
      name?: string
      kind?: string
      title?: string
      rawInput?: Record<string, unknown>
      args?: Record<string, unknown>
    }
    const turn = session.turns[0]
    const respond = (allow: boolean, always = false): void => {
      const optionId = pickPermissionOption(options, allow, always)
      reply(
        optionId
          ? { outcome: { outcome: 'selected', optionId } }
          : { outcome: { outcome: 'cancelled' } }
      )
    }

    if (!turn || turn.cancelled) {
      reply({ outcome: { outcome: 'cancelled' } })
      return
    }

    const decision = decidePermission(tool, session.payload)
    if (decision === 'allow') return respond(true)
    if (decision === 'deny' || !this.requestPermission) return respond(false)

    let cancelled = false
    const waiter = (): void => {
      cancelled = true
    }
    session.permissionWaiters.add(waiter)
    try {
      const answer = await this.requestPermission({
        conversationId: session.conversationId,
        messageId: turn.messageId,
        toolName: tool.name ?? tool.title ?? 'tool',
        kind: tool.kind ?? 'other',
        title: tool.title ?? tool.name ?? 'Thao tác của trợ lý',
        input: tool.rawInput ?? tool.args
      })
      if (cancelled || turn.cancelled || session.closed) {
        reply({ outcome: { outcome: 'cancelled' } })
      } else {
        respond(answer.allow, Boolean(answer.always))
      }
    } catch {
      respond(false)
    } finally {
      session.permissionWaiters.delete(waiter)
    }
  }

  // ---- Kết thúc lượt ----

  private onPromptResponse(session: AcpSession, rpcId: number, msg: AcpMessage): void {
    const idx = session.turns.findIndex((t) => t.promptRpcId === rpcId)
    if (idx === -1) return
    const turn = session.turns[idx]
    session.turns.splice(idx, 1)
    if (session.cancelTimer && session.turns.every((t) => !t.cancelled)) {
      clearTimeout(session.cancelTimer)
      session.cancelTimer = null
    }

    if (!turn.cancelled) this.emitPromptResult(session, turn, msg)

    // Lượt huỷ đã kết thúc hẳn: gửi các lời nhắc đang giữ lại.
    if (!session.turns.some((t) => t.cancelled)) {
      for (const t of [...session.turns]) {
        const start = t.deferredStart
        t.deferredStart = null
        start?.()
      }
    }

    if (session.turns.length === 0) this.scheduleIdle(session)
    this.drain()
  }

  private emitPromptResult(session: AcpSession, turn: AcpTurn, msg: AcpMessage): void {
    const base = { conversationId: session.conversationId, messageId: turn.messageId }
    if (msg.error) {
      const raw = msg.error.message ?? 'Lõi AI báo lỗi.'
      turn.onEvent({
        type: 'error',
        ...base,
        error: isOverloadError(raw) ? friendlyOverloadError(raw, [session.payload.modelId ?? '']) : raw
      })
      return
    }
    const result = msg.result ?? {}
    const stopReason = result.stopReason
    const usage = mapAcpUsage(result.usage)

    if (stopReason === 'cancelled') {
      turn.onEvent({ type: 'aborted', ...base })
      return
    }
    if (stopReason === 'refusal') {
      turn.onEvent({ type: 'error', ...base, error: 'Lõi AI từ chối thực hiện yêu cầu này.' })
      return
    }
    if (stopReason === 'max_tokens' || stopReason === 'max_turn_requests') {
      turn.onEvent({
        type: 'status',
        ...base,
        message: 'Câu trả lời bị cắt do chạm giới hạn của lõi AI; có thể nhắn "tiếp tục" để viết tiếp.'
      })
    }
    const seconds = (Date.now() - turn.startedAt) / 1000
    if (usage && usage.thinkingTokens > 0) {
      turn.onEvent({
        type: 'thinking_done',
        ...base,
        stepIndex: 0,
        thinkingTokens: usage.thinkingTokens
      })
    }
    turn.onEvent({
      type: 'result',
      ...base,
      agyConversationId: session.acpSessionId ?? undefined,
      status: 'SUCCESS',
      response: turn.text,
      durationSeconds: Math.round(seconds * 10) / 10,
      usage
    })
  }

  private emitToHead(session: AcpSession, make: (turn: AcpTurn) => AgyStreamEvent): void {
    const turn = session.turns[0]
    if (turn && !turn.cancelled) turn.onEvent(make(turn))
  }

  /** Lỗi nặng của cả phiên: báo cho mọi lượt còn dở rồi đóng. */
  private failSession(session: AcpSession, error: string): void {
    if (session.closed && session.turns.length === 0) return
    const turns = session.turns.splice(0)
    session.closed = true
    this.detach(session)
    const friendly = isOverloadError(error)
      ? friendlyOverloadError(error, [session.payload.modelId ?? ''])
      : error
    for (const turn of turns) {
      if (turn.cancelled) continue
      turn.onEvent({
        type: 'error',
        conversationId: session.conversationId,
        messageId: turn.messageId,
        error: friendly
      })
    }
    this.killChild(session)
    this.drain()
  }

  // ---- Dừng / đóng ----

  /** Bấm Dừng: gửi `session/cancel`, bỏ qua mọi cập nhật còn lại của lượt đó. */
  abort(conversationId: string): boolean {
    const hadWaiting = this.waiting.some((w) => w.payload.conversationId === conversationId)
    this.waiting = this.waiting.filter((w) => w.payload.conversationId !== conversationId)
    const session = this.sessions.get(conversationId)
    if (!session || session.closed || session.turns.length === 0) {
      if (hadWaiting) this.onActivityChange?.()
      return hadWaiting
    }
    // Lượt chưa kịp gửi cho lõi thì bỏ hẳn; lượt đã gửi chờ lõi xác nhận đã huỷ.
    session.turns = session.turns.filter((t) => t.promptRpcId !== null)
    for (const turn of session.turns) turn.cancelled = true
    for (const cancelPermission of session.permissionWaiters) cancelPermission()
    if (session.acpSessionId) {
      this.writeLine(session, {
        jsonrpc: '2.0',
        method: 'session/cancel',
        params: { sessionId: session.acpSessionId }
      })
    }
    if (session.cancelTimer) clearTimeout(session.cancelTimer)
    session.cancelTimer = setTimeout(() => {
      // Lõi không trả lời huỷ kịp: dừng cứng (phiên vẫn mở lại được bằng session/load).
      this.closeSession(session, true)
      this.drain()
    }, this.cancelGraceMs)
    session.cancelTimer.unref?.()
    return true
  }

  /** Đóng hẳn phiên, kể cả khi đang rảnh; lần sau mở lại bằng session/load. */
  release(conversationId: string): void {
    this.abort(conversationId)
    const session = this.sessions.get(conversationId)
    if (session) this.closeSession(session, true)
    this.drain()
  }

  abortAll(): void {
    this.waiting = []
    for (const id of [...this.sessions.keys()]) {
      const s = this.sessions.get(id)
      if (s) this.closeSession(s, true)
    }
    this.onActivityChange?.()
  }

  private clearIdle(session: AcpSession): void {
    if (session.idleTimer) {
      clearTimeout(session.idleTimer)
      session.idleTimer = null
    }
  }

  private scheduleIdle(session: AcpSession): void {
    this.clearIdle(session)
    if (session.closed) return
    if (!this.keepAlive) {
      this.closeSession(session, false)
      return
    }
    session.idleTimer = setTimeout(() => {
      if (session.turns.length === 0) this.closeSession(session, false)
    }, this.idleTtlMs)
    session.idleTimer.unref?.()
  }

  private detach(session: AcpSession): void {
    this.clearIdle(session)
    if (session.cancelTimer) {
      clearTimeout(session.cancelTimer)
      session.cancelTimer = null
    }
    const pendings = [...session.pending.values()]
    session.pending.clear()
    for (const p of pendings) {
      if (p.timer) clearTimeout(p.timer)
      p.resolve({ error: { message: 'Phiên đã đóng.' } })
    }
    if (this.sessions.get(session.conversationId) === session) {
      this.sessions.delete(session.conversationId)
    }
  }

  private killChild(session: AcpSession): void {
    session.killed = true
    try {
      if (session.child.stdin.writable) session.child.stdin.end()
    } catch {
      // bỏ qua
    }
    try {
      session.child.kill('SIGTERM')
    } catch {
      try {
        session.child.kill()
      } catch {
        // bỏ qua
      }
    }
  }

  private closeSession(session: AcpSession, force: boolean): void {
    if (force) {
      session.turns.splice(0)
      for (const cancelPermission of session.permissionWaiters) cancelPermission()
    }
    session.closed = true
    this.detach(session)
    this.killChild(session)
    this.onActivityChange?.()
  }
}
