/** Trạng thái đợt thẩm định đang hiện trên tab Tài liệu (mỗi lúc một đợt). */
import { create } from 'zustand'
import { applyDocEdits, findEditRanges } from '@ehub/shared/docEdits'
import {
  agentsForDepth,
  minutesToMarkdown,
  normalizeIncidents,
  toEditPairs,
  type AgentId,
  type ReviewDepth,
  type ReviewerId,
  type ReviewerState,
  type ReviewEvent,
  type ReviewFinding,
  type ReviewMinutes
} from '@ehub/shared/review'
import { useAppStore } from './useAppStore'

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
    const reviewId = `review-${Date.now()}`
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
        attachments: [...new Set(attachments)],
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
    if (event.type === 'reviewer') {
      set({
        run: {
          ...run,
          reviewers: run.reviewers.map((r) =>
            r.id === event.reviewer ? { id: r.id, state: event.state, error: event.error } : r
          )
        }
      })
    } else if (event.type === 'done') {
      const { findings, dropped, failed, skippedAttachments, minutes, chairError } = event
      set({
        run: { ...run, status: 'done', findings, allFindings: findings, dropped, failed, skippedAttachments, minutes, chairError }
      })
    } else if (event.type === 'blocked' || event.type === 'error') {
      set({ run: { ...run, status: event.type, message: event.message } })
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
    set({
      run: {
        ...run,
        findings: run.findings.filter((f) => !done.has(f.id)),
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
    })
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
    set({
      run: {
        ...run,
        findings: run.undo.findings,
        selected: [],
        undo: undefined,
        notice: 'Đã hoàn tác.'
      }
    })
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
      date: `ngày ${now.getDate()} tháng ${now.getMonth() + 1} năm ${now.getFullYear()}`,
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
  }
}))
