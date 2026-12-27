/** Hình quy trình thẩm định: dùng chung cho lúc chọn chế độ, lúc đang chạy và khi xem lại. */
import { useEffect, useState } from 'react'
import { Check, Loader2, Minus, X } from 'lucide-react'
import {
  AGENT_LABELS,
  agentsForDepth,
  conflictPairs,
  type AgentId,
  type ReviewDepth,
  type ReviewerId
} from '@ehub/shared/review'
import type { ReviewRun } from '../../stores/useReviewStore'

/** Rút gọn từ nhiệm vụ giao cho từng tác nhân trong `reviewerPrompts.ts`. */
const FOCUS: Record<ReviewerId, string> = {
  format: 'Quốc hiệu, số ký hiệu, ngày tháng, trích yếu, người ký, nơi nhận',
  legal: 'Số, ngày, cơ quan ban hành và hiệu lực của văn bản viện dẫn, có tra cứu web',
  content: 'Mâu thuẫn giữa các phần, phép cộng, thời hạn, đơn vị chủ trì',
  style: 'Chính tả, ngữ pháp, văn phong hành chính',
  budget: 'Phép tính, định mức và căn cứ của từng khoản chi',
  risk: 'Lịch trùng, nhân sự, địa điểm, an toàn, phương án dự phòng',
  incident: 'Kế hoạch đã có phương án, người phụ trách và nguồn lực cho từng sự cố chưa'
}

/** `plan`: chưa chạy. `stopped`: đợt kết thúc khi bước này chưa làm xong. */
type StepState = 'plan' | 'waiting' | 'active' | 'done' | 'failed' | 'stopped'

interface AgentStep {
  id: ReviewerId
  state: StepState
  error?: string
  startedAt?: number
  endedAt?: number
}

export interface ProcessView {
  intake: StepState
  agents: AgentStep[]
  /** Tình trạng chung của bước rà. */
  review: StepState
  merge: StepState
  chair?: { state: StepState; error?: string; startedAt?: number; endedAt?: number }
}

/** Suy ra từng bước từ trạng thái và sự kiện đã nhận; không có đợt chạy thì là hình kế hoạch. */
export function processOf(depth: ReviewDepth, run?: ReviewRun): ProcessView {
  const ids = agentsForDepth(depth)
  const reviewers = ids.filter((id): id is ReviewerId => id !== 'chair')
  if (!run) {
    return {
      intake: 'plan',
      agents: reviewers.map((id) => ({ id, state: 'plan' })),
      review: 'plan',
      merge: 'plan',
      ...(ids.includes('chair') ? { chair: { state: 'plan' as const } } : {})
    }
  }
  const live = run.status === 'running'
  const done = run.status === 'done'
  const prepared = done || run.preparedAt !== undefined
  const stateOf = (id: AgentId): StepState => {
    const s = run.reviewers.find((r) => r.id === id)?.state
    if (s === 'done') return 'done'
    if (s === 'error') return 'failed'
    if (!live) return 'stopped'
    return s === 'running' ? 'active' : 'waiting'
  }
  const agents = reviewers.map((id) => ({
    id,
    state: stateOf(id),
    error: run.reviewers.find((r) => r.id === id)?.error,
    ...run.times?.[id]
  }))
  const settled = agents.every((a) => a.state === 'done' || a.state === 'failed')
  const allFailed = agents.every((a) => a.state === 'failed')
  const chairState = ids.includes('chair') ? stateOf('chair') : undefined
  const chairStarted =
    run.times?.chair?.startedAt !== undefined || chairState === 'done' || chairState === 'failed'
  const pending: StepState = live ? 'waiting' : 'stopped'
  return {
    intake: prepared ? 'done' : live ? 'active' : 'failed',
    agents,
    review: !prepared ? pending : allFailed ? 'failed' : settled ? 'done' : live ? 'active' : 'stopped',
    // Không có sự kiện riêng cho bước gộp: suy ra từ lúc mọi tác nhân xong tới khi Chủ tọa bắt đầu.
    merge: allFailed ? 'stopped' : done || chairStarted ? 'done' : prepared && settled && live ? 'active' : pending,
    ...(chairState
      ? {
          chair: {
            state: chairState,
            error: run.chairError ?? run.reviewers.find((r) => r.id === 'chair')?.error,
            ...run.times?.chair
          }
        }
      : {})
  }
}

