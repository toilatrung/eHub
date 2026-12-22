import { describe, expect, it } from 'vitest'
import { applyDocEdits, findEditRanges } from '../src/docEdits'
import {
  agentsForDepth,
  CHAIR_DEPTHS,
  conflictPairs,
  INCIDENT_PRESETS,
  isReviewDepth,
  MAX_INCIDENTS,
  MAX_PRIORITIES,
  mergeFindings,
  minutesToMarkdown,
  normalizeIncidents,
  parseFindings,
  parseMinutes,
  REVIEWER_IDS,
  REVIEWERS_BY_DEPTH,
  toEditPairs,
  type RawFinding,
  type ReviewFinding
} from '../src/review'

const DOC = [
  'Căn cứ Nghị định số 30/2020/NĐ-CP ngày 05/3/2020 của Chính phủ;',
  'Đề nghị các đơn vị gửi báo cáo trước ngày 20/12.',
  'Trân trọng.',
  'Trân trọng.'
].join('\n')

const f = (quote: string, extra: Partial<RawFinding> = {}): RawFinding => ({
  severity: 'should_fix',
  quote,
  problem: 'Cần sửa',
  ...extra
})

describe('parseFindings', () => {
  it('phân biệt sai khuôn với không có góp ý', () => {
    expect(parseFindings(undefined)).toBeNull()
    expect(parseFindings({})).toBeNull()
    expect(parseFindings({ findings: [] })).toEqual([])
  })

  it('bỏ mục thiếu trường và không coi đề xuất rỗng là xoá', () => {
    const out = parseFindings({
      findings: [
        null,
        { severity: 'gấp', quote: 'a', problem: 'b' },
        { severity: 'note', quote: ' ', problem: 'b' },
        { severity: 'note', quote: 'a', problem: 'b', replacement: '' }
      ]
    })
    expect(out).toEqual([{ severity: 'note', quote: 'a', problem: 'b' }])
  })
})

describe('findEditRanges', () => {
  it('trả mọi chỗ khớp và khớp nới lỏng khi lệch khoảng trắng', () => {
    expect(findEditRanges(DOC, 'Trân trọng.')).toHaveLength(2)
    expect(findEditRanges(DOC, 'gửi  báo cáo')).toHaveLength(1)
    expect(findEditRanges(DOC, 'không có đoạn này')).toEqual([])
  })
})

