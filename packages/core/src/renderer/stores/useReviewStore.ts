/** Trạng thái đợt thẩm định đang hiện trên tab Thẩm định (mỗi lúc một đợt). */
import { create } from 'zustand'
import { applyDocEdits, findEditRanges } from '@ehub/shared/docEdits'
import {
  agentsForDepth,
  minutesToMarkdown,
  normalizeIncidents,
  sanitizeSavedReview,
  toEditPairs,
  type AgentId,
  type ReviewDepth,
  type ReviewerId,
  type ReviewerState,
  type ReviewEvent,
  type ReviewFinding,
  type ReviewMinutes,
  type SavedReview
} from '@ehub/shared/review'
import { useAppStore } from './useAppStore'

/** Lúc giao diện nhận sự kiện bắt đầu và kết thúc của một tác nhân. */
export interface AgentTiming {
  startedAt?: number
  endedAt?: number
}

export interface ReviewRun {
  reviewId: string
  conversationId: string
  messageId: string
  docIndex?: number
  depth: ReviewDepth
  title: string
  projectPath: string
  /** Sự cố đã mô phỏng (chế độ incident). */
  incidents: string[]
  status: 'running' | 'done' | 'blocked' | 'error'
  reviewers: { id: AgentId; state: ReviewerState; error?: string }[]
  findings: ReviewFinding[]
  /** Danh sách góp ý đầy đủ của đợt, không đổi sau khi áp dụng; dùng cho biên bản. */
  allFindings: ReviewFinding[]
  selected: string[]
  dropped: number
  failed: ReviewerId[]
  skippedAttachments: string[]
  /** Biên bản của Chủ tọa. */
  minutes?: ReviewMinutes
  chairError?: string
  /** Đường dẫn tệp biên bản đã xuất. */
  exportedPath?: string
  /** Lý do bị chặn hoặc lỗi. */
  message?: string
  /** Thời điểm có kết quả; dùng khi lưu và khi mở lại. */
  createdAt: number
  /** Kết quả mở lại từ bản đã lưu của hội thoại, không phải đợt vừa chạy. */
  restored?: boolean
  /** Số góp ý không lưu được (quá dài hoặc quá nhiều). */
  omitted?: number
  /** Lúc bấm thẩm định. Các mốc giờ dưới đây không được lưu nên kết quả mở lại không có. */
  startedAt?: number
  /** Lúc nhận sự kiện tác nhân đầu tiên: đã đọc tệp và quét dấu độ mật xong. */
  preparedAt?: number
  /** Lúc đợt kết thúc: xong, bị chặn hoặc lỗi. */
  finishedAt?: number
  times?: Partial<Record<AgentId, AgentTiming>>
  /** Tên các tệp đính kèm gửi đi đối chiếu. */
  attachmentNames?: string[]
  /** Kết quả lần áp dụng gần nhất. */
  notice?: string
  /** Văn bản trước và sau lần áp dụng gần nhất, để hoàn tác. */
  undo?: { before: string; after: string; findings: ReviewFinding[] }
}

interface ReviewState {
  run: ReviewRun | null
  start: (depth: ReviewDepth, incidents?: string[]) => Promise<void>
  handleEvent: (event: ReviewEvent) => void
  toggle: (id: string) => void
  apply: () => void
  undo: () => void
  /** Lưu biên bản của Chủ tọa thành tài liệu Word trong thư mục Van-ban của dự án. */
  exportMinutes: () => Promise<void>
  /** Dừng (nếu đang chạy) và đóng bảng. */
  close: () => void
  /** Mở lại kết quả đã lưu của hội thoại nếu đúng bản nháp này và chưa có đợt nào đang hiện. */
  restore: (conversationId: string, messageId: string, docIndex?: number) => void
  /** Xoá kết quả đã lưu của hội thoại và đóng bảng. */
  forget: () => void
}

