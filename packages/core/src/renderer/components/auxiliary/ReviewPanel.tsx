/** Kết quả thẩm định: kết luận của Chủ tọa, xung đột và danh sách góp ý để chọn áp dụng. */
import { useMemo, useState } from 'react'
import { flushSync } from 'react-dom'
import { ChevronDown } from 'lucide-react'
import { findEditRanges } from '@ehub/shared/docEdits'
import {
  AGENT_LABELS,
  conflictPairs,
  REVIEWER_IDS,
  SEVERITIES,
  SEVERITY_LABELS,
  VERDICT_LABELS,
  type ReviewFinding,
  type ReviewerId,
  type Verdict
} from '@ehub/shared/review'
import { useAppStore } from '../../stores/useAppStore'
import { useReviewStore, type ReviewRun } from '../../stores/useReviewStore'
import { LIVE_DRAFT_TAB_ID } from '../../utils/liveDraft'
import { markdownToPlainText } from '../../utils/markdownBreaks'
import { OutlineButton, PrimaryButton } from '../ui/controls'
import { Select } from '../ui/Select'
import { clock, ReviewProcess } from './ReviewProcess'

const VERDICT_TONE: Record<Verdict, string> = {
  approved: 'text-ok',
  approved_with_changes: 'text-warn',
  rejected: 'text-danger'
}

const link = 'press rounded-sm text-left text-brand hover:underline'

function hostOf(url: string): string | null {
  try {
    const u = new URL(url)
    return u.protocol === 'https:' ? u.hostname : null
  } catch {
    return null
  }
}

/** Mở văn bản đang soạn ở tab Tài liệu. */
export function openDraftTab(): void {
  const app = useAppStore.getState()
  if (app.liveDraft) app.setActiveDocPath(LIVE_DRAFT_TAB_ID)
  app.setAuxTab('doc')
}

/** Đoạn trích chép từ bản Markdown: bỏ dấu định dạng khi hiện, không đổi dữ liệu dùng để áp dụng. */
const plain = (text: string): string => markdownToPlainText(text).trim() || text.trim()

function Quote({ text }: { text: string }): React.JSX.Element {
  return (
    <button
      type="button"
      title="Mở văn bản ở tab Tài liệu"
      onClick={openDraftTab}
      className="press block w-full whitespace-pre-line break-words rounded-sm text-left text-muted hover:text-ink hover:underline"
    >
      “{plain(text)}”
    </button>
  )
}

function processSummary(run: ReviewRun): string {
  const agents = run.reviewers.filter((r) => r.id !== 'chair')
  const failed = agents.filter((r) => r.state === 'error').length
  const took = run.startedAt && run.finishedAt ? `, mất ${clock(run.finishedAt - run.startedAt)}` : ''
  return `${agents.length - failed} trên ${agents.length} tác nhân rà xong${took}`
}

function Heading({ children, count }: { children: React.ReactNode; count?: number }): React.JSX.Element {
  return (
    <h3 className="text-[13px] font-semibold text-ink">
      {children}
      {count !== undefined && <span className="tabular ml-1.5 font-normal text-muted">{count}</span>}
    </h3>
  )
}

