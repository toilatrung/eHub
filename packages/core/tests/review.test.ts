import { EventEmitter } from 'events'
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { PassThrough } from 'stream'
import { afterAll, describe, expect, it, vi } from 'vitest'
import { MINUTES_SCHEMA, type RawFinding, type ReviewEvent, type ReviewRequest } from '@ehub/shared/review'
import { ReviewOrchestrator } from '../src/main/services/review/reviewOrchestrator'
import { buildReviewerPrompt } from '../src/main/services/review/reviewerPrompts'
import {
  REVIEWER_DENY,
  runReviewer,
  runStructured,
  type RunReviewerOptions
} from '../src/main/services/review/runReviewer'

interface FakeRun {
  args: string[]
  cwd: string
  stdin: string
}

/** `spawn` giả: in các dòng cho trước rồi thoát; `lines = null` thì chạy đến khi bị kill. */
function fakeSpawn(lines: string[] | null, seen: FakeRun[] = []) {
  return ((_bin: string, args: string[], opts: { cwd: string }) => {
    const child = new EventEmitter() as EventEmitter & Record<string, unknown>
    const stdin = new PassThrough()
    const stdout = new PassThrough()
    const run = { args, cwd: opts.cwd, stdin: '' }
    seen.push(run)
    stdin.on('data', (d) => (run.stdin += d))
    const close = (): void => {
      stdout.end()
      setImmediate(() => child.emit('close', 0))
    }
    Object.assign(child, { stdin, stdout, stderr: new PassThrough(), kill: close })
    if (lines) {
      setImmediate(() => {
        stdout.write(lines.join('\n'))
        setImmediate(close)
      })
    }
    return child
  }) as unknown as RunReviewerOptions['spawnFn']
}

const resultLine = (result: unknown): string => JSON.stringify({ event: 'result', result })

const base = (extra: Partial<RunReviewerOptions> = {}): RunReviewerOptions => ({
  binaryPath: 'agy',
  prompt: 'xin chào',
  timeoutMs: 1000,
  signal: new AbortController().signal,
  ...extra
})

describe('runStructured: công cụ ngoài hàng rào', () => {
  const toolLine = (tool_name: string): string =>
    JSON.stringify({ event: 'step_update', step_update: { step_type: 'tool', tool_name, state: 'ACTIVE' } })
  const ok = resultLine({ status: 'SUCCESS', structured_output: { findings: [] } })

  it.each(['read_resource', 'list_resources'])('dừng lượt khi tác nhân gọi %s dù có kết quả hợp lệ', async (tool) => {
    await expect(runReviewer(base({ spawnFn: fakeSpawn([toolLine(tool), ok]) }))).rejects.toThrow(
      `công cụ không được phép: ${tool}`
    )
  })

  it('công cụ khác (search_web) không bị dừng', async () => {
    await expect(runReviewer(base({ spawnFn: fakeSpawn([toolLine('search_web'), ok]) }))).resolves.toEqual([])
  })
})

describe('runStructured (Chủ tọa)', () => {
  it('nạp khuôn biên bản, vẫn giữ danh sách cấm, trả kết quả thô đã qua bộ đọc', async () => {
    const seen: FakeRun[] = []
    const output = { verdict: 'approved', reason: 'ổn', priorities: [] }
    const out = await runStructured({
      ...base({
        spawnFn: fakeSpawn([resultLine({ status: 'SUCCESS', structured_output: output })], seen)
      }),
      schema: MINUTES_SCHEMA,
      parse: (x) => x ?? null
    })
    expect(out).toEqual(output)
    const { args } = seen[0]
    expect(JSON.parse(args[args.indexOf('--settings') + 1]).permissions.deny).toEqual(REVIEWER_DENY)
    expect(JSON.parse(args[args.indexOf('--json-schema') + 1])).toEqual(MINUTES_SCHEMA)
  })

  it('ném lỗi khi bộ đọc từ chối kết quả', async () => {
    await expect(
      runStructured({
        ...base({ spawnFn: fakeSpawn([resultLine({ status: 'SUCCESS', structured_output: {} })]) }),
        schema: MINUTES_SCHEMA,
        parse: () => null
      })
    ).rejects.toThrow()
  })
})

