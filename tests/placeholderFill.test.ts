import { describe, expect, it } from 'vitest'
import {
  findPlaceholders,
  listPlaceholderOccurrences,
  replacePlaceholderAt
} from '../src/shared/draftMarkdown'

const MD = [
  '- Tốc độ tăng trưởng đạt [...]%.',
  '- Thu ngân sách đạt [...] tỷ đồng.',
  '**[Tên xã]**, ngày ... tháng ... năm 2026',
  'Kính gửi: UBND [Tên xã].'
].join('\n')

describe('điền chỗ trống theo vị trí', () => {
  it('liệt kê từng vị trí, không gộp các chỗ cùng chữ', () => {
    const occ = listPlaceholderOccurrences(MD)
    expect(occ.map((o) => o.text)).toEqual(['[...]', '[...]', '[Tên xã]', '...', '...', '[Tên xã]'])
    expect(occ.map((o) => o.n)).toEqual([0, 1, 2, 3, 4, 5])
    expect(occ[0].before).toContain('Tốc độ tăng trưởng đạt')
    expect(occ[1].before).toContain('Thu ngân sách đạt')
    expect(occ[1].after).toContain('tỷ đồng')
    // Danh sách cũ (gộp theo chữ) vẫn dùng được ở nơi khác.
    expect(findPlaceholders(MD)).toEqual(['[...]', '[Tên xã]', '...'])
  })

  it('điền chỗ thứ hai không đụng chỗ thứ nhất cùng chữ', () => {
    const occ = listPlaceholderOccurrences(MD)
    const out = replacePlaceholderAt(MD, occ[1], '12,5')
    expect(out).toContain('Tốc độ tăng trưởng đạt [...]%.')
    expect(out).toContain('Thu ngân sách đạt 12,5 tỷ đồng.')
    const after = listPlaceholderOccurrences(out)
    expect(after).toHaveLength(5)
    // Chỗ kế tiếp nhận đúng số thứ tự của chỗ vừa điền.
    expect(after[1].text).toBe('[Tên xã]')
  })

  it('điền lần lượt các dấu "..." trong cùng một dòng', () => {
    let md = MD
    for (const v of ['20', '11']) {
      const occ = listPlaceholderOccurrences(md).find((o) => o.text === '...')!
      md = replacePlaceholderAt(md, occ, v)
    }
    expect(md).toContain('ngày 20 tháng 11 năm 2026')
  })

  it('không thay khi vị trí đã lệch (văn bản đổi trong lúc chọn)', () => {
    const occ = listPlaceholderOccurrences(MD)[0]
    expect(replacePlaceholderAt('khác hẳn', occ, 'x')).toBe('khác hẳn')
  })
})
