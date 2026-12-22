import { Check, FileDown, Loader2, X } from 'lucide-react'
import {
  AGENT_LABELS as REVIEWER_LABELS,
  conflictPairs,
  VERDICT_LABELS,
  type ReviewerState,
  type Severity,
  type Verdict
} from '@ehub/shared/review'
import { useReviewStore, type ReviewRun } from '../../stores/useReviewStore'

const VERDICT_CLASS: Record<Verdict, string> = {
  approved: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400',
  approved_with_changes: 'bg-amber-500/15 text-amber-700 dark:text-amber-400',
  rejected: 'bg-red-500/15 text-red-600 dark:text-red-400'
}

const STATE_LABELS: Record<ReviewerState, string> = {
  queued: 'chờ',
  running: 'đang rà',
  done: 'xong',
  error: 'lỗi'
}

const SEVERITY_LABELS: Record<Severity, { label: string; className: string }> = {
  must_fix: { label: 'Phải sửa', className: 'bg-red-500/15 text-red-600 dark:text-red-400' },
  should_fix: { label: 'Nên sửa', className: 'bg-amber-500/15 text-amber-700 dark:text-amber-400' },
  note: { label: 'Lưu ý', className: 'bg-sunken text-muted' }
}

const button =
  'press inline-flex h-7 items-center gap-1 rounded-md border border-line bg-canvas px-2 text-[11.5px] font-medium text-muted hover:text-ink disabled:opacity-45'

function hostOf(url: string): string | null {
  try {
    const u = new URL(url)
    return u.protocol === 'https:' ? u.hostname : null
  } catch {
    return null
  }
}

function summary(run: ReviewRun): string {
  if (run.status === 'running') return 'Đang thẩm định…'
  if (run.status === 'blocked') return 'Không thẩm định'
  if (run.status === 'error') return 'Thẩm định lỗi'
  const agents = run.reviewers.filter((r) => r.id !== 'chair')
  if (agents.length > 0 && agents.every((r) => r.state === 'error')) return 'Không tác nhân nào thẩm định được'
  return `${run.findings.length} góp ý`
}