function toSaved(run: ReviewRun): SavedReview {
  return {
    v: 1,
    reviewId: run.reviewId,
    messageId: run.messageId,
    ...(run.docIndex !== undefined ? { docIndex: run.docIndex } : {}),
    depth: run.depth,
    title: run.title,
    createdAt: run.createdAt,
    incidents: run.incidents,
    findings: run.allFindings,
    pending: run.findings.map((f) => f.id),
    dropped: run.dropped,
    failed: run.failed,
    skippedAttachments: run.skippedAttachments,
    ...(run.minutes ? { minutes: run.minutes } : {}),
    ...(run.chairError ? { chairError: run.chairError } : {}),
    omitted: run.omitted ?? 0
  }
}

/** Ghi (hoặc xoá, khi `saved` rỗng) kết quả thẩm định vào hội thoại rồi lưu hội thoại. */
function saveToConversation(conversationId: string, saved: SavedReview | undefined): void {
  const app = useAppStore.getState()
  const conv = app.conversations.find((c) => c.id === conversationId)
  if (!conv) return
  const { reviewResult: _old, ...rest } = conv
  void _old
  const next = saved ? { ...rest, reviewResult: saved } : rest
  useAppStore.setState({ conversations: app.conversations.map((c) => (c.id === conversationId ? next : c)) })
  void Promise.resolve(window.googleAI.saveConversation(next)).catch(() => undefined)
}

/** Lưu trạng thái hiện tại của đợt đã có kết quả (sau khi xong, áp dụng, hoàn tác). */
function persist(run: ReviewRun | null): void {
  if (!run || run.status !== 'done') return
  saveToConversation(run.conversationId, sanitizeSavedReview(toSaved(run)) ?? undefined)
}

/** Bản nháp đang mở, chỉ khi đúng là bản đã được thẩm định. */
function reviewedDraft(run: ReviewRun): { content: string } | null {
  const draft = useAppStore.getState().liveDraft
  return draft &&
    draft.conversationId === run.conversationId &&
    draft.messageId === run.messageId &&
    draft.docIndex === run.docIndex
    ? draft
    : null
}

let listening = false