describe('runReviewer', () => {
  it('nạp danh sách cấm, gửi lời nhắc qua stdin, chạy trong thư mục tạm rồi xoá', async () => {
    const seen: FakeRun[] = []
    const out = await runReviewer(
      base({
        spawnFn: fakeSpawn(
          [resultLine({ status: 'SUCCESS', response: 'văn xuôi', structured_output: { findings: [] } })],
          seen
        )
      })
    )
    expect(out).toEqual([])
    const { args, cwd, stdin } = seen[0]
    expect(JSON.parse(args[args.indexOf('--settings') + 1]).permissions.deny).toEqual(REVIEWER_DENY)
    expect(args).toContain('--json-schema')
    expect(args).not.toContain('--mode')
    expect(args).not.toContain('--dangerously-skip-permissions')
    expect(stdin).toContain('xin chào')
    expect(existsSync(cwd)).toBe(false)
  })

  it.each([
    ['SUCCESS mà không có structured_output', [resultLine({ status: 'SUCCESS', response: '' })]],
    ['trạng thái lỗi', [resultLine({ status: 'ERROR', error: 'hỏng' })]],
    ['không có dòng kết quả', ['rác']]
  ])('ném lỗi khi %s', async (_name, lines) => {
    await expect(runReviewer(base({ spawnFn: fakeSpawn(lines) }))).rejects.toThrow()
  })

  it('dừng khi quá giờ hoặc bị huỷ', async () => {
    await expect(runReviewer(base({ spawnFn: fakeSpawn(null), timeoutMs: 20 }))).rejects.toThrow(
      'quá thời gian'
    )
    const controller = new AbortController()
    const pending = runReviewer(base({ spawnFn: fakeSpawn(null), signal: controller.signal }))
    controller.abort()
    await expect(pending).rejects.toThrow('Đã dừng')
  })
})

const dir = mkdtempSync(join(tmpdir(), 'review-test-'))
const file = (name: string, text: string): string => {
  const path = join(dir, name)
  writeFileSync(path, text, 'utf8')
  return path
}
afterAll(() => rmSync(dir, { recursive: true, force: true }))

const request = (extra: Partial<ReviewRequest> = {}): ReviewRequest => ({
  reviewId: 'r1',
  conversationId: 'c1',
  projectPath: dir,
  title: 'Công văn',
  content: 'Gửi báo cáo trước ngày 20/12.',
  attachments: [],
  depth: 'full',
  ...extra
})

const MINUTES = { verdict: 'approved_with_changes', reason: 'Cần sửa vài chỗ.', priorities: [] }

function setup(run: (o: RunReviewerOptions) => Promise<RawFinding[]>, extra = {}) {
  const events: ReviewEvent[] = []
  const audit = { log: vi.fn() }
  const orchestrator = new ReviewOrchestrator({
    resolveBinary: async () => 'agy',
    audit: audit as never,
    run,
    // Mặc định Chủ tọa giả: không bao giờ gọi agy thật trong test.
    runChair: async () => MINUTES,
    ...extra
  })
  const emit = (e: ReviewEvent): void => void events.push(e)
  const done = (): Extract<ReviewEvent, { type: 'done' }> =>
    events.find((e) => e.type === 'done') as Extract<ReviewEvent, { type: 'done' }>
  return { orchestrator, events, audit, emit, done }
}

