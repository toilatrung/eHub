/**
 * Tổ thẩm định văn bản: kiểu dữ liệu, khuôn JSON cho từng tác nhân và phần gộp góp ý.
 * Xem docs/thiet-ke-to-tham-dinh.md.
 */
import { findEditRanges, type DocEditPair, type TextRange } from './docEdits'

export const REVIEWER_IDS = ['format', 'legal', 'content', 'style', 'budget', 'risk', 'incident'] as const
export type ReviewerId = (typeof REVIEWER_IDS)[number]

/** Chủ tọa không đưa góp ý: chỉ đọc kết quả đã gộp và lập biên bản. */
export const CHAIR_ID = 'chair' as const
/** Mọi tác nhân hiện trên bảng tiến độ. */
export type AgentId = ReviewerId | typeof CHAIR_ID

/** Xếp từ nặng đến nhẹ. */
export const SEVERITIES = ['must_fix', 'should_fix', 'note'] as const
export type Severity = (typeof SEVERITIES)[number]

/**
 * Chế độ thẩm định. `event`: kế hoạch, dự toán sự kiện. `incident`: mô phỏng sự cố lên kế hoạch
 * (cần 1 đến 3 sự cố trong `ReviewRequest.incidents`).
 */
export type ReviewDepth = 'quick' | 'full' | 'event' | 'incident'

export const REVIEW_DEPTHS = ['quick', 'full', 'event', 'incident'] as const

export const REVIEWERS_BY_DEPTH: Record<ReviewDepth, readonly ReviewerId[]> = {
  quick: ['format', 'style'],
  full: ['format', 'legal', 'content', 'style', 'budget', 'risk'],
  event: ['format', 'budget', 'risk', 'content'],
  incident: ['incident']
}

/** Chế độ có Chủ tọa chạy sau cùng. */
export const CHAIR_DEPTHS: readonly ReviewDepth[] = ['full', 'event']

export function isReviewDepth(value: unknown): value is ReviewDepth {
  return REVIEW_DEPTHS.some((d) => d === value)
}

/** Danh sách tác nhân của một chế độ theo thứ tự chạy, Chủ tọa (nếu có) đứng cuối. */
export function agentsForDepth(depth: ReviewDepth): AgentId[] {
  return [...REVIEWERS_BY_DEPTH[depth], ...(CHAIR_DEPTHS.includes(depth) ? [CHAIR_ID] : [])]
}

export const MAX_INCIDENTS = 3
const MAX_INCIDENT_CHARS = 200

/** Sự cố gợi ý để chọn nhanh. */
export const INCIDENT_PRESETS: readonly string[] = [
  'Mưa lớn đúng ngày tổ chức',
  'Diễn giả chính vắng mặt',
  'Chi phí vượt dự toán 20%',
  'Mất điện hoặc hỏng thiết bị âm thanh',
  'Số người tham dự tăng gấp đôi so với đăng ký'
]

/** Làm sạch danh sách sự cố người dùng nhập: bỏ rỗng, bỏ trùng, cắt độ dài, tối đa `MAX_INCIDENTS`. */
export function normalizeIncidents(input: readonly unknown[] | undefined): string[] {
  const out: string[] = []
  for (const item of input ?? []) {
    if (typeof item !== 'string') continue
    // Không cho ký tự điều khiển hay dấu <> làm giả dấu đóng khối trong lời nhắc.
    const clean = item
      // eslint-disable-next-line no-control-regex
      .replace(/[\u0000-\u001f\u007f<>]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, MAX_INCIDENT_CHARS)
    if (clean && !out.some((x) => x.toLowerCase() === clean.toLowerCase())) out.push(clean)
    if (out.length >= MAX_INCIDENTS) break
  }
  return out
}

/** Góp ý như mô hình trả về. */
export interface RawFinding {
  severity: Severity
  /** Chép nguyên văn từ dự thảo. */
  quote: string
  problem: string
  /** Không có nghĩa là chỉ góp ý, không sửa được tự động. */
  replacement?: string
  sourceUrl?: string
}