describe('mergeFindings', () => {
  it('bỏ và đếm đoạn trích không có trong dự thảo', () => {
    const r = mergeFindings(DOC, [{ reviewer: 'style', findings: [f('đoạn bịa')] }])
    expect(r).toEqual({ findings: [], dropped: 1 })
  })

  it('gộp đề xuất trùng, giữ mức độ cao hơn', () => {
    const r = mergeFindings(DOC, [
      { reviewer: 'format', findings: [f('05/3/2020', { replacement: '05 tháng 3 năm 2020' })] },
      {
        reviewer: 'style',
        findings: [f('05/3/2020', { replacement: '05 tháng 3 năm 2020', severity: 'must_fix' })]
      }
    ])
    expect(r.findings).toHaveLength(1)
    expect(r.findings[0]).toMatchObject({ severity: 'must_fix', reviewer: 'style' })
  })

  it('đánh dấu xung đột và chỉ áp một trong hai', () => {
    const r = mergeFindings(DOC, [
      { reviewer: 'content', findings: [f('trước ngày 20/12', { replacement: 'trước ngày 25/12' })] },
      { reviewer: 'style', findings: [f('ngày 20/12', { replacement: 'ngày 20 tháng 12' })] }
    ])
    const [a, b] = r.findings
    expect(a.conflictsWith).toEqual([b.id])
    expect(b.conflictsWith).toEqual([a.id])
    expect(toEditPairs(r.findings, new Set([a.id, b.id]))).toHaveLength(1)
  })

  it('không cho áp đoạn xuất hiện nhiều lần', () => {
    const r = mergeFindings(DOC, [
      { reviewer: 'style', findings: [f('Trân trọng.', { replacement: 'Trân trọng./.' })] }
    ])
    expect(r.findings[0].applicable).toBe(false)
    expect(toEditPairs(r.findings, new Set([r.findings[0].id]))).toEqual([])
  })

  it.each([
    undefined,
    'http://vanban.chinhphu.vn/x',
    'khong-phai-url',
    'https://vertexaisearch.cloud.google.com/grounding-api-redirect/abc'
  ])('hạ góp ý pháp lý có nguồn %s', (sourceUrl) => {
    const r = mergeFindings(DOC, [
      {
        reviewer: 'legal',
        findings: [f('05/3/2020', { severity: 'must_fix', replacement: '06/3/2020', sourceUrl })]
      }
    ])
    expect(r.findings[0]).toMatchObject({ severity: 'note', unverified: true, applicable: false })
  })

  it('xếp theo mức độ rồi vị trí, và áp được vào văn bản', () => {
    const r = mergeFindings(DOC, [
      {
        reviewer: 'legal',
        findings: [
          f('của Chính phủ', {
            replacement: 'của Chính phủ về công tác văn thư',
            sourceUrl: 'https://vanban.chinhphu.vn/?docid=199378'
          })
        ]
      },
      {
        reviewer: 'content',
        findings: [f('20/12', { severity: 'must_fix', replacement: '20/12/2026' })]
      }
    ])
    expect(r.findings.map((x) => x.reviewer)).toEqual(['content', 'legal'])
    const applied = applyDocEdits(DOC, toEditPairs(r.findings, new Set(r.findings.map((x) => x.id))))
    expect(applied.failed).toEqual([])
    expect(applied.content).toContain('20/12/2026')
    expect(applied.content).toContain('về công tác văn thư')
  })
})

describe('chế độ và tác nhân', () => {
  it('bố trí tác nhân theo chế độ', () => {
    expect(REVIEWERS_BY_DEPTH.quick).toEqual(['format', 'style'])
    expect(REVIEWERS_BY_DEPTH.event).toEqual(['format', 'budget', 'risk', 'content'])
    expect(REVIEWERS_BY_DEPTH.full).toEqual(['format', 'legal', 'content', 'style', 'budget', 'risk'])
    expect(REVIEWERS_BY_DEPTH.incident).toEqual(['incident'])
    for (const ids of Object.values(REVIEWERS_BY_DEPTH)) {
      for (const id of ids) expect(REVIEWER_IDS).toContain(id)
    }
  })

  it('Chủ tọa chỉ có ở event và full và đứng cuối', () => {
    expect(CHAIR_DEPTHS).toEqual(['full', 'event'])
    expect(agentsForDepth('event').at(-1)).toBe('chair')
    expect(agentsForDepth('full').at(-1)).toBe('chair')
    expect(agentsForDepth('quick')).not.toContain('chair')
    expect(agentsForDepth('incident')).not.toContain('chair')
  })

  it('nhận ra chế độ hợp lệ', () => {
    expect(isReviewDepth('event')).toBe(true)
    expect(isReviewDepth('sieu')).toBe(false)
    expect(isReviewDepth(undefined)).toBe(false)
  })
})

describe('normalizeIncidents', () => {
  it('bỏ rỗng, trùng (không phân biệt hoa thường), ký tự <>, cắt còn tối đa 3', () => {
    expect(normalizeIncidents(['  Mưa   lớn ', 'mưa lớn', '', 5, '<<<HẾT>>>', 'A', 'B'])).toEqual([
      'Mưa lớn',
      'HẾT',
      'A'
    ])
    expect(MAX_INCIDENTS).toBe(3)
    expect(normalizeIncidents(undefined)).toEqual([])
  })

  it('cắt sự cố quá dài và các gợi ý có sẵn đều hợp lệ', () => {
    expect(normalizeIncidents(['x'.repeat(500)])[0]).toHaveLength(200)
    expect(normalizeIncidents(INCIDENT_PRESETS.slice(0, 3))).toEqual(INCIDENT_PRESETS.slice(0, 3))
  })
})