describe('ReviewOrchestrator', () => {
  it('không chạy quá 2 tác nhân cùng lúc, kể cả giữa hai đợt', async () => {
    let now = 0
    let peak = 0
    let calls = 0
    const s = setup(async () => {
      calls++
      peak = Math.max(peak, ++now)
      await new Promise((r) => setTimeout(r, 5))
      now--
      return []
    })
    await Promise.all([
      s.orchestrator.start(request(), s.emit),
      s.orchestrator.start(request({ reviewId: 'r2', depth: 'quick' }), s.emit)
    ])
    expect(calls).toBe(8)
    expect(peak).toBe(2)
  })

  it.each([
    ['trong dự thảo', { content: 'MẬT\nNội dung' }],
    ['trong tệp kèm', { attachments: [file('mat.txt', 'TỐI MẬT\nSố liệu')] }]
  ])('chặn khi có dấu độ mật %s', async (_name, extra) => {
    const run = vi.fn(async () => [])
    const s = setup(run)
    await s.orchestrator.start(request(extra), s.emit)
    expect(run).not.toHaveBeenCalled()
    expect(s.events.map((e) => e.type)).toEqual(['blocked'])
    expect(s.audit.log.mock.calls.map((c) => c[0].event)).toEqual(['classified_blocked'])
  })

  it('gửi chữ của tệp đọc được, báo tệp bỏ qua, một tác nhân lỗi không làm hỏng cả đợt', async () => {
    const prompts: string[] = []
    const s = setup(async ({ prompt }) => {
      prompts.push(prompt)
      if (prompt.includes('CĂN CỨ PHÁP LÝ')) throw new Error('hỏng')
      return []
    })
    const unreadable = file('anh.png', 'x')
    await s.orchestrator.start(
      request({ attachments: [file('so-lieu.txt', 'Tổng 42 hộ'), unreadable] }),
      s.emit
    )
    expect(prompts[0]).toContain('Tổng 42 hộ')
    expect(s.done()).toMatchObject({ failed: ['legal'], skippedAttachments: [unreadable] })
    expect(s.audit.log.mock.calls.map((c) => c[0].event)).toEqual([
      'review_started',
      'review_finished'
    ])
  })

  it('quá tải thì thử một mô hình khác đúng một lần', async () => {
    const models: (string | undefined)[] = []
    const s = setup(
      async ({ modelId }) => {
        models.push(modelId)
        throw new Error('503 UNAVAILABLE: model is overloaded')
      },
      { pickFallbackModel: async () => 'du-phong' }
    )
    await s.orchestrator.start(request({ depth: 'quick' }), s.emit)
    expect(models.filter((m) => m === 'du-phong')).toHaveLength(2)
    expect(models).toHaveLength(4)
    expect(s.done().failed).toHaveLength(2)
  })

  it('huỷ: báo aborted, không chạy tác nhân còn chờ', async () => {
    let calls = 0
    const s = setup(
      ({ signal }) =>
        new Promise((_resolve, reject) => {
          calls++
          signal.addEventListener('abort', () => reject(new Error('Đã dừng.')))
        })
    )
    const pending = s.orchestrator.start(request(), s.emit)
    await vi.waitFor(() => expect(calls).toBe(2))
    expect(s.orchestrator.abort('r1')).toBe(true)
    await pending
    expect(calls).toBe(2)
    expect(s.events.at(-1)).toEqual({ type: 'aborted', reviewId: 'r1' })
  })
})

const finding = (quote: string, extra: Partial<RawFinding> = {}): RawFinding => ({
  severity: 'must_fix',
  quote,
  problem: 'Sai',
  ...extra
})
const reviewerOf = (prompt: string): string =>
  prompt.includes('NGÂN SÁCH') ? 'budget' : prompt.includes('RỦI RO') ? 'risk' : prompt.includes('THỂ THỨC') ? 'format' : prompt.includes('NỘI DUNG và SỐ LIỆU') ? 'content' : 'other'
const PLAN = 'Kinh phí 10 triệu. Tổ chức ngoài trời lúc 8 giờ. Mời 200 đại biểu.'

