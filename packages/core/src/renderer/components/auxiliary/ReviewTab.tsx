/** Tab Thẩm định: chọn chế độ, theo dõi quy trình đang chạy và xử lý góp ý. */
import { useEffect, useState } from 'react'
import { agentsForDepth, type ReviewDepth } from '@ehub/shared/review'
import { useAppStore, type LiveDraftState } from '../../stores/useAppStore'
import { useReviewStore, type ReviewRun } from '../../stores/useReviewStore'
import { countVietnameseWords } from '../../utils/liveDraft'
import { markdownToPlainText } from '../../utils/markdownBreaks'
import { ActionMenu, BarButton, OutlineButton, PaneEmpty, PaneNotice, PrimaryButton } from '../ui/controls'
import { DEPTH_LABELS, ReviewModePicker } from './ReviewModePicker'
import { openDraftTab, ReviewPanel } from './ReviewPanel'
import { clock, currentStep, processOf, ReviewProcess, useNow } from './ReviewProcess'

type Choice = Pick<ReviewRun, 'depth' | 'incidents'>

export function ReviewTab(): React.JSX.Element {
  const draft = useAppStore((s) => s.liveDraft)
  const activeId = useAppStore((s) => s.activeConversationId)
  const conversations = useAppStore((s) => s.conversations)
  const selectConversation = useAppStore((s) => s.selectConversation)
  const { run, start, close, restore, forget } = useReviewStore()

  const conversationId = activeId ?? draft?.conversationId ?? null
  const conversation = conversations.find((c) => c.id === conversationId)
  const saved = conversation?.reviewResult
  // Mỗi lúc chỉ có một đợt trong store; đợt của hội thoại khác không được hiện ở đây.
  const mine = run && run.conversationId === conversationId ? run : null
  const elsewhere = run && !mine && run.status === 'running' ? run : null
  const messageId = draft?.messageId
  const docIndex = draft?.docIndex
  const sameDraft = mine !== null && mine.messageId === messageId && mine.docIndex === docIndex

  /** Đang chọn chế độ cho đợt mới dù đã có kết quả. */
  const [choosing, setChoosing] = useState(false)
  const [stopped, setStopped] = useState(false)
  /** Chế độ của đợt vừa bấm, để dừng hoặc lỗi xong không phải chọn lại. */
  const [last, setLast] = useState<Choice | null>(null)
  useEffect(() => {
    setChoosing(false)
    setStopped(false)
    setLast(null)
  }, [conversationId])

  // Mở lại kết quả đã lưu: ưu tiên đúng bản nháp đang mở, không có thì bản nháp trước của hội thoại.
  const status = run?.status
  useEffect(() => {
    if (!conversationId || status === 'running') return
    if (messageId) restore(conversationId, messageId, docIndex)
    if (saved && useReviewStore.getState().run?.conversationId !== conversationId) {
      restore(conversationId, saved.messageId, saved.docIndex)
    }
  }, [conversationId, messageId, docIndex, saved, status, restore])

  const begin = (depth: ReviewDepth, incidents?: string[]): void => {
    setChoosing(false)
    setStopped(false)
    setLast({ depth, incidents: incidents ?? [] })
    void start(depth, incidents)
  }

  if (mine?.status === 'running') {
    return (
      <Running
        run={mine}
        onStop={() => {
          setStopped(true)
          close()
        }}
      />
    )
  }

  if (mine && !choosing) {
    const failed = mine.status !== 'done'
    return (
      <section aria-label="Kết quả thẩm định" className="flex min-h-0 flex-1 flex-col">
        <header className="flex min-h-12 shrink-0 items-center gap-2 border-b border-line bg-surface py-2 pl-4 pr-2">
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13px] font-medium text-ink" title={mine.title}>
              {mine.title}
            </p>
            <p className="tabular truncate text-[12px] text-muted">
              {DEPTH_LABELS[mine.depth]}, {when(mine.finishedAt ?? mine.createdAt)}
            </p>
          </div>
          {!failed && draft && <BarButton onClick={() => setChoosing(true)}>Thẩm định lại</BarButton>}
          {!failed && (
            <ActionMenu
              label="Việc khác với kết quả thẩm định"
              items={[
                {
                  label: 'Xóa kết quả',
                  hint: 'Xóa kết quả thẩm định đã lưu của hội thoại này',
                  danger: true,
                  onSelect: () => {
                    if (window.confirm('Xóa kết quả thẩm định đã lưu của hội thoại này? Không lấy lại được.')) forget()
                  }
                }
              ]}
            />
          )}
        </header>
        {stopped && mine.restored && <PaneNotice>Đã dừng đợt vừa chạy. Đây là kết quả đã lưu trước đó.</PaneNotice>}
        {!sameDraft && draft && (
          <PaneNotice>Kết quả này của bản nháp trước. Văn bản đang mở là bản khác, hãy thẩm định lại để rà bản đó.</PaneNotice>
        )}
        {mine.notice && (
          <PaneNotice>
            <span className="min-w-0 [overflow-wrap:anywhere]">{mine.notice}</span>
          </PaneNotice>
        )}
        {failed ? (
          <Failed run={mine} canRetry={Boolean(draft)} onRetry={() => begin(mine.depth, mine.incidents)} onBack={close} />
        ) : (
          <ReviewPanel key={mine.reviewId} run={mine} />
        )}
      </section>
    )
  }

  const notice = elsewhere ? (
    <PaneNotice>
      <span className="min-w-0 flex-1">
        Đang thẩm định “{elsewhere.title}” ở hội thoại khác. Chờ xong hoặc dừng đợt đó rồi mới bắt đầu được đợt mới.
      </span>
      <button
        type="button"
        className="press shrink-0 rounded-sm text-brand hover:underline"
        onClick={() => selectConversation(elsewhere.conversationId)}
      >
        Mở hội thoại đó
      </button>
    </PaneNotice>
  ) : stopped ? (
    <PaneNotice>Đã dừng thẩm định. Đợt này không có kết quả.</PaneNotice>
  ) : null

  if (!draft) {
    return (
      <section aria-label="Thẩm định" className="flex min-h-0 flex-1 flex-col">
        {notice}
        <PaneEmpty title="Chưa có văn bản để thẩm định">
          <p>
            Nhờ trợ lý soạn văn bản trong khung chat, hoặc mở lại một hội thoại đã có văn bản. Văn bản đang soạn ở tab
            Tài liệu là văn bản được thẩm định.
          </p>
        </PaneEmpty>
      </section>
    )
  }

  return (
    <Setup
      key={`${draft.conversationId}|${draft.messageId}|${draft.docIndex ?? ''}`}
      draft={draft}
      attachments={[
        ...new Set(
          (conversation?.messages ?? [])
            .flatMap((m) => m.attachments ?? [])
            .filter((a) => a.type !== 'folder')
            .map((a) => a.path)
        )
      ].map((p) => p.split(/[\\/]/).pop() ?? p)}
      initial={mine ?? last}
      notice={notice}
      blockedReason={
        elsewhere
          ? 'Đang có đợt thẩm định ở hội thoại khác.'
          : draft.streaming
            ? 'Văn bản đang được soạn, chờ soạn xong rồi thẩm định.'
            : !draft.content.trim()
              ? 'Văn bản chưa có nội dung.'
              : null
      }
      onStart={begin}
      onBack={mine ? () => setChoosing(false) : undefined}
    />
  )
}