export interface ReviewFinding extends RawFinding {
  id: string
  reviewer: ReviewerId
  /** Đủ điều kiện để áp tự động: có đề xuất và đoạn gốc chỉ xuất hiện một lần. */
  applicable: boolean
  /** Góp ý pháp lý không kèm nguồn dùng được. */
  unverified?: boolean
  /** Mã các góp ý đè lên cùng đoạn nhưng đề xuất khác; chỉ được chọn một. */
  conflictsWith: string[]
}

/** Một cặp góp ý đè lên cùng đoạn nhưng đề xuất khác nhau. */
export interface ConflictPair {
  a: string
  b: string
  /** Hai tác nhân khác nhau: mâu thuẫn giữa các vai, cần người quyết định. */
  crossAgent: boolean
}

/** Các cặp xung đột (mỗi cặp một lần), theo thứ tự xuất hiện trong danh sách. */
export function conflictPairs(findings: readonly ReviewFinding[]): ConflictPair[] {
  const index = new Map(findings.map((f, i) => [f.id, i]))
  const pairs: ConflictPair[] = []
  findings.forEach((f, i) => {
    for (const other of f.conflictsWith) {
      const j = index.get(other)
      if (j === undefined || j < i) continue
      pairs.push({ a: f.id, b: other, crossAgent: f.reviewer !== findings[j].reviewer })
    }
  })
  return pairs
}

export interface MergeResult {
  findings: ReviewFinding[]
  /** Số góp ý bị bỏ vì đoạn trích không có trong dự thảo. */
  dropped: number
}

/** Khuôn truyền cho `agy --json-schema`. */
export const REVIEW_SCHEMA = {
  type: 'object',
  properties: {
    findings: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          severity: { type: 'string', enum: [...SEVERITIES] },
          quote: { type: 'string' },
          problem: { type: 'string' },
          replacement: { type: 'string' },
          sourceUrl: { type: 'string' }
        },
        required: ['severity', 'quote', 'problem']
      }
    }
  },
  required: ['findings']
} as const

export const VERDICTS = ['approved', 'approved_with_changes', 'rejected'] as const
export type Verdict = (typeof VERDICTS)[number]

export const VERDICT_LABELS: Record<Verdict, string> = {
  approved: 'Thông qua',
  approved_with_changes: 'Thông qua có chỉnh sửa',
  rejected: 'Không thông qua'
}

export interface MinutesPriority {
  /** Mã góp ý đã gộp; luôn có trong danh sách góp ý của đợt. */
  findingId: string
  action: string
}

/** Biên bản thẩm định của Chủ tọa. */
export interface ReviewMinutes {
  verdict: Verdict
  reason: string
  /** Thứ tự xử lý, việc cần làm trước đứng trước. */
  priorities: MinutesPriority[]
  /** Tổng mục ưu tiên bị bỏ = `invalidPriorities` + `overflowPriorities`. */
  droppedPriorities: number
  /** Bỏ vì mã góp ý không có thật, mã trùng hoặc `action` rỗng (dấu hiệu Chủ tọa bịa hoặc làm sai). */
  invalidPriorities?: number
  /** Bỏ vì Chủ tọa trả quá `MAX_PRIORITIES` mục hợp lệ; không phải lỗi bịa mã. */
  overflowPriorities?: number
  /** Cảnh báo do mã tự kiểm tra, không phải lời của mô hình. */
  warning?: string
}

/** Khuôn truyền cho `agy --json-schema` khi chạy Chủ tọa. Không có trường nào để tạo góp ý mới. */
export const MINUTES_SCHEMA = {
  type: 'object',
  properties: {
    verdict: { type: 'string', enum: [...VERDICTS] },
    reason: { type: 'string' },
    priorities: {
      type: 'array',
      items: {
        type: 'object',
        properties: { findingId: { type: 'string' }, action: { type: 'string' } },
        required: ['findingId', 'action']
      }
    }
  },
  required: ['verdict', 'reason', 'priorities']
} as const

export const MAX_PRIORITIES = 12

/**
 * Đọc `structured_output` của Chủ tọa. Trả null khi sai khuôn. Chỉ lấy `verdict`, `reason`,
 * `priorities`; mọi trường khác (góp ý mới, đoạn sửa) bị bỏ, danh sách góp ý không bị đụng tới.
 * Mục ưu tiên trỏ tới mã không có trong `findings` bị bỏ và đếm lại.
 */