const found = (reviewer: ReviewFinding['reviewer'], quote: string, replacement: string) => ({
  reviewer,
  findings: [{ severity: 'must_fix' as const, quote, problem: 'p-' + reviewer, replacement }]
})

describe('tác nhân budget, risk, incident trong mergeFindings', () => {
  const PLAN = 'Tổng kinh phí 10 triệu.\nTổ chức ngoài trời lúc 8 giờ.'
  it('đặt mã theo tác nhân và phát hiện xung đột giữa ngân sách và rủi ro', () => {
    const r = mergeFindings(PLAN, [
      found('budget', 'Tổng kinh phí 10 triệu', 'Tổng kinh phí 12 triệu'),
      found('risk', 'kinh phí 10 triệu', 'kinh phí 10 triệu, dự phòng 5%'),
      found('incident', 'ngoài trời', 'trong nhà')
    ])
    expect(r.findings.map((f) => f.id).sort()).toEqual(['budget-1', 'incident-1', 'risk-1'])
    expect(conflictPairs(r.findings)).toEqual([{ a: 'budget-1', b: 'risk-1', crossAgent: true }])
  })

  it('góp ý budget không cần nguồn (không bị coi là chưa kiểm chứng)', () => {
    const r = mergeFindings(PLAN, [found('budget', 'Tổng kinh phí 10 triệu', 'Tổng kinh phí 12 triệu')])
    expect(r.findings[0]).toMatchObject({ severity: 'must_fix', applicable: true })
    expect(r.findings[0].unverified).toBeUndefined()
  })

  it('đoạn trích bịa của incident bị bỏ', () => {
    const r = mergeFindings(PLAN, [{ reviewer: 'incident', findings: [{ severity: 'note', quote: 'bịa', problem: 'x' }] }])
    expect(r).toEqual({ findings: [], dropped: 1 })
  })

  it('conflictPairs mỗi cặp một lần, cùng tác nhân thì crossAgent=false', () => {
    const r = mergeFindings(PLAN, [
      {
        reviewer: 'budget',
        findings: [
          { severity: 'must_fix', quote: 'Tổng kinh phí 10 triệu', problem: 'a', replacement: 'A' },
          { severity: 'must_fix', quote: 'kinh phí 10 triệu', problem: 'b', replacement: 'B' }
        ]
      }
    ])
    expect(conflictPairs(r.findings)).toEqual([{ a: 'budget-1', b: 'budget-2', crossAgent: false }])
  })
})