function when(ms: number): string {
  const d = new Date(ms)
  const time = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
  return d.toDateString() === new Date().toDateString()
    ? `lúc ${time} hôm nay`
    : `lúc ${time} ngày ${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`
}

/** Chưa chạy: văn bản nào, chế độ nào, sẽ đi qua những bước nào. */
function Setup({
  draft,
  attachments,
  initial,
  notice,
  blockedReason,
  onStart,
  onBack
}: {
  draft: LiveDraftState
  attachments: readonly string[]
  initial: Choice | null
  notice: React.ReactNode
  blockedReason: string | null
  onStart: (depth: ReviewDepth, incidents?: string[]) => void
  onBack?: () => void
}): React.JSX.Element {
  const [depth, setDepth] = useState<ReviewDepth>(initial?.depth ?? 'quick')
  const [incidents, setIncidents] = useState<string[]>(initial?.incidents ?? [])
  const words = countVietnameseWords(markdownToPlainText(draft.content))
  const reason = blockedReason ?? (depth === 'incident' && incidents.length === 0 ? 'Chọn ít nhất một sự cố.' : null)

  return (
    <section aria-label="Chuẩn bị thẩm định" className="flex min-h-0 flex-1 flex-col">
      {notice}
      <div className="@container min-h-0 flex-1 overflow-y-auto bg-canvas">
        <div className="mx-auto max-w-[880px] px-4 pb-8 pt-5">
          <div className="flex items-start gap-3">
            <div className="min-w-0 flex-1">
              <p className="text-[12px] text-muted">Văn bản sẽ thẩm định</p>
              <h2 className="break-words text-[15px] font-semibold leading-snug text-ink">{draft.title}</h2>
              <p className="tabular mt-1 break-words text-[12px] text-muted">
                {words.toLocaleString('vi-VN')} từ
                {attachments.length > 0 ? `, kèm ${attachments.length} tệp để đối chiếu` : ', không có tệp đính kèm'}
              </p>
            </div>
            <BarButton onClick={openDraftTab} className="-mr-2">
              Xem văn bản
            </BarButton>
          </div>

          <div className="mt-6 grid gap-8 @2xl:grid-cols-2">
            <ReviewModePicker depth={depth} incidents={incidents} onDepth={setDepth} onIncidents={setIncidents} />
            <div>
              <h3 className="mb-3 text-[13px] font-semibold text-ink">Các bước sẽ đi qua</h3>
              <ReviewProcess depth={depth} attachments={attachments} />
            </div>
          </div>
        </div>
      </div>
      <footer className="shrink-0 border-t border-line bg-surface px-4 py-3">
        <p className="text-[12px] leading-relaxed text-muted">
          Văn bản và tệp đính kèm của hội thoại sẽ được gửi lên dịch vụ AI.{' '}
          <span className="font-medium text-ink">Không dùng cho tài liệu mật.</span>
        </p>
        <div className="mt-2.5 flex flex-wrap items-center justify-end gap-2">
          {reason && <span className="min-w-0 flex-1 text-[12px] text-muted">{reason}</span>}
          {onBack && <OutlineButton onClick={onBack}>Xem kết quả cũ</OutlineButton>}
          <PrimaryButton
            disabled={reason !== null}
            onClick={() => onStart(depth, depth === 'incident' ? incidents : undefined)}
          >
            Bắt đầu thẩm định
          </PrimaryButton>
        </div>
      </footer>
    </section>
  )
}