export function parseMinutes(
  output: unknown,
  findings: readonly ReviewFinding[],
  failed: readonly ReviewerId[] = []
): ReviewMinutes | null {
  const raw = (output ?? {}) as Record<string, unknown>
  const verdict = VERDICTS.find((v) => v === raw.verdict)
  const reason = text(raw.reason).trim()
  if (!verdict || !reason || !Array.isArray(raw.priorities)) return null
  const known = new Set(findings.map((f) => f.id))
  const seen = new Set<string>()
  const priorities: MinutesPriority[] = []
  let invalidPriorities = 0
  let overflowPriorities = 0
  for (const item of raw.priorities) {
    const p = (item ?? {}) as Record<string, unknown>
    const findingId = text(p.findingId).trim()
    const action = text(p.action).trim()
    if (!known.has(findingId) || !action || seen.has(findingId)) {
      invalidPriorities++
      continue
    }
    if (priorities.length >= MAX_PRIORITIES) {
      overflowPriorities++
      continue
    }
    seen.add(findingId)
    priorities.push({ findingId, action })
  }
  const warnings: string[] = []
  if (verdict === 'approved' && findings.some((f) => f.severity === 'must_fix')) {
    warnings.push('Kết luận “Thông qua” nhưng vẫn còn góp ý mức “Phải sửa”.')
  }
  if (verdict === 'approved' && failed.length > 0) {
    warnings.push('Kết luận “Thông qua” nhưng có tác nhân lỗi nên chưa thẩm định đủ.')
  }
  return {
    verdict,
    reason,
    priorities,
    droppedPriorities: invalidPriorities + overflowPriorities,
    invalidPriorities,
    overflowPriorities,
    ...(warnings.length ? { warning: warnings.join(' ') } : {})
  }
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

/**
 * Đọc `structured_output` của một tác nhân. Trả null khi sai khuôn (tác nhân coi như lỗi,
 * khác với danh sách rỗng nghĩa là không có góp ý). Mục thiếu trường bắt buộc bị bỏ.
 */
export function parseFindings(output: unknown): RawFinding[] | null {
  const list = (output as { findings?: unknown } | null | undefined)?.findings
  if (!Array.isArray(list)) return null
  const findings: RawFinding[] = []
  for (const item of list) {
    const raw = (item ?? {}) as Record<string, unknown>
    const severity = SEVERITIES.find((s) => s === raw.severity)
    const quote = text(raw.quote)
    const problem = text(raw.problem).trim()
    if (!severity || !quote.trim() || !problem) continue
    // Chuỗi rỗng là "không đề xuất", không phải lệnh xoá đoạn.
    const replacement = text(raw.replacement)
    const sourceUrl = text(raw.sourceUrl).trim()
    findings.push({
      severity,
      quote,
      problem,
      ...(replacement.trim() && replacement !== quote ? { replacement } : {}),
      ...(sourceUrl ? { sourceUrl } : {})
    })
  }
  return findings
}

/** Link chuyển hướng của dịch vụ tìm kiếm: không cho biết trang nguồn là gì. */
const REDIRECT_HOSTS = new Set(['vertexaisearch.cloud.google.com'])

/** Link chuyển hướng của công cụ tìm kiếm (grounding): cần giải ra trang gốc trước khi dùng làm nguồn. */
export function isSearchRedirectUrl(url: string): boolean {
  try {
    const u = new URL(url)
    return REDIRECT_HOSTS.has(u.hostname) && u.pathname.startsWith('/grounding-api-redirect/')
  } catch {
    return false
  }
}

function isUsableSource(url: string | undefined): boolean {
  if (!url) return false
  try {
    const u = new URL(url)
    return u.protocol === 'https:' && !REDIRECT_HOSTS.has(u.hostname)
  } catch {
    return false
  }
}

interface Located {
  finding: ReviewFinding
  ranges: TextRange[]
}

const rank = (s: Severity): number => SEVERITIES.indexOf(s)

function sameSuggestion(a: Located, b: Located): boolean {
  if (a.ranges[0].start !== b.ranges[0].start || a.ranges[0].end !== b.ranges[0].end) return false
  if (a.finding.replacement !== undefined || b.finding.replacement !== undefined) {
    return a.finding.replacement === b.finding.replacement
  }
  return a.finding.problem === b.finding.problem
}

function overlaps(a: Located, b: Located): boolean {
  return a.ranges.some((x) => b.ranges.some((y) => x.start < y.end && y.start < x.end))
}

/** Gộp góp ý của các tác nhân: bỏ đoạn trích bịa, gộp trùng, đánh dấu xung đột, xếp thứ tự. */
export function mergeFindings(
  content: string,
  results: readonly { reviewer: ReviewerId; findings: readonly RawFinding[] }[]
): MergeResult {
  const merged: Located[] = []
  let dropped = 0

  for (const { reviewer, findings } of results) {
    findings.forEach((raw, index) => {
      const ranges = findEditRanges(content, raw.quote)
      if (ranges.length === 0) {
        dropped++
        return
      }
      const unverified = reviewer === 'legal' && !isUsableSource(raw.sourceUrl)
      const next: Located = {
        ranges,
        finding: {
          ...raw,
          severity: unverified ? 'note' : raw.severity,
          id: `${reviewer}-${index + 1}`,
          reviewer,
          // Chưa kiểm chứng thì không cho áp tự động.
          applicable: raw.replacement !== undefined && ranges.length === 1 && !unverified,
          ...(unverified ? { unverified } : {}),
          conflictsWith: []
        }
      }
      const i = merged.findIndex((m) => sameSuggestion(m, next))
      if (i < 0) {
        merged.push(next)
        return
      }
      // Trùng: giữ bản đã kiểm chứng, sau đó mới đến bản nặng hơn.
      const old = merged[i].finding
      const better =
        Boolean(old.unverified) !== Boolean(next.finding.unverified)
          ? Boolean(old.unverified)
          : rank(next.finding.severity) < rank(old.severity)
      if (better) merged[i] = next
    })
  }

  for (let i = 0; i < merged.length; i++) {
    for (let j = i + 1; j < merged.length; j++) {
      const a = merged[i]
      const b = merged[j]
      if (a.finding.applicable && b.finding.applicable && overlaps(a, b)) {
        a.finding.conflictsWith.push(b.finding.id)
        b.finding.conflictsWith.push(a.finding.id)
      }
    }
  }

  merged.sort(
    (a, b) => rank(a.finding.severity) - rank(b.finding.severity) || a.ranges[0].start - b.ranges[0].start
  )
  return { findings: merged.map((m) => m.finding), dropped }
}

/**
 * Chuyển các góp ý người dùng chọn thành cặp sửa cho `applyDocEdits`. Bỏ góp ý không áp được,
 * và trong một nhóm xung đột chỉ lấy cái đứng trước trong danh sách.
 */
export function toEditPairs(
  findings: readonly ReviewFinding[],
  selectedIds: ReadonlySet<string>
): DocEditPair[] {
  const taken = new Set<string>()
  const pairs: DocEditPair[] = []
  for (const f of findings) {
    if (!selectedIds.has(f.id) || !f.applicable || f.replacement === undefined) continue
    if (f.conflictsWith.some((id) => taken.has(id))) continue
    taken.add(f.id)
    pairs.push({ find: f.quote, replace: f.replacement })
  }
  return pairs
}

export interface ReviewRequest {
  reviewId: string
  conversationId: string
  projectPath: string
  title: string
  content: string
  /** Đường dẫn tệp kèm để đối chiếu. */
  attachments: string[]
  depth: ReviewDepth
  /** Chỉ dùng ở chế độ `incident`: 1 đến 3 sự cố để mô phỏng. */
  incidents?: string[]
  modelId?: string
}

export type ReviewerState = 'queued' | 'running' | 'done' | 'error'

export type ReviewEvent =
  | { type: 'reviewer'; reviewId: string; reviewer: AgentId; state: ReviewerState; error?: string }
  | {
      type: 'done'
      reviewId: string
      findings: ReviewFinding[]
      dropped: number
      /** Tác nhân lỗi: phần việc của chúng CHƯA được thẩm định. */
      failed: ReviewerId[]
      /** Tệp kèm không đọc được nên không gửi đi. */
      skippedAttachments: string[]
      /** Biên bản của Chủ tọa (chế độ có Chủ tọa và Chủ tọa chạy thành công). */
      minutes?: ReviewMinutes
      /** Chủ tọa chạy lỗi: danh sách góp ý vẫn đủ, chỉ thiếu biên bản. */
      chairError?: string
    }
  | { type: 'blocked'; reviewId: string; message: string }
  | { type: 'error'; reviewId: string; message: string }
  | { type: 'aborted'; reviewId: string }

export const AGENT_LABELS: Record<AgentId, string> = {
  format: 'Thể thức',
  legal: 'Căn cứ pháp lý',
  content: 'Nội dung, số liệu',
  style: 'Văn phong',
  budget: 'Ngân sách, dự toán',
  risk: 'Rủi ro, vận hành',
  incident: 'Mô phỏng sự cố',
  chair: 'Chủ tọa'
}

export const SEVERITY_LABELS: Record<Severity, string> = {
  must_fix: 'Phải sửa',
  should_fix: 'Nên sửa',
  note: 'Lưu ý'
}

/**
 * Biên bản thẩm định dạng Markdown để lưu thành tài liệu. Chỉ dùng dữ liệu đã có trong đợt:
 * không thêm số liệu hay nhận xét nào ngoài kết luận của Chủ tọa và danh sách góp ý.
 */
export function minutesToMarkdown(input: {
  title: string
  date: string
  minutes: ReviewMinutes
  findings: readonly ReviewFinding[]
  failed?: readonly ReviewerId[]
  incidents?: readonly string[]
}): string {
  const { minutes, findings } = input
  const byId = new Map(findings.map((f) => [f.id, f]))
  const clip = (s: string): string => s.replace(/\s+/g, ' ').trim()
  const lines: string[] = [
    `# Biên bản thẩm định: ${clip(input.title) || 'Dự thảo'}`,
    '',
    `Ngày lập: ${input.date}`,
    '',
    '## Kết luận',
    '',
    `**${VERDICT_LABELS[minutes.verdict]}**`,
    '',
    minutes.reason
  ]
  if (minutes.warning) lines.push('', `Lưu ý: ${minutes.warning}`)
  if (input.failed?.length) {
    lines.push('', `Chưa thẩm định được: ${input.failed.map((id) => AGENT_LABELS[id]).join(', ')}.`)
  }
  if (input.incidents?.length) {
    lines.push('', '## Sự cố đã mô phỏng', '', ...input.incidents.map((x, i) => `${i + 1}. ${x}`))
  }
  if (minutes.priorities.length) {
    lines.push('', '## Thứ tự xử lý', '')
    minutes.priorities.forEach((p, i) => {
      const f = byId.get(p.findingId)
      lines.push(
        `${i + 1}. ${p.action}` +
          (f ? ` (${SEVERITY_LABELS[f.severity]}, ${AGENT_LABELS[f.reviewer]}: ${clip(f.problem)})` : '')
      )
    })
  }
  const conflicts = conflictPairs(findings).filter((c) => c.crossAgent)
  if (conflicts.length) {
    lines.push('', '## Xung đột giữa các tác nhân', '')
    for (const c of conflicts) {
      const a = byId.get(c.a)
      const b = byId.get(c.b)
      if (a && b) {
        lines.push(
          `- ${AGENT_LABELS[a.reviewer]}: ${clip(a.problem)} — ${AGENT_LABELS[b.reviewer]}: ${clip(b.problem)} (đoạn “${clip(a.quote)}”)`
        )
      }
    }
  }
  lines.push('', '*Biên bản do AI lập, cần cán bộ kiểm tra lại trước khi sử dụng.*')
  return lines.join('\n')
}

// ---- Lưu kết quả thẩm định theo hội thoại ----

/** Giới hạn khi lưu: kết quả nằm chung tệp trạng thái với toàn bộ hội thoại. */
export const MAX_SAVED_FINDINGS = 80
export const MAX_SAVED_REVIEW_CHARS = 100_000
const MAX_SAVED_QUOTE = 1500
const MAX_SAVED_REPLACEMENT = 3000
const MAX_SAVED_TEXT = 800

/** Kết quả đợt thẩm định gần nhất của một hội thoại, đủ để mở lại và áp tiếp. */
export interface SavedReview {
  v: 1
  reviewId: string
  /** Bản nháp đã thẩm định: mã tin nhắn và thứ tự khối văn bản. */
  messageId: string
  docIndex?: number
  depth: ReviewDepth
  title: string
  createdAt: number
  incidents: string[]
  /** Danh sách góp ý đầy đủ của đợt (dùng cho biên bản). */
  findings: ReviewFinding[]
  /** Mã góp ý chưa áp dụng. */
  pending: string[]
  dropped: number
  failed: ReviewerId[]
  /** Chỉ tên tệp, không lưu đường dẫn. */
  skippedAttachments: string[]
  minutes?: ReviewMinutes
  chairError?: string
  /** Số góp ý không lưu được vì quá dài hoặc vượt giới hạn. */
  omitted: number
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const str = (v: unknown, max: number): string | null =>
  typeof v === 'string' ? (v.length > max ? v.slice(0, max) : v) : null
const oneOf = <T extends string>(list: readonly T[], v: unknown): T | null =>
  typeof v === 'string' && (list as readonly string[]).includes(v) ? (v as T) : null

function cleanFinding(raw: unknown): ReviewFinding | null {
  if (!isObj(raw)) return null
  const reviewer = oneOf(REVIEWER_IDS, raw.reviewer)
  const severity = oneOf(SEVERITIES, raw.severity)
  const id = str(raw.id, 60)
  const problem = str(raw.problem, MAX_SAVED_TEXT)
  // Đoạn trích và đề xuất phải nguyên vẹn để áp được: quá dài thì bỏ cả góp ý, không cắt.
  if (typeof raw.quote !== 'string' || !raw.quote || raw.quote.length > MAX_SAVED_QUOTE) return null
  if (raw.replacement !== undefined && (typeof raw.replacement !== 'string' || raw.replacement.length > MAX_SAVED_REPLACEMENT)) return null
  if (!reviewer || !severity || !id || problem === null) return null
  const url = typeof raw.sourceUrl === 'string' && /^https:\/\//i.test(raw.sourceUrl) ? raw.sourceUrl.slice(0, 500) : undefined
  return {
    id,
    reviewer,
    severity,
    quote: raw.quote,
    problem,
    ...(raw.replacement !== undefined ? { replacement: raw.replacement as string } : {}),
    ...(url ? { sourceUrl: url } : {}),
    applicable: raw.applicable === true,
    ...(raw.unverified === true ? { unverified: true } : {}),
    conflictsWith: Array.isArray(raw.conflictsWith)
      ? raw.conflictsWith.filter((x): x is string => typeof x === 'string').slice(0, 20)
      : []
  }
}

function cleanMinutes(raw: unknown, ids: ReadonlySet<string>): ReviewMinutes | undefined {
  if (!isObj(raw)) return undefined
  const verdict = oneOf(VERDICTS, raw.verdict)
  const reason = str(raw.reason, 2000)
  if (!verdict || reason === null) return undefined
  const seen = new Set<string>()
  const priorities: MinutesPriority[] = []
  for (const p of Array.isArray(raw.priorities) ? raw.priorities : []) {
    if (!isObj(p) || typeof p.findingId !== 'string' || !ids.has(p.findingId) || seen.has(p.findingId)) continue
    const action = str(p.action, MAX_SAVED_TEXT)
    if (!action?.trim()) continue
    seen.add(p.findingId)
    priorities.push({ findingId: p.findingId, action })
  }
  const warning = str(raw.warning, 600)
  return {
    verdict,
    reason,
    priorities,
    droppedPriorities: typeof raw.droppedPriorities === 'number' ? Math.max(0, Math.floor(raw.droppedPriorities)) : 0,
    ...(warning ? { warning } : {})
  }
}

/** Mọi chữ người dùng có thể thấy trong kết quả: để quét dấu độ mật. */
export function savedReviewText(s: SavedReview): string {
  return [
    s.title,
    ...s.incidents,
    ...s.findings.flatMap((f) => [f.quote, f.problem, f.replacement ?? '']),
    s.minutes?.reason ?? '',
    ...(s.minutes?.priorities.map((p) => p.action) ?? []),
    s.minutes?.warning ?? ''
  ].join('\n')
}

/**
 * Kiểm tra và làm sạch kết quả thẩm định trước khi lưu hoặc sau khi đọc lại (dữ liệu có thể
 * hỏng hoặc sửa tay). Trả null nếu không dùng được, quá lớn, hoặc `hasSecret` báo có dấu độ mật.
 */
export function sanitizeSavedReview(
  input: unknown,
  opts: { hasSecret?: (text: string) => boolean } = {}
): SavedReview | null {
  if (!isObj(input) || input.v !== 1) return null
  const depth = oneOf(REVIEW_DEPTHS, input.depth)
  const reviewId = str(input.reviewId, 80)
  const messageId = str(input.messageId, 120)
  const title = str(input.title, 300)
  if (!depth || !reviewId || !messageId || title === null || typeof input.createdAt !== 'number') return null

  const seenIds = new Set<string>()
  let valid: ReviewFinding[] = []
  let omitted = typeof input.omitted === 'number' ? Math.max(0, Math.floor(input.omitted)) : 0
  const rawFindings = Array.isArray(input.findings) ? input.findings : []
  for (const raw of rawFindings) {
    const f = cleanFinding(raw)
    if (f && !seenIds.has(f.id)) {
      seenIds.add(f.id)
      valid.push(f)
    } else omitted++
  }
  // Quá nhiều: giữ góp ý nặng trước, vẫn theo thứ tự gốc.
  if (valid.length > MAX_SAVED_FINDINGS) {
    const rank = (f: ReviewFinding): number => SEVERITIES.indexOf(f.severity)
    const keep = new Set(
      [...valid].sort((a, b) => rank(a) - rank(b)).slice(0, MAX_SAVED_FINDINGS).map((f) => f.id)
    )
    omitted += valid.length - keep.size
    valid = valid.filter((f) => keep.has(f.id))
  }

  const build = (list: ReviewFinding[]): SavedReview => {
    const ids = new Set(list.map((f) => f.id))
    const strings = (v: unknown, max: number, n: number): string[] =>
      (Array.isArray(v) ? v : []).filter((x): x is string => typeof x === 'string').map((x) => x.slice(0, max)).slice(0, n)
    const minutes = cleanMinutes(input.minutes, ids)
    const chairError = str(input.chairError, 600)
    const docIndex = typeof input.docIndex === 'number' && Number.isInteger(input.docIndex) ? input.docIndex : undefined
    return {
      v: 1,
      reviewId,
      messageId,
      ...(docIndex !== undefined ? { docIndex } : {}),
      depth,
      title,
      createdAt: input.createdAt as number,
      incidents: strings(input.incidents, 200, MAX_INCIDENTS),
      findings: list,
      pending: strings(input.pending, 60, 500).filter((id) => ids.has(id)),
      dropped: typeof input.dropped === 'number' ? Math.max(0, Math.floor(input.dropped)) : 0,
      failed: strings(input.failed, 20, 10).filter((x): x is ReviewerId => oneOf(REVIEWER_IDS, x) !== null),
      skippedAttachments: strings(input.skippedAttachments, 200, 20).map((p) => p.split(/[\\/]/).pop() ?? ''),
      ...(minutes ? { minutes } : {}),
      ...(chairError ? { chairError } : {}),
      omitted: omitted + (list.length < valid.length ? valid.length - list.length : 0)
    }
  }

  // Vẫn quá lớn: bỏ dần góp ý nhẹ nhất ở cuối danh sách.
  let list = valid
  let result = build(list)
  while (JSON.stringify(result).length > MAX_SAVED_REVIEW_CHARS && list.length > 0) {
    const sorted = [...list].sort((a, b) => SEVERITIES.indexOf(b.severity) - SEVERITIES.indexOf(a.severity))
    const drop = sorted[0].id
    list = list.filter((f) => f.id !== drop)
    result = build(list)
  }
  if (JSON.stringify(result).length > MAX_SAVED_REVIEW_CHARS) return null
  if (opts.hasSecret?.(savedReviewText(result))) return null
  return result
}
