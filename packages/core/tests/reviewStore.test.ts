import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mergeFindings } from '@ehub/shared/review'
import { useAppStore } from '../src/renderer/stores/useAppStore'
import { useReviewStore } from '../src/renderer/stores/useReviewStore'

const DOC = 'Đề nghị gữi báo cáo trước ngày 20/12.'
const api = {
  onReviewEvent: vi.fn(),
  startReview: vi.fn(async () => true),
  abortReview: vi.fn(async () => true),
  saveConversation: vi.fn(async () => true),
  saveDraftDocx: vi.fn(async () => ({ path: 'C:/p/Van-ban/bien-ban.docx' }))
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

async function startOnDraft(depth: 'event' | 'incident', incidents?: string[]): Promise<void> {
  useAppStore.setState({
    conversations: [{ id: 'c', messages: [] }] as never,
    projects: [{ id: 'p', path: 'C:/p' }] as never,
    activeProjectId: 'p',
    liveDraft: { conversationId: 'c', messageId: 'm', title: 'Kế hoạch', content: DOC, streaming: false, updatedAt: 0 }
  })
  await useReviewStore.getState().start(depth, incidents)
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

describe('useReviewStore: chế độ sự kiện và mô phỏng sự cố', () => {
  beforeEach(() => {
    useReviewStore.setState({ run: null })
    api.startReview.mockClear()
    api.saveDraftDocx.mockClear()
  })

  it('chế độ event hiện 4 tác nhân và Chủ tọa, cuối cùng nhận biên bản', async () => {
    await startOnDraft('event')
    expect(run().reviewers.map((r) => r.id)).toEqual(['format', 'budget', 'risk', 'content', 'chair'])
    const { findings } = mergeFindings(DOC, [
      { reviewer: 'budget', findings: [{ severity: 'must_fix', quote: 'gữi', problem: 'Sai', replacement: 'gửi' }] }
    ])
    useReviewStore.getState().handleEvent({
      type: 'done',
      reviewId: run().reviewId,
      findings,
      dropped: 0,
      failed: [],
      skippedAttachments: [],
      minutes: { verdict: 'rejected', reason: 'Sai nặng.', priorities: [{ findingId: 'budget-1', action: 'Sửa ngay' }], droppedPriorities: 0 }
    })
    expect(run().minutes?.verdict).toBe('rejected')
  })

  it('chế độ incident gửi sự cố đã làm sạch, không chạy khi không có sự cố', async () => {
    await startOnDraft('incident', ['  ', '<>'])
    expect(api.startReview).not.toHaveBeenCalled()
    expect(useReviewStore.getState().run).toBeNull()
    await startOnDraft('incident', ['Mưa  lớn', 'Diễn giả vắng'])
    expect(api.startReview).toHaveBeenCalledWith(
      expect.objectContaining({ depth: 'incident', incidents: ['Mưa lớn', 'Diễn giả vắng'] })
    )
    expect(run().reviewers.map((r) => r.id)).toEqual(['incident'])
    expect(run().incidents).toEqual(['Mưa lớn', 'Diễn giả vắng'])
  })

  it('xuất biên bản thành .docx trong thư mục dự án, gồm cả góp ý đã áp dụng', async () => {
    await startOnDraft('event')
    const { findings } = mergeFindings(DOC, [
      { reviewer: 'budget', findings: [{ severity: 'must_fix', quote: 'gữi', problem: 'Sai chính tả', replacement: 'gửi' }] }
    ])
    useReviewStore.getState().handleEvent({
      type: 'done',
      reviewId: run().reviewId,
      findings,
      dropped: 0,
      failed: [],
      skippedAttachments: [],
      minutes: { verdict: 'approved_with_changes', reason: 'Sửa lỗi.', priorities: [{ findingId: 'budget-1', action: 'Sửa chính tả' }], droppedPriorities: 0 }
    })
    useReviewStore.getState().toggle('budget-1')
    useReviewStore.getState().apply()
    expect(run().findings).toEqual([])
    await useReviewStore.getState().exportMinutes()
    const [dir, title, markdown] = api.saveDraftDocx.mock.calls[0] as unknown as [string, string, string]
    expect(dir).toBe('C:/p')
    expect(title).toContain('Biên bản thẩm định')
    expect(markdown).toContain('Sửa chính tả (Phải sửa, Ngân sách, dự toán: Sai chính tả)')
    expect(run().exportedPath).toBe('C:/p/Van-ban/bien-ban.docx')
  })

  it('không xuất khi chưa có biên bản', async () => {
    await startOnDraft('event')
    await useReviewStore.getState().exportMinutes()
    expect(api.saveDraftDocx).not.toHaveBeenCalled()
  })
})
