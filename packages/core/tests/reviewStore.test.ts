import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mergeFindings, type SavedReview } from '@ehub/shared/review'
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

describe('useReviewStore: lưu và mở lại kết quả theo hội thoại', () => {
  const conversation = (): { reviewResult?: unknown } => useAppStore.getState().conversations[0] as never

  beforeEach(() => {
    useReviewStore.setState({ run: null })
    api.saveConversation.mockClear()
  })

  it('xong đợt thì lưu vào hội thoại và gọi lưu', async () => {
    await reviewed()
    expect(api.saveConversation).toHaveBeenCalled()
    const saved = conversation().reviewResult as SavedReview
    expect(saved.messageId).toBe('m')
    expect(saved.findings).toHaveLength(1)
    expect(saved.pending).toEqual([saved.findings[0].id])
  })

  it('áp dụng cập nhật danh sách chưa áp, hoàn tác trả lại', async () => {
    await reviewed()
    useReviewStore.getState().apply()
    let saved = conversation().reviewResult as SavedReview
    expect(saved.findings).toHaveLength(1)
    expect(saved.pending).toEqual([])
    useReviewStore.getState().undo()
    saved = conversation().reviewResult as SavedReview
    expect(saved.pending).toHaveLength(1)
  })

  it('đóng bảng rồi mở lại đúng bản nháp thì khôi phục, góp ý đã áp không hiện lại', async () => {
    await reviewed()
    useReviewStore.getState().apply()
    useReviewStore.getState().close()
    expect(useReviewStore.getState().run).toBeNull()
    useReviewStore.getState().restore('c', 'm', undefined)
    expect(run().restored).toBe(true)
    expect(run().status).toBe('done')
    expect(run().findings).toEqual([])
    expect(run().allFindings).toHaveLength(1)
    expect(run().notice).toContain('đã lưu')
    // Chưa áp thì áp tiếp được sau khi mở lại.
    useReviewStore.getState().undo()
  })

  it('mở lại góp ý chưa áp rồi áp tiếp lên văn bản hiện tại', async () => {
    await reviewed()
    useReviewStore.getState().close()
    useReviewStore.getState().restore('c', 'm', undefined)
    expect(run().findings).toHaveLength(1)
    useReviewStore.getState().toggle(run().findings[0].id)
    useReviewStore.getState().apply()
    expect(draft().content).toContain('gửi')
  })

  it('không khôi phục cho bản nháp khác, và không đè đợt đang chạy', async () => {
    await reviewed()
    useReviewStore.getState().close()
    useReviewStore.getState().restore('c', 'm-khac', undefined)
    useReviewStore.getState().restore('c', 'm', 3)
    expect(useReviewStore.getState().run).toBeNull()
    useReviewStore.getState().restore('c', 'm', undefined)
    useReviewStore.setState({ run: { ...run(), status: 'running' } })
    const id = run().reviewId
    useReviewStore.getState().restore('c', 'm', undefined)
    expect(run().reviewId).toBe(id)
    expect(run().status).toBe('running')
  })

  it('bỏ qua dữ liệu đã lưu bị hỏng', async () => {
    await reviewed()
    useReviewStore.getState().close()
    useAppStore.setState({
      conversations: [{ id: 'c', messages: [], reviewResult: { v: 1, junk: true } }] as never
    })
    useReviewStore.getState().restore('c', 'm', undefined)
    expect(useReviewStore.getState().run).toBeNull()
  })

  it('"Xóa kết quả" xoá khỏi hội thoại và lưu lại', async () => {
    await reviewed()
    api.saveConversation.mockClear()
    useReviewStore.getState().forget()
    expect(useReviewStore.getState().run).toBeNull()
    expect(conversation().reviewResult).toBeUndefined()
    expect(api.saveConversation).toHaveBeenCalledTimes(1)
    useReviewStore.getState().restore('c', 'm', undefined)
    expect(useReviewStore.getState().run).toBeNull()
  })

  it('lỗi hoặc bị chặn thì không lưu gì', async () => {
    useAppStore.setState({
      conversations: [{ id: 'c', messages: [] }] as never,
      liveDraft: { conversationId: 'c', messageId: 'm', title: 'x', content: DOC, streaming: false, updatedAt: 0 }
    })
    await useReviewStore.getState().start('quick')
    api.saveConversation.mockClear()
    useReviewStore.getState().handleEvent({ type: 'blocked', reviewId: run().reviewId, message: 'Có dấu độ mật' })
    expect(run().status).toBe('blocked')
    expect(api.saveConversation).not.toHaveBeenCalled()
    expect(conversation().reviewResult).toBeUndefined()
  })
})