/** Một câu nêu việc đang diễn ra, và bước thứ mấy. */
export function currentStep(view: ProcessView): { text: string; index: number; total: number } {
  const total = view.chair ? 4 : 3
  if (view.intake === 'active') return { text: 'Đang đọc văn bản và quét dấu độ mật', index: 1, total }
  if (view.review === 'active') {
    const names = view.agents.filter((a) => a.state === 'active').map((a) => AGENT_LABELS[a.id])
    return { text: names.length ? `Đang rà: ${names.join('; ')}` : 'Các tác nhân đang chờ lượt', index: 2, total }
  }
  if (view.merge === 'active') return { text: 'Đang gộp và đối chiếu góp ý', index: 3, total }
  return { text: 'Chủ tọa đang lập biên bản', index: total, total }
}

/** Phút:giây. */
export function clock(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

export function useNow(active: boolean): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!active) return
    setNow(Date.now())
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [active])
  return now
}

const spent = (t: { startedAt?: number; endedAt?: number }, now: number): string =>
  t.startedAt === undefined ? '' : ` ${clock((t.endedAt ?? now) - t.startedAt)}`

// ---- Nét vẽ ----

const TRUNK = 12
const LANE = 10
const laneX = (i: number): number => TRUNK + i * LANE

const started = (s: StepState): boolean => s === 'active' || s === 'done' || s === 'failed'
/** Nét đi vào một tác nhân: đậm khi đang rà, xám khi đã qua, mờ khi chưa tới. */
const entryTone = (s: StepState): string =>
  s === 'active' ? 'text-ink' : started(s) ? 'text-control' : 'text-line-strong'
/** Nét đi ra: chỉ nối tới bước gộp khi tác nhân đã nộp góp ý. */
const exitTone = (s: StepState): string => (s === 'done' ? 'text-control' : 'text-line-strong')

function Bend({ agents, join = false }: { agents: readonly AgentStep[]; join?: boolean }): React.JSX.Element {
  const h = 20
  const width = laneX(agents.length - 1) + 2
  return (
    <svg aria-hidden="true" width={width} height={h} className="block" fill="none">
      {agents.map((a, i) => {
        const [from, to] = join ? [laneX(i), TRUNK] : [TRUNK, laneX(i)]
        return (
          <path
            key={a.id}
            d={`M${from} 0C${from} ${h / 2} ${to} ${h / 2} ${to} ${h}`}
            stroke="currentColor"
            strokeWidth={1.5}
            className={join ? exitTone(a.state) : entryTone(a.state)}
          />
        )
      })}
    </svg>
  )
}

function StageNode({ n, state }: { n: number; state: StepState }): React.JSX.Element {
  const tone =
    state === 'active'
      ? 'border-ink bg-ink text-surface'
      : state === 'done'
        ? 'border-control bg-surface text-ok'
        : state === 'failed'
          ? 'border-danger bg-surface text-danger'
          : 'border-line-strong bg-surface text-muted'
  return (
    <span
      aria-hidden="true"
      className={`tabular relative z-[1] flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-[12px] font-medium ${tone}`}
    >
      {state === 'done' ? <Check className="h-3.5 w-3.5" /> : state === 'failed' ? <X className="h-3.5 w-3.5" /> : n}
    </span>
  )
}

function Status({ state, children }: { state: StepState; children: React.ReactNode }): React.JSX.Element | null {
  if (state === 'plan' || !children) return null
  return (
    <span
      className={`tabular ml-auto flex shrink-0 items-center gap-1.5 whitespace-nowrap pl-3 text-[12px] ${
        state === 'active' ? 'text-ink' : state === 'failed' ? 'text-danger' : 'text-muted'
      }`}
    >
      {children}
    </span>
  )
}

