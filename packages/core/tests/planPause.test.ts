import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { DocPlan } from '@ehub/shared/docPlan'

const store: Record<string, string> = {}
;(globalThis as unknown as { localStorage: unknown }).localStorage = {
  getItem: (k: string) => store[k] ?? null,
  setItem: (k: string, v: string) => void (store[k] = v),
  removeItem: (k: string) => void delete store[k]
}

const api = {
  abortConversation: vi.fn(async (_id: string) => true),
  saveDraftDocx: vi.fn(async (_p: string, title: string) => ({ path: `C:/p/${title}.docx` }))
}
;(globalThis as unknown as { window: unknown }).window = { googleAI: api }

const { useAppStore } = await import('../src/renderer/stores/useAppStore')
const { usePlanStore } = await import('../src/renderer/stores/usePlanStore')

const BODY = '```egov-doc\nCÔNG VĂN\nNội dung văn bản.\n```'
const CONV = 'conv-1'

/** Điều khiển lượt trả lời giả: mỗi lần sendMessage tạo một tin đang stream, test tự kết thúc. */
let sends = 0
let delaySend = false
let releaseSend: (() => void) | null = null

function finishTurn(status: 'done' | 'aborted', content = BODY): void {
  useAppStore.setState((s) => ({
    streamingConversationIds: { ...s.streamingConversationIds, [CONV]: false },
    conversations: s.conversations.map((c) =>
      c.id === CONV
        ? { ...c, messages: c.messages.map((m, i) => (i === c.messages.length - 1 ? { ...m, status, content } : m)) }
        : c
    )
  }))
}

function installFakeApp(): void {
  sends = 0
  useAppStore.setState({
    projects: [{ id: 'p', path: 'C:/p' }] as never,
    activeProjectId: 'p',
    activeConversationId: null,
    conversations: [],
    streamingConversationIds: {},
    sendMessage: (async () => {
      sends++
      if (delaySend) await new Promise<void>((r) => (releaseSend = r))
      useAppStore.setState((s) => {
        const msg = { id: `m${sends}`, role: 'assistant', content: '', status: 'streaming' }
        const exists = s.conversations.some((c) => c.id === CONV)
        return {
          streamingConversationIds: { ...s.streamingConversationIds, [CONV]: true },
          conversations: exists
            ? s.conversations.map((c) => (c.id === CONV ? { ...c, messages: [...c.messages, msg] } : c))
            : [...s.conversations, { id: CONV, messages: [msg] }]
        } as never
      })
      return CONV
    }) as never
  })
  api.abortConversation.mockImplementation(async () => {
    finishTurn('aborted', '')
    return true
  })
}

function mkPlan(): DocPlan {
  const step = (n: number) => ({
    id: `s${n}`,
    title: `Văn bản ${n}`,
    docType: 'Công văn',
    instructions: '',
    status: 'pending' as const
  })
  return {
    id: 'plan',
    projectId: 'p',
    name: 'Kế hoạch thử',
    goal: '',
    steps: [step(1), step(2), step(3)],
    status: 'ready',
    createdAt: 0,
    updatedAt: 0
  }
}

const plan = () => usePlanStore.getState().plans[0]
const statuses = () => plan().steps.map((s) => s.status)
const tick = () => new Promise((r) => setTimeout(r, 0))

describe('usePlanStore · Tạm dừng', () => {
  beforeEach(() => {
    delaySend = false
    releaseSend = null
    api.abortConversation.mockClear()
    api.saveDraftDocx.mockClear()
    installFakeApp()
    usePlanStore.setState({ plans: [mkPlan()], activePlanId: 'plan', runningPlanId: null, stopRequested: false })
  })

  it('tạm dừng khi bước 2 đang chạy rồi chạy tiếp từ bước 2', async () => {
    const st = usePlanStore.getState()
    const run = st.runPlan('plan')
    await tick()
    finishTurn('done') // bước 1 xong
    await tick()
    await tick()
    expect(statuses()).toEqual(['done', 'running', 'pending'])

    usePlanStore.getState().pause()
    await run

    expect(api.abortConversation).toHaveBeenCalledWith(CONV)
    expect(statuses()).toEqual(['done', 'error', 'pending'])
    expect(plan().steps[1].error).toBe('Đã dừng.')
    expect(plan().status).toBe('paused')
    expect(usePlanStore.getState().runningPlanId).toBeNull()
    expect(usePlanStore.getState().stopRequested).toBe(false)

    // chạy lại: tiếp từ bước 2
    const again = usePlanStore.getState().runPlan('plan')
    for (let i = 0; i < 2; i++) {
      await tick()
      await tick()
      finishTurn('done')
    }
    await again
    expect(statuses()).toEqual(['done', 'done', 'done'])
    expect(plan().status).toBe('done')
    expect(sends).toBe(4) // 1, 2 (bị dừng), 2 lại, 3
  })

  it('tạm dừng khi không chạy gì thì không lỗi và không để cờ dừng treo', async () => {
    expect(() => usePlanStore.getState().pause()).not.toThrow()
    expect(api.abortConversation).not.toHaveBeenCalled()
    expect(usePlanStore.getState().stopRequested).toBe(false)
    // chạy kế hoạch sau đó không bị dừng nhầm
    const run = usePlanStore.getState().runPlan('plan')
    for (let i = 0; i < 3; i++) {
      await tick()
      await tick()
      finishTurn('done')
    }
    await run
    expect(statuses()).toEqual(['done', 'done', 'done'])
  })

  it('runSingleStep rồi tạm dừng', async () => {
    const run = usePlanStore.getState().runSingleStep('plan', 's2')
    await tick()
    expect(statuses()).toEqual(['pending', 'running', 'pending'])
    usePlanStore.getState().pause()
    await run
    expect(api.abortConversation).toHaveBeenCalledWith(CONV)
    expect(statuses()).toEqual(['pending', 'error', 'pending'])
    expect(plan().steps[1].error).toBe('Đã dừng.')
    expect(plan().status).toBe('paused')
    expect(usePlanStore.getState().runningPlanId).toBeNull()
    expect(usePlanStore.getState().stopRequested).toBe(false)
  })

  it('tạm dừng ngay lúc đang gửi yêu cầu (chưa stream) vẫn dừng được lượt đó', async () => {
    delaySend = true
    const run = usePlanStore.getState().runPlan('plan')
    await tick()
    usePlanStore.getState().pause() // sendMessage chưa trả về
    releaseSend?.()
    await tick()
    await tick()
    // lượt vừa bắt đầu stream phải bị hủy, không chờ AI soạn xong
    expect(api.abortConversation).toHaveBeenCalledWith(CONV)
    await run
    expect(statuses()).toEqual(['error', 'pending', 'pending'])
    expect(plan().status).toBe('paused')
    expect(usePlanStore.getState().stopRequested).toBe(false)
  })
})
