/** Trạng thái đợt thẩm định đang hiện trên tab Tài liệu (mỗi lúc một đợt). */
import { create } from 'zustand'
import { applyDocEdits, findEditRanges } from '@ehub/shared/docEdits'
import {
  REVIEWERS_BY_DEPTH,
  toEditPairs,
  type ReviewDepth,
  type ReviewerId,
  type ReviewerState,
  type ReviewEvent,
  type ReviewFinding
} from '@ehub/shared/review'
import { useAppStore } from './useAppStore'

export interface ReviewRun {
  reviewId: string
  conversationId: string
  messageId: string
  docIndex?: number
  status: 'running' | 'done' | 'blocked' | 'error'
  reviewers: { id: ReviewerId; state: ReviewerState; error?: string }[]
  findings: ReviewFinding[]
  selected: string[]
  dropped: number
  failed: ReviewerId[]
  skippedAttachments: string[]
  /** Lý do bị chặn hoặc lỗi. */
  message?: string
  /** Kết quả lần áp dụng gần nhất. */
  notice?: string
  /** Văn bản trước và sau lần áp dụng gần nhất, để hoàn tác. */
  undo?: { before: string; after: string; findings: ReviewFinding[] }
}

interface ReviewState {
  run: ReviewRun | null
  start: (depth: ReviewDepth) => Promise<void>
  handleEvent: (event: ReviewEvent) => void
  toggle: (id: string) => void
  apply: () => void
  undo: () => void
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

  start: async (depth) => {
    const app = useAppStore.getState()
    const draft = app.liveDraft
    const conversation = app.conversations.find((c) => c.id === draft?.conversationId)
    if (!draft || !conversation || draft.streaming || !draft.content.trim()) return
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
    set({
      run: {
        reviewId,
        conversationId: draft.conversationId,
        messageId: draft.messageId,
        docIndex: draft.docIndex,
        status: 'running',
        reviewers: REVIEWERS_BY_DEPTH[depth].map((id) => ({ id, state: 'queued' })),
        findings: [],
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
        projectPath: app.projects.find((p) => p.id === app.activeProjectId)?.path ?? '',
        title: draft.title,
        content: draft.content,
        attachments: [...new Set(attachments)],
        depth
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
      const { findings, dropped, failed, skippedAttachments } = event
      set({ run: { ...run, status: 'done', findings, dropped, failed, skippedAttachments } })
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

  close: () => {
    const run = get().run
    if (run?.status === 'running') void window.googleAI.abortReview(run.reviewId)
    set({ run: null })
  }
}))