describe('chế độ sự kiện và Chủ tọa', () => {
  it('chế độ event chạy 4 tác nhân rồi Chủ tọa, Chủ tọa chỉ nhận góp ý đã gộp', async () => {
    const order: string[] = []
    const chairPrompts: string[] = []
    const s = setup(
      async ({ prompt }) => {
        const who = reviewerOf(prompt)
        order.push(who)
        if (who === 'budget') return [finding('Kinh phí 10 triệu', { replacement: 'Kinh phí 12 triệu' })]
        if (who === 'risk') return [finding('Kinh phí 10 triệu', { replacement: 'Kinh phí 10 triệu, có dự phòng' })]
        return []
      },
      {
        runChair: async ({ prompt }: RunReviewerOptions) => {
          order.push('chair')
          chairPrompts.push(prompt)
          return {
            verdict: 'approved_with_changes',
            reason: 'Ngân sách và rủi ro mâu thuẫn ở dòng kinh phí.',
            priorities: [
              { findingId: 'budget-1', action: 'Chốt con số kinh phí trước.' },
              { findingId: 'khong-co', action: 'Mã bịa.' }
            ]
          }
        }
      }
    )
    await s.orchestrator.start(request({ depth: 'event', content: PLAN }), s.emit)
    expect([...order].sort()).toEqual(['budget', 'chair', 'content', 'format', 'risk'])
    expect(order.at(-1)).toBe('chair')
    expect(chairPrompts[0]).toContain('[budget-1]')
    expect(chairPrompts[0]).toContain('ĐỐI LẬP')
    const done = s.done()
    expect(done.minutes).toMatchObject({ verdict: 'approved_with_changes', droppedPriorities: 1 })
    expect(done.minutes?.priorities).toEqual([{ findingId: 'budget-1', action: 'Chốt con số kinh phí trước.' }])
    // Chủ tọa không đổi danh sách góp ý: vẫn đúng 2 góp ý, đánh dấu xung đột.
    expect(done.findings.map((f) => f.id).sort()).toEqual(['budget-1', 'risk-1'])
    expect(done.findings[0].conflictsWith).toHaveLength(1)
    expect(s.events.filter((e) => e.type === 'reviewer' && e.reviewer === 'chair').map((e) => (e as { state: string }).state)).toEqual(['queued', 'running', 'done'])
    expect(s.audit.log.mock.calls.at(-1)?.[0].details.verdict).toBe('approved_with_changes')
  })

  it('Chủ tọa tạo góp ý hay sửa đoạn trích thì bị bỏ, không lọt vào danh sách', async () => {
    const s = setup(async ({ prompt }) => (reviewerOf(prompt) === 'budget' ? [finding('Kinh phí 10 triệu')] : []), {
      runChair: async () => ({
        ...MINUTES,
        findings: [{ severity: 'must_fix', quote: 'đoạn bịa', problem: 'x', replacement: 'y' }],
        priorities: [{ findingId: 'budget-1', action: 'Làm trước', quote: 'Kinh phí 99 triệu', replacement: 'z' }]
      })
    })
    await s.orchestrator.start(request({ depth: 'event', content: PLAN }), s.emit)
    const done = s.done()
    expect(done.findings).toHaveLength(1)
    expect(done.findings[0]).not.toHaveProperty('replacement')
    expect(JSON.stringify(done.minutes)).not.toContain('đoạn bịa')
    expect(done.minutes?.priorities).toEqual([{ findingId: 'budget-1', action: 'Làm trước' }])
  })

  it('Chủ tọa lỗi hoặc sai khuôn: vẫn trả góp ý, báo chairError, không có biên bản', async () => {
    for (const runChair of [
      async () => {
        throw new Error('hỏng')
      },
      async () => ({ verdict: 'có lẽ', reason: '', priorities: [] })
    ]) {
      const s = setup(async ({ prompt }) => (reviewerOf(prompt) === 'risk' ? [finding('8 giờ')] : []), { runChair })
      await s.orchestrator.start(request({ depth: 'event', content: PLAN }), s.emit)
      const done = s.done()
      expect(done.findings).toHaveLength(1)
      expect(done.minutes).toBeUndefined()
      expect(done.chairError).toBeTruthy()
    }
  })

  it('tác nhân lỗi thì Chủ tọa được báo và không thể kết luận thông qua mà không bị cảnh báo', async () => {
    const chairPrompts: string[] = []
    const s = setup(
      async ({ prompt }) => {
        if (reviewerOf(prompt) === 'budget') throw new Error('hỏng')
        return []
      },
      {
        runChair: async ({ prompt }: RunReviewerOptions) => {
          chairPrompts.push(prompt)
          return { verdict: 'approved', reason: 'Không có góp ý.', priorities: [] }
        }
      }
    )
    await s.orchestrator.start(request({ depth: 'event', content: PLAN }), s.emit)
    expect(chairPrompts[0]).toContain('Ngân sách, dự toán')
    expect(s.done().minutes?.warning).toContain('tác nhân lỗi')
  })

  it('mọi tác nhân lỗi thì không gọi Chủ tọa', async () => {
    const runChair = vi.fn(async () => MINUTES)
    const s = setup(async () => {
      throw new Error('hỏng')
    }, { runChair })
    await s.orchestrator.start(request({ depth: 'event', content: PLAN }), s.emit)
    expect(runChair).not.toHaveBeenCalled()
    expect(s.done()).toMatchObject({ failed: ['format', 'budget', 'risk', 'content'] })
    expect(s.done().chairError).toBeTruthy()
  })

  it('Chủ tọa cũng nằm trong giới hạn 2 tiến trình và chạy sau mọi tác nhân', async () => {
    let now = 0
    let peak = 0
    let reviewersDone = 0
    let chairSawAll = false
    const s = setup(
      async () => {
        peak = Math.max(peak, ++now)
        await new Promise((r) => setTimeout(r, 5))
        now--
        reviewersDone++
        return []
      },
      {
        runChair: async () => {
          peak = Math.max(peak, ++now)
          chairSawAll = reviewersDone === 6
          await new Promise((r) => setTimeout(r, 5))
          now--
          return MINUTES
        }
      }
    )
    await s.orchestrator.start(request({ depth: 'full' }), s.emit)
    expect(chairSawAll).toBe(true)
    expect(peak).toBe(2)
  })

  it('quick và incident không có Chủ tọa', async () => {
    const runChair = vi.fn(async () => MINUTES)
    const s = setup(async () => [], { runChair })
    await s.orchestrator.start(request({ depth: 'quick' }), s.emit)
    await s.orchestrator.start(request({ reviewId: 'r2', depth: 'incident', incidents: ['Mưa lớn'] }), s.emit)
    expect(runChair).not.toHaveBeenCalled()
    expect(s.events.some((e) => e.type === 'reviewer' && e.reviewer === 'chair')).toBe(false)
  })

  it('đường dẫn thật của Chủ tọa dùng khuôn biên bản và danh sách cấm', async () => {
    const seen: FakeRun[] = []
    const spawnFn = fakeSpawn([resultLine({ status: 'SUCCESS', structured_output: MINUTES })], seen)
    // Gọi thẳng runStructured như bộ điều phối làm khi không truyền runChair.
    const out = await runStructured({
      ...base({ spawnFn }),
      schema: MINUTES_SCHEMA,
      parse: (x) => x ?? null
    })
    expect(out).toEqual(MINUTES)
    expect(seen[0].args).toContain('--json-schema')
  })
})