export function ReviewPanel({ run }: { run: ReviewRun }): React.JSX.Element {
  const { toggle, apply, undo, close, exportMinutes, forget } = useReviewStore()
  const reasons = [...new Set(run.reviewers.filter((r) => r.state === 'error' && r.error).map((r) => r.error as string))]
  const conflicts = run.status === 'done' ? conflictPairs(run.findings).filter((c) => c.crossAgent) : []
  const byId = new Map(run.allFindings.map((f) => [f.id, f]))
  return (
    <section
      aria-label="Kết quả thẩm định"
      className="flex max-h-[60%] shrink-0 flex-col border-b border-line bg-surface text-[12px]"
    >
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 px-3 py-2">
        <span className="inline-flex items-center gap-1.5 font-medium">
          {run.status === 'running' && <Loader2 className="h-3 w-3 animate-spin" />}
          {summary(run)}
        </span>
        <div className="flex items-center gap-1.5">
          {run.minutes && (
            <button type="button" onClick={() => void exportMinutes()} className={button}>
              <FileDown className="h-3 w-3" />
              Xuất biên bản
            </button>
          )}
          {run.undo && (
            <button type="button" onClick={undo} className={button}>
              Hoàn tác
            </button>
          )}
          {run.status === 'done' && run.findings.some((f) => f.applicable) && (
            <button
              type="button"
              onClick={apply}
              disabled={run.selected.length === 0}
              className="press inline-flex h-7 items-center gap-1 rounded-md bg-brand px-2.5 text-[11.5px] font-medium text-white hover:opacity-90 disabled:opacity-45"
            >
              <Check className="h-3 w-3" />
              Áp dụng {run.selected.length > 0 ? run.selected.length : ''}
            </button>
          )}
          {run.status === 'done' && (
            <button
              type="button"
              onClick={forget}
              title="Xóa kết quả thẩm định đã lưu của hội thoại này"
              className={button}
            >
              Xóa kết quả
            </button>
          )}
          <button type="button" onClick={close} className={button}>
            <X className="h-3 w-3" />
            {run.status === 'running' ? 'Dừng' : 'Đóng'}
          </button>
        </div>
      </div>

      <div className="min-h-0 overflow-y-auto px-3 pb-2">
        <div className="flex flex-wrap gap-1.5">
          {run.reviewers.map((r) => (
            <span
              key={r.id}
              title={r.error}
              className={`rounded-full px-2 py-0.5 text-[11px] ${
                r.state === 'error' ? 'bg-red-500/15 text-red-600 dark:text-red-400' : 'bg-sunken text-muted'
              }`}
            >
              {REVIEWER_LABELS[r.id]}: {STATE_LABELS[r.state]}
            </span>
          ))}
        </div>

        {run.depth === 'incident' && run.incidents.length > 0 && (
          <div className="mt-2 text-muted">
            <span className="font-medium">Sự cố mô phỏng:</span>
            <ol className="ml-4 list-decimal">
              {run.incidents.map((x) => (
                <li key={x}>{x}</li>
              ))}
            </ol>
          </div>
        )}

        {run.message && <p className="mt-2 whitespace-pre-line text-red-600 dark:text-red-400">{run.message}</p>}
        {run.failed.length > 0 && (
          <p className="mt-2 text-red-600 dark:text-red-400">
            Chưa thẩm định được: {run.failed.map((id) => REVIEWER_LABELS[id]).join(', ')}.
            {reasons.length > 0 && ` Lý do: ${reasons.join('; ')}.`}
          </p>
        )}
        {run.skippedAttachments.length > 0 && (
          <p className="mt-1 text-faint">
            Không đọc được nên không đối chiếu: {run.skippedAttachments.map((p) => p.split(/[\\/]/).pop()).join(', ')}.
          </p>
        )}
        {run.dropped > 0 && (
          <p className="mt-1 text-faint">Đã bỏ {run.dropped} góp ý vì đoạn trích không có trong văn bản.</p>
        )}
        {run.notice && <p className="mt-1 text-muted">{run.notice}</p>}

        {run.status === 'done' && run.chairError && (
          <p className="mt-2 text-red-600 dark:text-red-400">
            Chủ tọa chưa lập được biên bản: {run.chairError}
          </p>
        )}
        {run.status === 'done' && run.minutes && (
          <section aria-label="Biên bản của Chủ tọa" className="mt-2 rounded-md border border-line bg-canvas p-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-medium">Biên bản thẩm định</span>
              <span className={`rounded px-1.5 py-px text-[10.5px] font-medium ${VERDICT_CLASS[run.minutes.verdict]}`}>
                {VERDICT_LABELS[run.minutes.verdict]}
              </span>
            </div>
            <p className="mt-1 whitespace-pre-line">{run.minutes.reason}</p>
            {run.minutes.warning && (
              <p className="mt-1 text-amber-700 dark:text-amber-400">{run.minutes.warning}</p>
            )}
            {run.minutes.priorities.length > 0 && (
              <ol className="mt-1.5 ml-4 list-decimal space-y-0.5">
                {run.minutes.priorities.map((p) => {
                  const f = byId.get(p.findingId)
                  return (
                    <li key={p.findingId}>
                      {p.action}
                      {f && (
                        <span className="text-faint">
                          {' '}
                          ({SEVERITY_LABELS[f.severity].label}, {REVIEWER_LABELS[f.reviewer]})
                        </span>
                      )}
                    </li>
                  )
                })}
              </ol>
            )}
          </section>
        )}
        {conflicts.length > 0 && (
          <section aria-label="Xung đột giữa các tác nhân" className="mt-2 rounded-md border border-amber-500/40 bg-amber-500/5 p-2">
            <span className="font-medium text-amber-700 dark:text-amber-400">
              Xung đột giữa các tác nhân ({conflicts.length}) — chỉ chọn được một bên
            </span>
            <ul className="mt-1 space-y-1.5">
              {conflicts.map((c) => {
                const a = byId.get(c.a)
                const b = byId.get(c.b)
                if (!a || !b) return null
                return (
                  <li key={`${c.a}|${c.b}`}>
                    <span className="block break-words text-faint">“{a.quote}”</span>
                    <span className="block">
                      <b>{REVIEWER_LABELS[a.reviewer]}:</b> {a.replacement ?? a.problem}
                    </span>
                    <span className="block">
                      <b>{REVIEWER_LABELS[b.reviewer]}:</b> {b.replacement ?? b.problem}
                    </span>
                  </li>
                )
              })}
            </ul>
          </section>
        )}

        {run.status === 'done' && (
          <>
            <p className="mt-1 text-faint">Góp ý do AI đề xuất, cần cán bộ kiểm tra lại trước khi áp dụng.</p>
            <ul className="mt-2 space-y-1.5">
              {run.findings.map((f) => {
                const host = f.sourceUrl ? hostOf(f.sourceUrl) : null
                return (
                  <li key={f.id} className="rounded-md border border-line bg-canvas p-2">
                    <label className="flex gap-2">
                      <input
                        type="checkbox"
                        checked={run.selected.includes(f.id)}
                        disabled={!f.applicable}
                        onChange={() => toggle(f.id)}
                        className="mt-0.5 shrink-0"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-center gap-1.5">
                          <span className={`rounded px-1.5 py-px text-[10.5px] font-medium ${SEVERITY_LABELS[f.severity].className}`}>
                            {SEVERITY_LABELS[f.severity].label}
                          </span>
                          <span className="text-[11px] text-faint">{REVIEWER_LABELS[f.reviewer]}</span>
                          {f.unverified && <span className="text-[11px] text-amber-700 dark:text-amber-400">chưa kiểm chứng</span>}
                          {f.conflictsWith.length > 0 && <span className="text-[11px] text-faint">trùng đoạn với góp ý khác</span>}
                        </span>
                        <span className="mt-1 block">{f.problem}</span>
                        <span className="mt-1 block break-words text-faint">“{f.quote}”</span>
                        {f.replacement !== undefined && (
                          <span className="mt-0.5 block break-words text-emerald-700 dark:text-emerald-400">
                            → {f.replacement}
                          </span>
                        )}
                      </span>
                    </label>
                    {host && (
                      <button
                        type="button"
                        onClick={() => void window.googleAI.openExternalUrl(f.sourceUrl!)}
                        className="press ml-5 mt-1 text-[11px] text-brand underline"
                      >
                        Nguồn: {host}
                      </button>
                    )}
                  </li>
                )
              })}
            </ul>
          </>
        )}
      </div>
    </section>
  )
}