export function ReviewPanel({ run }: { run: ReviewRun }): React.JSX.Element {
  const { toggle, apply, undo, exportMinutes, start } = useReviewStore()
  const draft = useAppStore((s) => s.liveDraft)
  const [showProcess, setShowProcess] = useState(false)
  const [filter, setFilter] = useState<ReviewerId | 'all'>('all')

  const sameDraft =
    draft?.conversationId === run.conversationId && draft.messageId === run.messageId && draft.docIndex === run.docIndex
  const content = sameDraft ? draft.content : null
  /** Góp ý mà đoạn gốc không còn khớp đúng một chỗ trong văn bản hiện tại. */
  const moved = useMemo(
    () =>
      new Set(
        content === null
          ? []
          : run.findings.filter((f) => f.applicable && findEditRanges(content, f.quote).length !== 1).map((f) => f.id)
      ),
    [content, run.findings]
  )

  const byId = new Map(run.allFindings.map((f) => [f.id, f]))
  const pending = new Set(run.findings.map((f) => f.id))
  const agents = run.reviewers.filter((r) => r.id !== 'chair')
  const allFailed = agents.length > 0 && agents.every((r) => r.state === 'error')
  const reasons = [...new Set(run.reviewers.filter((r) => r.id !== 'chair' && r.error).map((r) => r.error as string))]
  const conflicts = conflictPairs(run.findings).filter((c) => c.crossAgent)
  const present = REVIEWER_IDS.filter((id) => run.findings.some((f) => f.reviewer === id))
  const active = filter !== 'all' && present.includes(filter) ? filter : 'all'
  const shown = active === 'all' ? run.findings : run.findings.filter((f) => f.reviewer === active)
  const hiddenPicks = run.selected.filter((id) => !shown.some((f) => f.id === id)).length
  const applied = run.allFindings.length - run.findings.length
  const canApply = sameDraft && run.findings.some((f) => f.applicable)

  const goTo = (id: string): void => {
    // Bỏ lọc trước để góp ý chắc chắn có trên trang rồi mới cuộn tới.
    flushSync(() => setFilter('all'))
    const el = document.getElementById(`review-finding-${id}`)
    el?.scrollIntoView({ block: 'center' })
    el?.focus({ preventScroll: true })
  }

  return (
    <>
      <div className="@container min-h-0 flex-1 overflow-y-auto bg-canvas">
        <div className="mx-auto max-w-[720px] px-4 pb-8">
          <section aria-label="Quy trình" className="border-b border-line py-2">
            <button
              type="button"
              aria-expanded={showProcess}
              onClick={() => setShowProcess((v) => !v)}
              className="press flex min-h-8 w-full items-center gap-2 rounded-md text-left text-[13px] text-muted hover:text-ink"
            >
              <span className="tabular min-w-0 flex-1">Quy trình: {processSummary(run)}</span>
              <ChevronDown className={`h-4 w-4 shrink-0 transition-transform duration-150 ${showProcess ? 'rotate-180' : ''}`} />
            </button>
            {showProcess && (
              <div className="pb-3 pt-3">
                <ReviewProcess depth={run.depth} run={run} />
              </div>
            )}
          </section>

          {run.incidents.length > 0 && (
            <section className="border-b border-line py-4">
              <Heading>Sự cố đã mô phỏng</Heading>
              <ol className="mt-1.5 list-decimal pl-5 text-[13px] leading-relaxed text-ink marker:text-muted">
                {run.incidents.map((x) => (
                  <li key={x}>{x}</li>
                ))}
              </ol>
            </section>
          )}

          {allFailed ? (
            <section role="alert" className="py-6">
              <h2 className="text-[17px] font-semibold text-ink">Không tác nhân nào thẩm định được</h2>
              {reasons.length > 0 && <p className="mt-1.5 break-words text-[13px] leading-relaxed text-danger">{reasons.join('; ')}</p>}
              {sameDraft && (
                <PrimaryButton className="mt-4" onClick={() => void start(run.depth, run.incidents)}>
                  Thử lại
                </PrimaryButton>
              )}
            </section>
          ) : (
            <>
              {run.failed.length > 0 && (
                <div role="alert" className="mt-4 rounded-md bg-danger-soft px-3 py-2.5 text-[13px] leading-relaxed text-ink">
                  <p>
                    <span className="font-medium text-danger">
                      Chưa thẩm định được: {run.failed.map((id) => AGENT_LABELS[id]).join('; ')}.
                    </span>{' '}
                    Kết quả dưới đây thiếu phần này.
                  </p>
                  {reasons.length > 0 && <p className="mt-0.5 break-words text-[12px] text-muted">Lý do: {reasons.join('; ')}</p>}
                </div>
              )}

              {run.minutes && (
                <section aria-label="Biên bản của Chủ tọa" className="border-b border-line py-5">
                  <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
                    <div>
                      <p className="text-[12px] text-muted">Kết luận của Chủ tọa</p>
                      <h2 className={`text-[17px] font-semibold ${VERDICT_TONE[run.minutes.verdict]}`}>
                        {VERDICT_LABELS[run.minutes.verdict]}
                      </h2>
                    </div>
                    <OutlineButton onClick={() => void exportMinutes()}>Xuất biên bản</OutlineButton>
                  </div>
                  <p className="mt-2 whitespace-pre-line text-[13px] leading-relaxed text-ink">{run.minutes.reason}</p>
                  {run.minutes.warning && (
                    <p className="mt-1.5 text-[13px] leading-relaxed text-warn">{run.minutes.warning}</p>
                  )}
                  {run.minutes.priorities.length > 0 && (
                    <>
                      <h3 className="mt-4 text-[13px] font-semibold text-ink">Thứ tự xử lý</h3>
                      <ol className="mt-1.5 list-decimal space-y-2 pl-5 text-[13px] leading-relaxed text-ink marker:text-muted">
                        {run.minutes.priorities.map((p) => {
                          const f = byId.get(p.findingId)
                          return (
                            <li key={p.findingId}>
                              {p.action}
                              {f && (
                                <span className="block text-[12px] text-muted">
                                  {SEVERITY_LABELS[f.severity]}, {AGENT_LABELS[f.reviewer].toLowerCase()}.{' '}
                                  {pending.has(f.id) ? (
                                    <button type="button" className={link} onClick={() => goTo(f.id)}>
                                      Xem góp ý
                                    </button>
                                  ) : (
                                    'Đã áp dụng'
                                  )}
                                </span>
                              )}
                            </li>
                          )
                        })}
                      </ol>
                    </>
                  )}
                </section>
              )}
              {run.chairError && !run.minutes && (
                <p role="alert" className="mt-4 break-words rounded-md bg-danger-soft px-3 py-2.5 text-[13px] leading-relaxed text-danger">
                  Chủ tọa chưa lập được biên bản: {run.chairError}
                </p>
              )}

              {conflicts.length > 0 && (
                <section aria-label="Xung đột giữa các tác nhân" className="border-b border-line py-5">
                  <Heading count={conflicts.length}>Xung đột giữa các tác nhân</Heading>
                  <p className="mt-0.5 text-[12px] text-muted">Cùng một đoạn nhưng đề xuất khác nhau, chỉ chọn được một bên.</p>
                  <ul>
                    {conflicts.map((c) => {
                      const pair = [byId.get(c.a), byId.get(c.b)].filter((f): f is ReviewFinding => Boolean(f))
                      return (
                        <li key={`${c.a}|${c.b}`} className="mt-3 text-[13px] leading-relaxed">
                          <Quote text={pair[0]?.quote ?? ''} />
                          <div className="mt-2 grid gap-2 @lg:grid-cols-2 @lg:gap-4">
                            {pair.map((f) => (
                              <label key={f.id} className={`flex gap-2.5 ${canApply ? 'cursor-pointer' : ''}`}>
                                <input
                                  type="checkbox"
                                  checked={run.selected.includes(f.id)}
                                  disabled={!canApply || (moved.has(f.id) && !run.selected.includes(f.id))}
                                  onChange={() => toggle(f.id)}
                                  className="choice mt-0.5"
                                />
                                <span className="min-w-0">
                                  <span className="block text-[12px] text-muted">{AGENT_LABELS[f.reviewer]}</span>
                                  <span className="block break-words text-ink">{f.replacement ? plain(f.replacement) : f.problem}</span>
                                </span>
                              </label>
                            ))}
                          </div>
                        </li>
                      )
                    })}
                  </ul>
                </section>
              )}

              <section aria-label="Danh sách góp ý" className="pt-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Heading>
                    {run.allFindings.length === 0
                      ? 'Không có góp ý nào'
                      : applied > 0
                        ? `Còn ${run.findings.length} góp ý, đã áp dụng ${applied}`
                        : `${run.findings.length} góp ý`}
                  </Heading>
                  {present.length > 1 && (
                    <Select<ReviewerId | 'all'>
                      aria-label="Lọc góp ý theo tác nhân"
                      value={active}
                      onChange={setFilter}
                      options={[
                        { value: 'all', label: 'Tất cả tác nhân' },
                        ...present.map((id) => ({
                          value: id,
                          label: `${AGENT_LABELS[id]} (${run.findings.filter((f) => f.reviewer === id).length})`
                        }))
                      ]}
                      className="w-48 max-w-full"
                    />
                  )}
                </div>
                {run.allFindings.length > 0 && (
                  <p className="mt-1 text-[12px] text-muted">
                    Góp ý do AI đề xuất, cần cán bộ kiểm tra lại trước khi áp dụng.
                    {canApply && run.findings.some((f) => !f.applicable) && ' Góp ý không có ô chọn thì sửa tay trong văn bản.'}
                  </p>
                )}
                {run.dropped > 0 && (
                  <p className="mt-1 text-[12px] text-muted">
                    Đã bỏ {run.dropped} góp ý vì đoạn trích không có trong văn bản.
                  </p>
                )}
                {SEVERITIES.map((severity) => {
                  const list = shown.filter((f) => f.severity === severity)
                  if (list.length === 0) return null
                  return (
                    <div key={severity} className="mt-5">
                      <h4 className={`text-[13px] font-semibold ${severity === 'must_fix' ? 'text-danger' : 'text-ink'}`}>
                        {SEVERITY_LABELS[severity]}
                        <span className="tabular ml-1.5 font-normal text-muted">{list.length}</span>
                      </h4>
                      <ul className="mt-1.5 border-b border-line">
                        {list.map((f) => (
                          <Finding
                            key={f.id}
                            f={f}
                            rivals={f.conflictsWith.map((id) => byId.get(id)).filter((x): x is ReviewFinding => pending.has(x?.id ?? ''))}
                            checked={run.selected.includes(f.id)}
                            selectable={canApply}
                            moved={moved.has(f.id)}
                            onToggle={() => toggle(f.id)}
                          />
                        ))}
                      </ul>
                    </div>
                  )
                })}
              </section>
            </>
          )}
        </div>
      </div>

      {(canApply || run.undo) && (
        <footer className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-line bg-surface px-4 py-3">
          <span aria-live="polite" className="tabular min-w-0 flex-1 text-[12px] text-muted">
            {run.selected.length > 0
              ? `Đã chọn ${run.selected.length}${hiddenPicks > 0 ? `, ${hiddenPicks} đang ẩn do lọc` : ''}`
              : canApply
                ? 'Chọn góp ý để áp dụng'
                : ''}
          </span>
          {run.undo && <OutlineButton onClick={undo}>Hoàn tác</OutlineButton>}
          {canApply && (
            <PrimaryButton onClick={apply} disabled={run.selected.length === 0}>
              Áp dụng
            </PrimaryButton>
          )}
        </footer>
      )}
    </>
  )
}

