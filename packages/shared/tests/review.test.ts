import { describe, expect, it } from 'vitest'
import { applyDocEdits, findEditRanges } from '../src/docEdits'
import { mergeFindings, parseFindings, toEditPairs, type RawFinding } from '../src/review'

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