function Running({ run, onStop }: { run: ReviewRun; onStop: () => void }): React.JSX.Element {
  const now = useNow(true)
  const step = currentStep(processOf(run.depth, run))
  return (
    <section aria-label="Đang thẩm định" className="flex min-h-0 flex-1 flex-col">
      <header className="flex shrink-0 items-start gap-3 border-b border-line bg-surface px-4 py-3">
        <div className="min-w-0 flex-1">
          <p aria-live="polite" className="text-[15px] font-semibold leading-snug text-ink">
            {step.text}
          </p>
          <p className="tabular mt-0.5 text-[12px] text-muted">
            Bước {step.index} trên {step.total}
            {run.startedAt ? `, đã chạy ${clock(now - run.startedAt)}` : ''}
          </p>
        </div>
        <OutlineButton onClick={onStop}>Dừng</OutlineButton>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto bg-canvas">
        <div className="mx-auto max-w-[720px] px-4 pb-8 pt-4">
          <p className="mb-4 break-words text-[13px] text-ink">
            {run.title}
            <span className="block text-[12px] text-muted">
              Chế độ {DEPTH_LABELS[run.depth].toLowerCase()}, {agentsForDepth(run.depth).length} tác nhân
              {run.incidents.length > 0 ? `: ${run.incidents.join('; ')}` : ''}
            </span>
          </p>
          <ReviewProcess depth={run.depth} run={run} />
          <p className="mt-6 text-[12px] text-muted">
            Có thể chuyển sang tab hoặc hội thoại khác, đợt thẩm định vẫn chạy tiếp.
          </p>
        </div>
      </div>
    </section>
  )
}

/** Bị chặn vì dấu độ mật, hoặc cả đợt lỗi. */
function Failed({
  run,
  canRetry,
  onRetry,
  onBack
}: {
  run: ReviewRun
  canRetry: boolean
  onRetry: () => void
  onBack: () => void
}): React.JSX.Element {
  const blocked = run.status === 'blocked'
  return (
    <div className="min-h-0 flex-1 overflow-y-auto bg-canvas">
      <div className="mx-auto max-w-[720px] px-4 pb-8 pt-5">
        <div role="alert">
          <h2 className="text-[17px] font-semibold text-ink">
            {blocked ? 'Không thẩm định vì có dấu độ mật' : 'Thẩm định bị lỗi'}
          </h2>
          {blocked && <p className="mt-1 text-[13px] text-ink">Chưa có nội dung nào được gửi lên dịch vụ AI.</p>}
          {run.message && (
            <p className="mt-2 whitespace-pre-line break-words text-[13px] leading-relaxed text-danger">{run.message}</p>
          )}
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          {!blocked && canRetry && <PrimaryButton onClick={onRetry}>Thử lại</PrimaryButton>}
          <OutlineButton onClick={onBack}>Chọn lại chế độ</OutlineButton>
        </div>
        <h3 className="mb-3 mt-8 text-[13px] font-semibold text-ink">Quy trình dừng ở đâu</h3>
        <ReviewProcess depth={run.depth} run={run} />
      </div>
    </div>
  )
}
