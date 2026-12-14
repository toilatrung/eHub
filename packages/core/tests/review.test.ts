import { EventEmitter } from 'events'
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { PassThrough } from 'stream'
import { afterAll, describe, expect, it, vi } from 'vitest'
import type { ReviewEvent, ReviewRequest } from '@ehub/shared/review'
import { ReviewOrchestrator } from '../src/main/services/review/reviewOrchestrator'
import {
  REVIEWER_DENY,
  runReviewer,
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

function setup(run: (o: RunReviewerOptions) => Promise<never[]>, extra = {}) {
  const events: ReviewEvent[] = []
  const audit = { log: vi.fn() }
  const orchestrator = new ReviewOrchestrator({
    resolveBinary: async () => 'agy',
    audit: audit as never,
    run,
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
    expect(calls).toBe(6)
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