function Finding({
  f,
  rivals,
  checked,
  selectable,
  moved,
  onToggle
}: {
  f: ReviewFinding
  rivals: readonly ReviewFinding[]
  checked: boolean
  selectable: boolean
  moved: boolean
  onToggle: () => void
}): React.JSX.Element {
  const host = f.sourceUrl ? hostOf(f.sourceUrl) : null
  const manual = f.unverified
    ? 'Chưa kiểm chứng được nguồn, không áp dụng tự động.'
    : f.replacement !== undefined && (!f.applicable || moved)
      ? 'Đoạn này đã đổi hoặc không còn duy nhất trong văn bản, cần sửa tay.'
      : null
  const boxId = `review-pick-${f.id}`
  return (
    <li
      id={`review-finding-${f.id}`}
      tabIndex={-1}
      className={`flex gap-2.5 border-t border-line px-2 py-3 text-[13px] leading-relaxed ${checked ? 'bg-sunken' : ''}`}
    >
      <span className="flex h-5 w-4 shrink-0 items-center">
        {selectable && f.applicable && (
          <input
            id={boxId}
            type="checkbox"
            checked={checked}
            disabled={moved && !checked}
            onChange={onToggle}
            className="choice"
          />
        )}
      </span>
      <div className="min-w-0 flex-1">
        <label htmlFor={boxId} className={`block break-words text-ink ${selectable && f.applicable ? 'cursor-pointer' : ''}`}>
          {f.problem}
        </label>
        <p className="text-[12px] text-muted">{AGENT_LABELS[f.reviewer]}</p>
        <dl className="mt-1.5 grid grid-cols-[72px_minmax(0,1fr)] gap-x-2 gap-y-1">
          <dt className="text-[12px] leading-[1.7] text-muted">Đoạn</dt>
          <dd>
            <Quote text={f.quote} />
          </dd>
          {f.replacement !== undefined && (
            <>
              <dt className="text-[12px] leading-[1.7] text-muted">Sửa thành</dt>
              <dd className="whitespace-pre-line break-words text-ink">{plain(f.replacement)}</dd>
            </>
          )}
          {host && (
            <>
              <dt className="text-[12px] leading-[1.7] text-muted">Nguồn</dt>
              <dd>
                <button type="button" onClick={() => void window.googleAI.openExternalUrl(f.sourceUrl!)} className={link}>
                  {host}
                </button>
              </dd>
            </>
          )}
        </dl>
        {rivals.length > 0 && (
          <p className="mt-1.5 text-[12px] text-warn">
            Xung đột với góp ý của {[...new Set(rivals.map((r) => AGENT_LABELS[r.reviewer]))].join('; ')}, chỉ chọn được một.
          </p>
        )}
        {manual && <p className="mt-1.5 text-[12px] text-muted">{manual}</p>}
      </div>
    </li>
  )
}
