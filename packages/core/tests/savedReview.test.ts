import { describe, expect, it } from 'vitest'
import {
  MAX_SAVED_FINDINGS,
  MAX_SAVED_REVIEW_CHARS,
  mergeFindings,
  sanitizeSavedReview,
  type SavedReview
} from '@ehub/shared/review'
import type { Conversation } from '@ehub/shared/types'
import { withSanitizedReview } from '../src/main/services/review/savedReview'

const DOC = 'Đề nghị gữi báo cáo trước ngày 20/12.'

function saved(over: Partial<SavedReview> = {}): SavedReview {
  const { findings } = mergeFindings(DOC, [
    { reviewer: 'style', findings: [{ severity: 'must_fix', quote: 'gữi', problem: 'Sai chính tả', replacement: 'gửi' }] }
  ])
  return {
    v: 1,
    reviewId: 'review-1',
    messageId: 'm1',
    depth: 'quick',
    title: 'Công văn',
    createdAt: 1700000000000,
    incidents: [],
    findings,
    pending: findings.map((f) => f.id),
    dropped: 0,
    failed: [],
    skippedAttachments: ['C:\\x\\y\\bang.xlsx'],
    omitted: 0,
    ...over
  }
}

const conv = (reviewResult: unknown): Conversation =>
  ({ id: 'c', projectId: 'p', title: 't', createdAt: 0, updatedAt: 0, messages: [], reviewResult }) as Conversation