export const useReviewStore = create<ReviewState>((set, get) => ({
  run: null,

  start: async (depth, incidentInput) => {
    const app = useAppStore.getState()
    const draft = app.liveDraft
    const conversation = app.conversations.find((c) => c.id === draft?.conversationId)
    if (!draft || !conversation || draft.streaming || !draft.content.trim()) return
    const incidents = depth === 'incident' ? normalizeIncidents(incidentInput) : []
    if (depth === 'incident' && incidents.length === 0) return
    get().close()
    if (!listening) {
      listening = true
      window.googleAI.onReviewEvent((event) => get().handleEvent(event))
    }
    const attachments = conversation.messages
      .flatMap((m) => m.attachments ?? [])
      .filter((a) => a.type !== 'folder')
      .map((a) => a.path)
    const paths = [...new Set(attachments)]
    const startedAt = Date.now()
    const reviewId = `review-${startedAt}`
    const projectPath = app.projects.find((p) => p.id === app.activeProjectId)?.path ?? ''
    set({
      run: {
        reviewId,
        conversationId: draft.conversationId,
        messageId: draft.messageId,
        docIndex: draft.docIndex,
        depth,
        title: draft.title,
        projectPath,
        incidents,
        createdAt: startedAt,
        startedAt,
        attachmentNames: paths.map((p) => p.split(/[\\/]/).pop() ?? p),
        status: 'running',
        reviewers: agentsForDepth(depth).map((id) => ({ id, state: 'queued' })),
        findings: [],
        allFindings: [],
        selected: [],
        dropped: 0,
        failed: [],
        skippedAttachments: []
      }
    })
    try {
      await window.googleAI.startReview({
        reviewId,
        conversationId: draft.conversationId,
        projectPath,
        title: draft.title,
        content: draft.content,
        attachments: paths,
        depth,
        ...(depth === 'incident' ? { incidents } : {})
      })
    } catch (err) {
      get().handleEvent({
        type: 'error',
        reviewId,
        message: err instanceof Error ? err.message : String(err)
      })
    }
  },

  handleEvent: (event) => {
    const run = get().run
    if (!run || event.reviewId !== run.reviewId) return
    const now = Date.now()
    if (event.type === 'reviewer') {
      const time = run.times?.[event.reviewer]
      set({
        run: {
          ...run,
          preparedAt: run.preparedAt ?? now,
          times: {
            ...run.times,
            [event.reviewer]:
              event.state === 'running'
                ? { startedAt: now }
                : event.state === 'queued'
                  ? {}
                  : { ...time, endedAt: now }
          },
          reviewers: run.reviewers.map((r) =>
            r.id === event.reviewer ? { id: r.id, state: event.state, error: event.error } : r
          )
        }
      })
    } else if (event.type === 'done') {
      const { findings, dropped, failed, skippedAttachments, minutes, chairError } = event
      const next: ReviewRun = {
        ...run,
        status: 'done',
        // Đợt đã xong: tác nhân nào chưa báo xong thì coi là xong (lỗi thì giữ lỗi), không để kẹt "đang rà".
        reviewers: run.reviewers.map((r) => ({
          id: r.id,
          state:
            r.id === 'chair'
              ? minutes
                ? 'done'
                : chairError
                  ? 'error'
                  : r.state === 'queued' || r.state === 'running'
                    ? 'done'
                    : r.state
              : failed.includes(r.id as ReviewerId)
                ? 'error'
                : r.state === 'queued' || r.state === 'running'
                  ? 'done'
                  : r.state,
          error: r.error
        })),
        findings,
        allFindings: findings,
        dropped,
        failed,
        skippedAttachments,
        minutes,
        chairError,
        createdAt: now,
        finishedAt: now
      }
      set({ run: next })
      persist(next)
    } else if (event.type === 'blocked' || event.type === 'error') {
      set({ run: { ...run, status: event.type, message: event.message, finishedAt: now } })
    } else {
      set({ run: null })
    }
  },

  toggle: (id) => {
    const run = get().run
    const finding = run?.findings.find((f) => f.id === id)
    if (!run || !finding?.applicable) return
    const selected = run.selected.includes(id)
      ? run.selected.filter((x) => x !== id)
      : // Chọn một góp ý thì bỏ chọn các góp ý xung đột với nó.
        [...run.selected.filter((x) => !finding.conflictsWith.includes(x)), id]
    set({ run: { ...run, selected } })
  },

  apply: () => {
    const run = get().run
    if (!run || run.selected.length === 0) return
    const draft = reviewedDraft(run)
    if (!draft) {
      set({ run: { ...run, notice: 'Hãy mở lại đúng bản nháp đã thẩm định rồi áp dụng.' } })
      return
    }
    // Khớp trên văn bản hiện tại: người dùng có thể đã sửa trong lúc thẩm định.
    const chosen = run.findings.filter(
      (f) => run.selected.includes(f.id) && findEditRanges(draft.content, f.quote).length === 1
    )
    const result = applyDocEdits(draft.content, toEditPairs(chosen, new Set(run.selected)))
    const done = new Set(
      chosen
        .filter((f) => !result.failed.some((p) => p.find === f.quote && p.replace === f.replacement))
        .map((f) => f.id)
    )
    const missed = run.selected.length - done.size
    if (done.size > 0) useAppStore.getState().updateLiveDraftContent(result.content)
    const applied: ReviewRun = {
      ...run,
      // Góp ý còn lại mà đoạn gốc vừa bị đổi (vd bên kia của một xung đột) không áp được nữa.
      findings: run.findings
        .filter((f) => !done.has(f.id))
        .map((f) =>
          f.applicable && findEditRanges(result.content, f.quote).length !== 1 ? { ...f, applicable: false } : f
        ),
      selected: [],
      notice:
        `Đã áp dụng ${done.size} góp ý.` +
        (missed > 0
          ? ` ${missed} góp ý không áp được vì đoạn đó đã thay đổi hoặc không còn duy nhất.`
          : ''),
      undo:
        done.size > 0
          ? { before: draft.content, after: result.content, findings: run.findings }
          : run.undo
    }
    set({ run: applied })
    persist(applied)
  },

  undo: () => {
    const run = get().run
    if (!run?.undo) return
    const draft = reviewedDraft(run)
    // Không ghi đè phần người dùng sửa thêm sau khi áp dụng.
    if (!draft || draft.content !== run.undo.after) {
      set({ run: { ...run, notice: 'Văn bản đã thay đổi sau khi áp dụng nên không hoàn tác được.' } })
      return
    }
    useAppStore.getState().updateLiveDraftContent(run.undo.before)
    const restored: ReviewRun = {
      ...run,
      findings: run.undo.findings,
      selected: [],
      undo: undefined,
      notice: 'Đã hoàn tác.'
    }
    set({ run: restored })
    persist(restored)
  },

  exportMinutes: async () => {
    const run = get().run
    if (!run?.minutes) return
    if (!run.projectPath) {
      set({ run: { ...run, notice: 'Chưa chọn thư mục dự án để lưu biên bản.' } })
      return
    }
    const now = new Date()
    const markdown = minutesToMarkdown({
      title: run.title,
      date: `${now.getDate()} tháng ${now.getMonth() + 1} năm ${now.getFullYear()}`,
      minutes: run.minutes,
      // Biên bản nêu theo danh sách đầy đủ của đợt, kể cả góp ý đã áp dụng.
      findings: run.allFindings,
      failed: run.failed,
      incidents: run.incidents
    })
    try {
      const saved = await window.googleAI.saveDraftDocx(
        run.projectPath,
        `Biên bản thẩm định - ${run.title}`,
        markdown
      )
      const current = get().run
      if (current?.reviewId === run.reviewId) {
        set({ run: { ...current, exportedPath: saved.path, notice: `Đã lưu biên bản: ${saved.path}` } })
      }
    } catch (err) {
      const current = get().run
      if (current?.reviewId === run.reviewId) {
        set({
          run: {
            ...current,
            notice: `Không lưu được biên bản: ${err instanceof Error ? err.message : String(err)}`
          }
        })
      }
    }
  },

  close: () => {
    const run = get().run
    if (run?.status === 'running') void window.googleAI.abortReview(run.reviewId)
    set({ run: null })
  },

  restore: (conversationId, messageId, docIndex) => {
    const cur = get().run
    if (cur?.status === 'running') return
    if (cur && cur.conversationId === conversationId && cur.messageId === messageId && cur.docIndex === docIndex) return
    const app = useAppStore.getState()
    const conv = app.conversations.find((c) => c.id === conversationId)
    const saved = conv?.reviewResult ? sanitizeSavedReview(conv.reviewResult) : null
    if (!saved || saved.messageId !== messageId || saved.docIndex !== docIndex) return
    const pending = new Set(saved.pending)
    const when = new Date(saved.createdAt)
    const stamp = `${String(when.getHours()).padStart(2, '0')}:${String(when.getMinutes()).padStart(2, '0')} ngày ${when.getDate()}/${when.getMonth() + 1}/${when.getFullYear()}`
    set({
      run: {
        reviewId: saved.reviewId,
        conversationId,
        messageId,
        docIndex,
        depth: saved.depth,
        title: saved.title,
        projectPath: app.projects.find((p) => p.id === app.activeProjectId)?.path ?? '',
        incidents: saved.incidents,
        status: 'done',
        reviewers: agentsForDepth(saved.depth).map((id) => ({
          id,
          state: id === 'chair' ? (saved.minutes ? 'done' : 'error') : saved.failed.includes(id) ? 'error' : 'done'
        })),
        findings: saved.findings.filter((f) => pending.has(f.id)),
        allFindings: saved.findings,
        selected: [],
        dropped: saved.dropped,
        failed: saved.failed,
        skippedAttachments: saved.skippedAttachments,
        minutes: saved.minutes,
        chairError: saved.chairError,
        createdAt: saved.createdAt,
        restored: true,
        omitted: saved.omitted,
        notice:
          `Kết quả thẩm định đã lưu lúc ${stamp}; góp ý chỉ áp được nếu đoạn đó trong văn bản chưa đổi.` +
          (saved.omitted > 0 ? ` ${saved.omitted} góp ý không lưu được vì quá dài hoặc quá nhiều.` : '')
      }
    })
  },

  forget: () => {
    const run = get().run
    if (!run) return
    if (run.status === 'running') void window.googleAI.abortReview(run.reviewId)
    else saveToConversation(run.conversationId, undefined)
    set({ run: null })
  }
}))