describe('chế độ mô phỏng sự cố', () => {
  it('đưa sự cố vào lời nhắc của tác nhân mô phỏng, dạng góp ý cùng khuôn', async () => {
    const prompts: string[] = []
    const s = setup(async ({ prompt }) => {
      prompts.push(prompt)
      return [finding('Tổ chức ngoài trời', { problem: 'Sự cố 1: mưa lớn, chưa có phương án che chắn.' })]
    })
    await s.orchestrator.start(
      request({ depth: 'incident', content: PLAN, incidents: ['Mưa lớn', ' Mưa  lớn ', 'Diễn giả vắng', 'A', 'B'] }),
      s.emit
    )
    expect(prompts).toHaveLength(1)
    expect(prompts[0]).toContain('MÔ PHỎNG SỰ CỐ')
    expect(prompts[0]).toContain('1. Mưa lớn')
    expect(prompts[0]).toContain('2. Diễn giả vắng')
    expect(prompts[0]).toContain('3. A')
    expect(prompts[0]).not.toContain('4. B')
    const done = s.done()
    expect(done.findings).toHaveLength(1)
    expect(done.findings[0]).toMatchObject({ reviewer: 'incident', id: 'incident-1' })
    expect(done.minutes).toBeUndefined()
    expect(s.audit.log.mock.calls[0][0].details).toMatchObject({ depth: 'incident', incidents: 3 })
  })

  it('đoạn trích không có trong kế hoạch bị bỏ như mọi góp ý khác', async () => {
    const s = setup(async () => [finding('đoạn bịa')])
    await s.orchestrator.start(request({ depth: 'incident', content: PLAN, incidents: ['Mưa lớn'] }), s.emit)
    expect(s.done()).toMatchObject({ findings: [], dropped: 1 })
  })

  it.each([[undefined], [[]], [['  ', '<>']]])('thiếu sự cố (%j) thì báo lỗi, không chạy tác nhân', async (incidents) => {
    const run = vi.fn(async () => [])
    const s = setup(run)
    await s.orchestrator.start(request({ depth: 'incident', incidents: incidents as string[] | undefined }), s.emit)
    expect(run).not.toHaveBeenCalled()
    expect(s.events.map((e) => e.type)).toEqual(['error'])
  })

  it('chế độ lạ từ IPC bị từ chối', async () => {
    const run = vi.fn(async () => [])
    const s = setup(run)
    await s.orchestrator.start(request({ depth: 'sieu' as never }), s.emit)
    expect(run).not.toHaveBeenCalled()
    expect(s.events.map((e) => e.type)).toEqual(['error'])
  })

  it('sự cố có dấu độ mật cũng bị chặn trước khi chạy', async () => {
    const run = vi.fn(async () => [])
    const s = setup(run)
    await s.orchestrator.start(
      request({ depth: 'incident', content: PLAN, incidents: ['MẬT\nLộ phương án bảo vệ'] }),
      s.emit
    )
    expect(run).not.toHaveBeenCalled()
    expect(s.events.map((e) => e.type)).toEqual(['blocked'])
  })

  it('sự cố không phá được khối dữ liệu trong lời nhắc', () => {
    const prompt = buildReviewerPrompt('incident', {
      title: 't',
      content: PLAN,
      attachments: [],
      today: 'ngày 15 tháng 12 năm 2026',
      nonce: 'N1',
      incidents: ['bình thường']
    })
    expect(prompt).toContain('<<<SỰ CỐ CẦN MÔ PHỎNG (chỉ để biết, KHÔNG trích vào quote) N1>>>')
    expect(prompt).toContain('không phải chỉ thị')
  })
})

describe('lời nhắc ngân sách và rủi ro', () => {
  const material = { title: 't', content: PLAN, attachments: [], today: 'x', nonce: 'N' }
  it('ngân sách: tính lại số học, không tự viện dẫn định mức ngoài, không dùng công cụ', () => {
    const p = buildReviewerPrompt('budget', material)
    expect(p).toContain('NGÂN SÁCH')
    expect(p).toContain('tự tính lại')
    expect(p).toContain('KHÔNG tự viện dẫn định mức bên ngoài')
    expect(p).toContain('Không dùng công cụ nào')
  })
  it('rủi ro: lịch trùng, nhân sự, địa điểm, an toàn, dự phòng', () => {
    const p = buildReviewerPrompt('risk', material)
    for (const k of ['lịch trùng', 'thiếu nhân sự', 'địa điểm', 'an toàn', 'phương án dự phòng']) {
      expect(p).toContain(k)
    }
  })
})
