import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mergeFindings } from '@ehub/shared/review'
import { useAppStore } from '../src/renderer/stores/useAppStore'
import { useReviewStore } from '../src/renderer/stores/useReviewStore'

const DOC = 'Đề nghị gữi báo cáo trước ngày 20/12.'
const api = {
  onReviewEvent: vi.fn(),
  startReview: vi.fn(async () => true),
  abortReview: vi.fn(async () => true),
  saveConversation: vi.fn(async () => true)
}
;(globalThis as unknown as { window: unknown }).window = { googleAI: api }

const draft = () => useAppStore.getState().liveDraft!
const run = () => useReviewStore.getState().run!

async function reviewed(): Promise<void> {
  useAppStore.setState({
    conversations: [{ id: 'c', messages: [] }] as never,
    liveDraft: {
      conversationId: 'c',
      messageId: 'm',
      title: 'Công văn',
      content: DOC,
      streaming: false,
      updatedAt: 0
    }
  })
  await useReviewStore.getState().start('quick')
  const { findings } = mergeFindings(DOC, [
    {
      reviewer: 'style',
      findings: [{ severity: 'must_fix', quote: 'gữi', problem: 'Sai', replacement: 'gửi' }]
    }
  ])
  useReviewStore.getState().handleEvent({
    type: 'done',
    reviewId: run().reviewId,
    findings,
    dropped: 0,
    failed: [],
    skippedAttachments: []
  })
  useReviewStore.getState().toggle(findings[0].id)
}

describe('useReviewStore', () => {
  beforeEach(() => useReviewStore.setState({ run: null }))

  it('áp dụng góp ý đã chọn rồi hoàn tác', async () => {
    await reviewed()
    useReviewStore.getState().apply()
    expect(draft().content).toContain('gửi')
    expect(run().findings).toEqual([])
    useReviewStore.getState().undo()
    expect(draft().content).toBe(DOC)
    expect(run().findings).toHaveLength(1)
  })

  it('không hoàn tác đè lên phần người dùng sửa thêm', async () => {
    await reviewed()
    useReviewStore.getState().apply()
    useAppStore.getState().updateLiveDraftContent(`${draft().content} Thêm.`)
    useReviewStore.getState().undo()
    expect(draft().content).toContain('Thêm.')
    expect(draft().content).toContain('gửi')
  })

  it('không áp khi đoạn đã bị người dùng sửa', async () => {
    await reviewed()
    useAppStore.getState().updateLiveDraftContent('Văn bản khác.')
    useReviewStore.getState().apply()
    expect(draft().content).toBe('Văn bản khác.')
    expect(run().notice).toContain('không áp được')
  })

  it('đóng khi đang chạy thì dừng đợt thẩm định', async () => {
    await reviewed()
    useReviewStore.setState({ run: { ...run(), status: 'running' } })
    useReviewStore.getState().close()
    expect(api.abortReview).toHaveBeenCalled()
    expect(useReviewStore.getState().run).toBeNull()
  })
})