/** Một bước trên trục chính. `line` là nét nối xuống bước sau. */
function Stage({
  n,
  title,
  state,
  status,
  line,
  children
}: {
  n: number
  title: string
  state: StepState
  status?: React.ReactNode
  line?: string
  children?: React.ReactNode
}): React.JSX.Element {
  return (
    <div className="relative flex gap-3">
      {line && (
        <span aria-hidden="true" className={`absolute bottom-0 top-6 w-[1.5px] bg-current ${line}`} style={{ left: TRUNK - 0.75 }} />
      )}
      <StageNode n={n} state={state} />
      <div className={`min-w-0 flex-1 ${line ? 'pb-5' : ''}`}>
        <div className="flex min-h-6 items-center">
          <span
            className={`min-w-0 text-[13px] ${state === 'active' ? 'font-semibold text-ink' : state === 'waiting' || state === 'stopped' ? 'text-muted' : 'text-ink'}`}
          >
            {title}
          </span>
          <Status state={state}>{status}</Status>
        </div>
        {children && <div className="mt-0.5 text-[12px] leading-relaxed text-muted">{children}</div>}
      </div>
    </div>
  )
}

function AgentNode({ state }: { state: StepState }): React.JSX.Element {
  if (state === 'active') return <Loader2 className="h-3.5 w-3.5 animate-spin text-ink motion-reduce:animate-none" />
  if (state === 'done') return <Check className="h-3.5 w-3.5 text-ok" />
  if (state === 'failed') return <X className="h-3.5 w-3.5 text-danger" />
  if (state === 'stopped') return <Minus className="h-3 w-3 text-muted" />
  return <span className="h-2 w-2 rounded-full border-[1.5px] border-control" />
}

function agentStatus(a: AgentStep, now: number, count?: number): string {
  if (a.state === 'active') return `đang rà${spent(a, now)}`
  if (a.state === 'failed') return `lỗi${a.endedAt ? spent(a, now) : ''}`
  if (a.state === 'waiting') return 'chờ lượt'
  if (a.state === 'stopped') return a.startedAt ? 'dừng giữa chừng' : 'chưa rà'
  const time = a.endedAt ? spent(a, now) : ''
  return count === undefined ? `xong${time}` : `${count} góp ý${time ? `,${time}` : ''}`
}

