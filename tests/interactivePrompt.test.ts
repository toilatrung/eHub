import { beforeEach, describe, expect, it, vi } from 'vitest'
import { normalizeAskUserArgs } from '../src/main/services/desktop/desktopMcpServer'

describe('normalizeAskUserArgs (Interactive Prompt luôn có câu hỏi)', () => {
  it('giữ nguyên tham số chuẩn', () => {
    const r = normalizeAskUserArgs({
      kind: 'question',
      title: 'Chọn mẫu',
      message: 'Bạn muốn dùng mẫu nào?',
      options: ['Mẫu 1', 'Mẫu 2']
    })
    expect(r).toEqual({
      kind: 'question',
      title: 'Chọn mẫu',
      message: 'Bạn muốn dùng mẫu nào?',
      options: ['Mẫu 1', 'Mẫu 2'],
      allowMultiple: false
    })
  })

  it('nhận câu hỏi đặt ở trường khác (question/prompt/text)', () => {
    expect(normalizeAskUserArgs({ title: 'X', question: 'Gửi cho ai?' })?.message).toBe('Gửi cho ai?')
    expect(normalizeAskUserArgs({ prompt: 'Số hiệu văn bản?' })?.message).toBe('Số hiệu văn bản?')
    expect(normalizeAskUserArgs({ text: 'Ngày ký?' })?.message).toBe('Ngày ký?')
  })

  it('chỉ có tiêu đề thì dùng tiêu đề làm câu hỏi', () => {
    const r = normalizeAskUserArgs({ title: 'Bạn có muốn xuất Word không?' })
    expect(r?.message).toBe('Bạn có muốn xuất Word không?')
    expect(r?.title).toBeTruthy()
  })

  it('đọc được arguments dạng chuỗi JSON và options dạng đối tượng', () => {
    const r = normalizeAskUserArgs(
      JSON.stringify({ message: 'Chọn cơ quan', options: [{ label: 'UBND' }, { value: 'Sở GD' }] })
    )
    expect(r?.message).toBe('Chọn cơ quan')
    expect(r?.options).toEqual(['UBND', 'Sở GD'])
  })

  it('chỉ có phương án thì thêm lời nhắc chọn', () => {
    const r = normalizeAskUserArgs({ options: ['Có', 'Không'] })
    expect(r?.message).toMatch(/chọn/)
    expect(r?.options).toEqual(['Có', 'Không'])
  })

  it('không có nội dung gì thì trả null (không hiện prompt rỗng)', () => {
    expect(normalizeAskUserArgs({})).toBeNull()
    expect(normalizeAskUserArgs({ title: '  ', message: '' })).toBeNull()
    expect(normalizeAskUserArgs(undefined)).toBeNull()
  })
})

// ---- Hàng đợi tin nhắn bổ sung khi AI đang trả lời ----
const sendPrompt = vi.fn(async (_payload?: unknown) => undefined)
const abortConversation = vi.fn(async (_id?: string) => undefined)
const respondToInteraction = vi.fn(async (_res?: unknown) => true)
;(globalThis as unknown as { window: unknown }).window = {
  googleAI: new Proxy(
    { sendPrompt, abortConversation, respondToInteraction },
    {
      get: (target, key) =>
        (target as Record<string, unknown>)[key as string] ?? vi.fn(async () => undefined)
    }
  )
}

const { useAppStore } = await import('../src/renderer/src/stores/useAppStore')

function seedStreaming(): void {
  useAppStore.setState({
    projects: [{ id: 'p1', name: 'test', path: 'C:\\proj' } as never],
    activeProjectId: 'p1',
    activeConversationId: 'c1',
    streamingConversationIds: { c1: true },
    queuedMessages: {},
    pendingInteractions: [],
    skills: [],
    conversations: [
      {
        id: 'c1',
        projectId: 'p1',
        title: 'Soạn công văn',
        createdAt: 1,
        updatedAt: 1,
        agyConversationId: 'agy-1',
        messages: [
          { id: 'u1', role: 'user', content: 'Soạn công văn', createdAt: 1 },
          { id: 'a1', role: 'assistant', content: 'Đang soạn', createdAt: 2, status: 'streaming' }
        ]
      } as never
    ]
  })
}

const tick = (): Promise<void> => new Promise((r) => setTimeout(r, 5))

describe('gửi thêm ngữ cảnh khi AI đang trả lời', () => {
  beforeEach(() => {
    sendPrompt.mockClear()
    abortConversation.mockClear()
    seedStreaming()
  })

  it('xếp hàng rồi tự gửi gộp một lượt khi lượt hiện tại xong', async () => {
    const s = useAppStore.getState()
    s.queueMessage('c1', { text: 'Thêm: gửi Sở Nội vụ' })
    s.queueMessage('c1', { text: 'Ký: Chủ tịch' })
    // Đang trả lời thì chưa gửi.
    await s.flushQueuedMessages('c1')
    expect(sendPrompt).not.toHaveBeenCalled()

    useAppStore.getState().handleStreamEvent({
      type: 'result',
      conversationId: 'c1',
      messageId: 'a1',
      response: 'Xong'
    } as never)
    await tick()

    expect(sendPrompt).toHaveBeenCalledTimes(1)
    const payload = sendPrompt.mock.calls[0][0] as { prompt: string }
    expect(payload.prompt).toContain('Thêm: gửi Sở Nội vụ')
    expect(payload.prompt).toContain('Ký: Chủ tịch')
    expect(useAppStore.getState().queuedMessages.c1).toBeUndefined()
    const conv = useAppStore.getState().conversations.find((c) => c.id === 'c1')!
    expect(conv.messages.map((m) => m.role)).toEqual(['user', 'assistant', 'user', 'assistant'])
  })

  it('bấm Dừng thì giữ hàng đợi, không tự gửi', async () => {
    useAppStore.getState().queueMessage('c1', { text: 'bổ sung' })
    useAppStore.getState().handleStreamEvent({
      type: 'aborted',
      conversationId: 'c1',
      messageId: 'a1'
    } as never)
    await tick()
    expect(sendPrompt).not.toHaveBeenCalled()
    expect(useAppStore.getState().queuedMessages.c1).toHaveLength(1)
  })

  it('"Gửi ngay" dừng lượt đang chạy rồi gửi', async () => {
    useAppStore.getState().queueMessage('c1', { text: 'đổi sang Quyết định' })
    await useAppStore.getState().flushQueuedMessages('c1', { interrupt: true })
    expect(abortConversation).toHaveBeenCalledWith('c1')
    expect(sendPrompt).toHaveBeenCalledTimes(1)
    expect((sendPrompt.mock.calls[0][0] as { prompt: string }).prompt).toContain(
      'đổi sang Quyết định'
    )
  })

  it('bỏ một tin đang chờ', () => {
    useAppStore.getState().queueMessage('c1', { text: 'a' })
    const id = useAppStore.getState().queuedMessages.c1[0].id
    useAppStore.getState().removeQueuedMessage('c1', id)
    expect(useAppStore.getState().queuedMessages.c1).toBeUndefined()
  })
})
