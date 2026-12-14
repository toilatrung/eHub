/**
 * Tổ thẩm định văn bản: kiểu dữ liệu, khuôn JSON cho từng tác nhân và phần gộp góp ý.
 * Xem docs/thiet-ke-to-tham-dinh.md.
 */
import { findEditRanges, type DocEditPair, type TextRange } from './docEdits'

export const REVIEWER_IDS = ['format', 'legal', 'content', 'style'] as const
export type ReviewerId = (typeof REVIEWER_IDS)[number]

/** Xếp từ nặng đến nhẹ. */
export const SEVERITIES = ['must_fix', 'should_fix', 'note'] as const
export type Severity = (typeof SEVERITIES)[number]

export type ReviewDepth = 'quick' | 'full'

export const REVIEWERS_BY_DEPTH: Record<ReviewDepth, readonly ReviewerId[]> = {
  quick: ['format', 'style'],
  full: REVIEWER_IDS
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
  modelId?: string
}

export type ReviewerState = 'queued' | 'running' | 'done' | 'error'

export type ReviewEvent =
  | { type: 'reviewer'; reviewId: string; reviewer: ReviewerId; state: ReviewerState; error?: string }
  | {
      type: 'done'
      reviewId: string
      findings: ReviewFinding[]
      dropped: number
      /** Tác nhân lỗi: phần việc của chúng CHƯA được thẩm định. */
      failed: ReviewerId[]
      /** Tệp kèm không đọc được nên không gửi đi. */
      skippedAttachments: string[]
    }
  | { type: 'blocked'; reviewId: string; message: string }
  | { type: 'error'; reviewId: string; message: string }
  | { type: 'aborted'; reviewId: string }