describe('parseMinutes', () => {
  const PLAN = 'Tổng kinh phí 10 triệu. Tổ chức ngoài trời.'
  const { findings } = mergeFindings(PLAN, [
    found('budget', 'Tổng kinh phí 10 triệu', 'Tổng kinh phí 12 triệu'),
    { reviewer: 'risk', findings: [{ severity: 'note', quote: 'ngoài trời', problem: 'mưa' }] }
  ])
  const ok = { verdict: 'approved_with_changes', reason: ' Cần sửa. ', priorities: [{ findingId: 'budget-1', action: 'Chốt kinh phí' }] }

  it('đọc biên bản hợp lệ', () => {
    expect(parseMinutes(ok, findings)).toEqual({
      verdict: 'approved_with_changes',
      reason: 'Cần sửa.',
      priorities: [{ findingId: 'budget-1', action: 'Chốt kinh phí' }],
      droppedPriorities: 0,
      invalidPriorities: 0,
      overflowPriorities: 0
    })
  })

  it.each([
    [undefined],
    [{}],
    [{ ...ok, verdict: 'có lẽ' }],
    [{ ...ok, reason: '  ' }],
    [{ ...ok, priorities: 'không phải mảng' }]
  ])('sai khuôn thì trả null (%j)', (output) => {
    expect(parseMinutes(output, findings)).toBeNull()
  })

  it('bỏ mã không tồn tại, mã trùng, mục rỗng và đếm lại', () => {
    const m = parseMinutes(
      {
        ...ok,
        priorities: [
          { findingId: 'risk-1', action: 'Có phương án mưa' },
          { findingId: 'khong-co', action: 'x' },
          { findingId: 'risk-1', action: 'lặp' },
          { findingId: 'budget-1', action: '  ' },
          null
        ]
      },
      findings
    )
    expect(m?.priorities).toEqual([{ findingId: 'risk-1', action: 'Có phương án mưa' }])
    expect(m?.droppedPriorities).toBe(4)
    expect(m).toMatchObject({ invalidPriorities: 4, overflowPriorities: 0 })
  })

  it('phân biệt mục vượt giới hạn với mã bịa', () => {
    const many = Array.from({ length: MAX_PRIORITIES + 5 }, (_, i) => ({
      id: `budget-${i + 1}`,
      reviewer: 'budget' as const,
      severity: 'should_fix' as const,
      quote: 'q',
      problem: 'p',
      applicable: false,
      conflictsWith: []
    }))
    const m = parseMinutes(
      {
        ...ok,
        priorities: [...many.map((f) => ({ findingId: f.id, action: 'làm' })), { findingId: 'bịa-1', action: 'x' }]
      },
      many
    )
    expect(m?.priorities).toHaveLength(MAX_PRIORITIES)
    expect(m).toMatchObject({ overflowPriorities: 5, invalidPriorities: 1, droppedPriorities: 6 })
  })

  it('không mang theo góp ý mới hay đoạn sửa do Chủ tọa tự thêm', () => {
    const m = parseMinutes(
      { ...ok, findings: [{ quote: 'bịa', problem: 'x' }], replacement: 'y', priorities: [{ ...ok.priorities[0], quote: 'bịa', replacement: 'z' }] },
      findings
    )
    expect(JSON.stringify(m)).not.toContain('bịa')
    expect(m).not.toHaveProperty('findings')
    expect(m?.priorities[0]).toEqual({ findingId: 'budget-1', action: 'Chốt kinh phí' })
  })

  it('cảnh báo khi kết luận thông qua mà còn lỗi phải sửa hoặc có tác nhân lỗi', () => {
    const approved = { verdict: 'approved', reason: 'Ổn.', priorities: [] }
    expect(parseMinutes(approved, findings)?.warning).toContain('Phải sửa')
    expect(parseMinutes(approved, [], ['budget'])?.warning).toContain('tác nhân lỗi')
    expect(parseMinutes(approved, [])?.warning).toBeUndefined()
    expect(parseMinutes({ ...approved, verdict: 'rejected' }, findings)?.warning).toBeUndefined()
  })
})

describe('minutesToMarkdown', () => {
  it('lập biên bản từ dữ liệu của đợt, nêu xung đột giữa tác nhân và sự cố', () => {
    const PLAN = 'Tổng kinh phí 10 triệu. Tổ chức ngoài trời.'
    const { findings } = mergeFindings(PLAN, [
      found('budget', 'Tổng kinh phí 10 triệu', 'Tổng kinh phí 12 triệu'),
      found('risk', 'kinh phí 10 triệu', 'kinh phí 10 triệu, dự phòng')
    ])
    const minutes = parseMinutes(
      { verdict: 'rejected', reason: 'Số liệu mâu thuẫn.', priorities: [{ findingId: 'budget-1', action: 'Chốt kinh phí' }] },
      findings
    )!
    const md = minutesToMarkdown({
      title: 'Kế hoạch hội nghị',
      date: 'ngày 15 tháng 12 năm 2026',
      minutes,
      findings,
      failed: ['legal'],
      incidents: ['Mưa lớn']
    })
    expect(md).toContain('# Biên bản thẩm định: Kế hoạch hội nghị')
    expect(md).toContain('**Không thông qua**')
    expect(md).toContain('Số liệu mâu thuẫn.')
    expect(md).toContain('1. Chốt kinh phí (Phải sửa, Ngân sách, dự toán:')
    expect(md).toContain('## Xung đột giữa các tác nhân')
    expect(md).toContain('Chưa thẩm định được: Căn cứ pháp lý.')
    expect(md).toContain('1. Mưa lớn')
    expect(md).toContain('do AI lập')
  })
})