export function ReviewProcess({
  depth,
  run,
  attachments
}: {
  depth: ReviewDepth
  run?: ReviewRun
  /** Tên tệp sẽ gửi kèm, dùng khi chưa chạy. */
  attachments?: readonly string[]
}): React.JSX.Element {
  const view = processOf(depth, run)
  const now = useNow(run?.status === 'running')
  const { agents, chair } = view
  const files = run ? (run.attachmentNames ?? []) : (attachments ?? [])
  const skipped = (run?.skippedAttachments ?? []).map((p) => p.split(/[\\/]/).pop() ?? p)
  const finished = agents.filter((a) => a.state === 'done').length
  const failed = agents.filter((a) => a.state === 'failed').length
  const hasResult = run?.status === 'done'
  const pad = Math.max(36, laneX(agents.length - 1) + 16)
  const passed = (s: StepState): string => (s === 'done' ? 'text-control' : 'text-line-strong')

  const intakeStatus =
    view.intake === 'active'
      ? `đang đọc${run?.startedAt ? ` ${clock(now - run.startedAt)}` : ''}`
      : view.intake === 'failed'
        ? run?.status === 'blocked'
          ? 'bị chặn'
          : 'lỗi'
        : run?.startedAt && run.preparedAt
          ? `xong ${clock(run.preparedAt - run.startedAt)}`
          : 'xong'
  const reviewStatus =
    view.review === 'waiting' ? 'chờ' : view.review === 'stopped' && finished + failed === 0 ? 'chưa làm' : `${finished} trên ${agents.length} xong${failed ? `, ${failed} lỗi` : ''}`
  const simple = (s: StepState, active: string): string =>
    s === 'active' ? active : s === 'waiting' ? 'chờ' : s === 'stopped' ? 'chưa làm' : s === 'failed' ? 'lỗi' : 'xong'

  return (
    <ol aria-label="Các bước thẩm định">
      <li aria-current={view.intake === 'active' ? 'step' : undefined}>
        <Stage
          n={1}
          title="Nhận văn bản và tệp đính kèm"
          state={view.intake}
          status={intakeStatus}
          line={passed(view.intake)}
        >
          Quét dấu độ mật trước khi gửi.
          {files.length > 0 && <span className="block break-words">Đối chiếu với {files.join(', ')}</span>}
          {skipped.length > 0 && (
            <span className="block break-words text-warn">Không đọc được nên không đối chiếu: {skipped.join(', ')}</span>
          )}
        </Stage>
      </li>

      <li aria-current={view.review === 'active' ? 'step' : undefined}>
        <Stage
          n={2}
          title={agents.length > 1 ? 'Các tác nhân rà song song' : 'Tác nhân mô phỏng sự cố'}
          state={view.review}
          status={agents.length > 1 ? reviewStatus : null}
        />
        <Bend agents={agents} />
        <ul>
          {agents.map((a, row) => (
            <li key={a.id} className="relative pb-3" style={{ paddingLeft: pad }}>
              {agents.map((lane, i) => (
                <span key={lane.id} aria-hidden="true" className="absolute inset-y-0 w-[1.5px]" style={{ left: laneX(i) - 0.75 }}>
                  <span
                    className={`absolute inset-x-0 top-0 bg-current ${row > i ? exitTone(lane.state) : entryTone(lane.state)} ${row === i ? 'h-2.5' : 'bottom-0'}`}
                  />
                  {row === i && <span className={`absolute inset-x-0 bottom-0 top-2.5 bg-current ${exitTone(lane.state)}`} />}
                </span>
              ))}
              <span
                aria-hidden="true"
                className="absolute top-[3px] flex h-3.5 w-3.5 items-center justify-center bg-canvas"
                style={{ left: laneX(row) - 7 }}
              >
                <AgentNode state={a.state} />
              </span>
              <div className="flex min-h-5 items-center">
                <span
                  className={`min-w-0 text-[13px] ${a.state === 'active' ? 'font-medium text-ink' : a.state === 'waiting' || a.state === 'stopped' ? 'text-muted' : 'text-ink'}`}
                >
                  {AGENT_LABELS[a.id]}
                </span>
                <Status state={a.state}>
                  {agentStatus(a, now, hasResult ? run.allFindings.filter((f) => f.reviewer === a.id).length : undefined)}
                </Status>
              </div>
              <p className="text-[12px] leading-snug text-muted">{FOCUS[a.id]}</p>
              {a.error && <p className="mt-0.5 break-words text-[12px] leading-snug text-danger">{a.error}</p>}
            </li>
          ))}
        </ul>
        <Bend agents={agents} join />
      </li>

      <li aria-current={view.merge === 'active' ? 'step' : undefined}>
        <Stage
          n={3}
          title="Gộp và đối chiếu góp ý"
          state={view.merge}
          status={simple(view.merge, 'đang gộp')}
          line={chair ? passed(view.merge) : undefined}
        >
          {hasResult && view.merge === 'done'
            ? mergeSummary(run)
            : 'Bỏ đoạn trích không có trong văn bản, gộp góp ý trùng, đánh dấu xung đột.'}
        </Stage>
      </li>

      {chair && (
        <li aria-current={chair.state === 'active' ? 'step' : undefined}>
          <Stage
            n={4}
            title="Chủ tọa lập biên bản"
            state={chair.state}
            status={`${chair.state === 'stopped' && chair.startedAt ? 'dừng giữa chừng' : simple(chair.state, 'đang lập')}${chair.state === 'active' || chair.endedAt ? spent(chair, now) : ''}`}
          >
            Đọc góp ý đã gộp, kết luận và xếp thứ tự xử lý.
            {chair.error && <span className="block break-words text-danger">{chair.error}</span>}
          </Stage>
        </li>
      )}
    </ol>
  )
}

function mergeSummary(run: ReviewRun): string {
  const conflicts = conflictPairs(run.allFindings).length
  return (
    `${run.allFindings.length} góp ý` +
    (run.dropped > 0 ? `, bỏ ${run.dropped} vì đoạn trích không có trong văn bản` : '') +
    (conflicts > 0 ? `, ${conflicts} cặp xung đột` : '') +
    '.'
  )
}