describe('sanitizeSavedReview', () => {
  it('giữ nguyên kết quả hợp lệ, chỉ giữ tên tệp của tệp kèm', () => {
    const out = sanitizeSavedReview(saved())!
    expect(out.findings).toHaveLength(1)
    expect(out.findings[0].quote).toBe('gữi')
    expect(out.skippedAttachments).toEqual(['bang.xlsx'])
    expect(out.pending).toEqual([out.findings[0].id])
  })

  it('từ chối dữ liệu sai khuôn hoặc sai phiên bản', () => {
    expect(sanitizeSavedReview(null)).toBeNull()
    expect(sanitizeSavedReview('x')).toBeNull()
    expect(sanitizeSavedReview({ ...saved(), v: 2 })).toBeNull()
    expect(sanitizeSavedReview({ ...saved(), depth: 'lạ' })).toBeNull()
    expect(sanitizeSavedReview({ ...saved(), messageId: undefined })).toBeNull()
  })

  it('bỏ góp ý sai khuôn, trùng mã, đoạn trích hoặc đề xuất quá dài (không cắt)', () => {
    const base = saved().findings[0]
    const out = sanitizeSavedReview(
      saved({
        findings: [
          base,
          { ...base },
          { ...base, id: 'x2', reviewer: 'lạ' as never },
          { ...base, id: 'x3', quote: 'a'.repeat(1501) },
          { ...base, id: 'x4', replacement: 'b'.repeat(3001) },
          { ...base, id: 'x5', quote: '' }
        ],
        pending: [base.id, 'x2', 'x3', 'ma-khong-co']
      })
    )!
    expect(out.findings.map((f) => f.id)).toEqual([base.id])
    expect(out.pending).toEqual([base.id])
    expect(out.omitted).toBe(5)
  })

  it('chỉ nhận sourceUrl https', () => {
    const base = saved().findings[0]
    const out = sanitizeSavedReview(saved({ findings: [{ ...base, sourceUrl: 'javascript:alert(1)' }] }))!
    expect(out.findings[0].sourceUrl).toBeUndefined()
  })

  it('giới hạn số góp ý, giữ góp ý nặng trước và theo thứ tự gốc', () => {
    const base = saved().findings[0]
    const many = Array.from({ length: MAX_SAVED_FINDINGS + 10 }, (_, i) => ({
      ...base,
      id: `f${i}`,
      severity: i < 5 ? ('note' as const) : ('must_fix' as const)
    }))
    const out = sanitizeSavedReview(saved({ findings: many, pending: many.map((f) => f.id) }))!
    expect(out.findings).toHaveLength(MAX_SAVED_FINDINGS)
    expect(out.findings.every((f) => f.severity === 'must_fix' || Number(f.id.slice(1)) >= 5)).toBe(true)
    expect(out.findings.map((f) => f.id)).toEqual(
      [...out.findings.map((f) => f.id)].sort((a, b) => Number(a.slice(1)) - Number(b.slice(1)))
    )
    expect(out.omitted).toBe(10)
  })

  it('giữ kích thước dưới giới hạn: bỏ dần góp ý nhẹ nhất', () => {
    const base = saved().findings[0]
    const big = Array.from({ length: 60 }, (_, i) => ({
      ...base,
      id: `g${i}`,
      severity: i % 2 ? ('note' as const) : ('must_fix' as const),
      quote: 'q'.repeat(1400),
      replacement: 'r'.repeat(900),
      problem: 'p'.repeat(800)
    }))
    const out = sanitizeSavedReview(saved({ findings: big, pending: big.map((f) => f.id) }))!
    expect(JSON.stringify(out).length).toBeLessThanOrEqual(MAX_SAVED_REVIEW_CHARS)
    expect(out.findings.length).toBeLessThan(60)
    expect(out.omitted).toBe(60 - out.findings.length)
    expect(out.findings.some((f) => f.severity === 'must_fix')).toBe(true)
  })

  it('biên bản: bỏ mục trỏ tới mã không còn, giữ kết luận', () => {
    const f = saved().findings[0]
    const out = sanitizeSavedReview(
      saved({
        minutes: {
          verdict: 'approved_with_changes',
          reason: 'Sửa lỗi.',
          droppedPriorities: 1,
          priorities: [
            { findingId: f.id, action: 'Sửa ngay' },
            { findingId: 'ma-bia', action: 'Bịa' }
          ]
        }
      })
    )!
    expect(out.minutes?.priorities).toEqual([{ findingId: f.id, action: 'Sửa ngay' }])
    expect(out.minutes?.verdict).toBe('approved_with_changes')
    expect(sanitizeSavedReview(saved({ minutes: { verdict: 'lạ' as never, reason: '', priorities: [], droppedPriorities: 0 } }))!.minutes).toBeUndefined()
  })

  it('chặn khi hasSecret báo có dấu độ mật', () => {
    expect(sanitizeSavedReview(saved(), { hasSecret: () => true })).toBeNull()
    expect(sanitizeSavedReview(saved(), { hasSecret: (t) => t.includes('gữi') })).toBeNull()
    expect(sanitizeSavedReview(saved(), { hasSecret: () => false })).not.toBeNull()
  })
})

describe('withSanitizedReview (lưu hội thoại ở tiến trình chính)', () => {
  it('hội thoại không có kết quả thẩm định thì giữ nguyên', () => {
    const c = conv(undefined)
    expect(withSanitizedReview(c)).toBe(c)
  })

  it('giữ kết quả hợp lệ', () => {
    expect(withSanitizedReview(conv(saved())).reviewResult?.findings).toHaveLength(1)
  })

  it('bỏ kết quả hỏng nhưng vẫn lưu phần còn lại của hội thoại', () => {
    const out = withSanitizedReview(conv({ v: 1, rac: true }))
    expect(out.reviewResult).toBeUndefined()
    expect('reviewResult' in out).toBe(false)
    expect(out.id).toBe('c')
  })

  it('bỏ kết quả có dấu độ mật trong đoạn trích hoặc kết luận', () => {
    const f = saved().findings[0]
    const withStamp = conv(saved({ findings: [{ ...f, quote: 'TUYỆT MẬT', applicable: false }], pending: [] }))
    expect(withSanitizedReview(withStamp).reviewResult).toBeUndefined()
    const inTitle = conv(saved({ title: 'Độ mật: Tối mật' }))
    expect(withSanitizedReview(inTitle).reviewResult).toBeUndefined()
  })
})