describe('useReviewStore: xung đột và sự kiện lạ', () => {
  beforeEach(() => useReviewStore.setState({ run: null }))

  const DOC2 = 'Kinh phí là 10 triệu đồng.'
  async function conflicted(): Promise<void> {
    useAppStore.setState({
      conversations: [{ id: 'c', messages: [] }] as never,
      liveDraft: { conversationId: 'c', messageId: 'm', title: 'x', content: DOC2, streaming: false, updatedAt: 0 }
    })
    await useReviewStore.getState().start('full')
    const { findings } = mergeFindings(DOC2, [
      { reviewer: 'budget', findings: [{ severity: 'must_fix', quote: '10 triệu', problem: 'Sai', replacement: '12 triệu' }] },
      { reviewer: 'content', findings: [{ severity: 'should_fix', quote: '10 triệu', problem: 'Khác', replacement: '15 triệu' }] }
    ])
    useReviewStore.getState().handleEvent({
      type: 'done', reviewId: run().reviewId, findings, dropped: 0, failed: [], skippedAttachments: []
    })
  }

  it('chọn một góp ý xung đột thì bỏ chọn bên kia', async () => {
    await conflicted()
    const [a, b] = run().findings
    expect(a.conflictsWith).toContain(b.id)
    useReviewStore.getState().toggle(a.id)
    useReviewStore.getState().toggle(b.id)
    expect(run().selected).toEqual([b.id])
    useReviewStore.getState().apply()
    expect(draft().content).toContain(b.replacement)
  })

  it('áp một bên của xung đột thì bên kia không còn áp được', async () => {
    await conflicted()
    const [a, b] = run().findings
    useReviewStore.getState().toggle(a.id)
    useReviewStore.getState().apply()
    const other = run().findings.find((f) => f.id === b.id)!
    expect(other.applicable).toBe(false)
    useReviewStore.getState().toggle(b.id)
    expect(run().selected).toEqual([])
    useReviewStore.getState().undo()
    expect(run().findings.every((f) => f.applicable)).toBe(true)
  })

  it('khi đợt xong, tác nhân chưa báo xong được coi là xong, tác nhân lỗi giữ lỗi', async () => {
    useAppStore.setState({
      conversations: [{ id: 'c', messages: [] }] as never,
      liveDraft: { conversationId: 'c', messageId: 'm', title: 'x', content: DOC2, streaming: false, updatedAt: 0 }
    })
    await useReviewStore.getState().start('event')
    useReviewStore.getState().handleEvent({
      type: 'done', reviewId: run().reviewId, findings: [], dropped: 0, failed: ['risk'], skippedAttachments: [],
      chairError: 'Chủ tọa lỗi'
    })
    const states = Object.fromEntries(run().reviewers.map((r) => [r.id, r.state]))
    expect(states).toEqual({ format: 'done', budget: 'done', risk: 'error', content: 'done', chair: 'error' })
  })

  it('bỏ qua sự kiện của đợt khác; sự kiện aborted đóng bảng', async () => {
    await conflicted()
    useReviewStore.getState().handleEvent({ type: 'blocked', reviewId: 'review-khac', message: 'x' })
    expect(run().status).toBe('done')
    useReviewStore.getState().handleEvent({ type: 'aborted', reviewId: run().reviewId })
    expect(useReviewStore.getState().run).toBeNull()
  })

  it('startReview lỗi thì hiện trạng thái lỗi', async () => {
    api.startReview.mockImplementationOnce(async () => {
      throw new Error('Không khởi chạy được')
    })
    useAppStore.setState({
      conversations: [{ id: 'c', messages: [] }] as never,
      liveDraft: { conversationId: 'c', messageId: 'm', title: 'x', content: DOC, streaming: false, updatedAt: 0 }
    })
    await useReviewStore.getState().start('quick')
    expect(run().status).toBe('error')
    expect(run().message).toBe('Không khởi chạy được')
  })
})
