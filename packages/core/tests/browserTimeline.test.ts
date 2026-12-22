import { describe, expect, it } from 'vitest'
import {
  describeStep,
  extractWebSources,
  formatCount,
  planTyping,
  pushStep,
  type BrowserStep
} from '@ehub/shared/browserTimeline'

describe('dòng thời gian tra cứu', () => {
  it('định dạng số ký tự kiểu Việt Nam', () => {
    expect(formatCount(3200)).toBe('3.200')
    expect(formatCount(12)).toBe('12')
    expect(formatCount(1234567)).toBe('1.234.567')
    expect(formatCount(Number.NaN)).toBe('0')
  })

  it('mô tả từng loại bước theo mẫu của kế hoạch', () => {
    expect(describeStep({ kind: 'search', detail: 'lệ phí cấp sổ đỏ', url: 'u' })).toBe('Đã tìm “lệ phí cấp sổ đỏ”')
    expect(describeStep({ kind: 'open', detail: 'https://www.tuoitre.vn/a/b', url: 'u' })).toBe('Mở tuoitre.vn')
    expect(describeStep({ kind: 'read', detail: '3200', url: 'u' })).toBe('Đọc 3.200 ký tự')
    expect(describeStep({ kind: 'click', detail: 'Tra cứu', url: 'u' })).toBe('Bấm “Tra cứu”')
    expect(describeStep({ kind: 'click', detail: '  ', url: 'u' })).toBe('Bấm một phần tử')
    expect(describeStep({ kind: 'fill', detail: 'Mã hồ sơ', url: 'u' })).toBe('Điền “Mã hồ sơ”')
  })

  it('cắt nhãn dài và gộp bước trùng liên tiếp', () => {
    let steps: BrowserStep[] = []
    steps = pushStep(steps, { kind: 'click', detail: 'x'.repeat(100), url: 'https://a.vn' }, 30)
    expect(steps[0].label.length).toBeLessThan(50)
    steps = pushStep(steps, { kind: 'click', detail: 'x'.repeat(100), url: 'https://a.vn' })
    expect(steps).toHaveLength(1)
    steps = pushStep(steps, { kind: 'open', detail: 'https://b.vn', url: 'https://b.vn' })
    expect(steps.map((s) => s.id)).toEqual([1, 2])
  })

  it('giữ tối đa số bước quy định, bỏ bước cũ nhất', () => {
    let steps: BrowserStep[] = []
    for (let i = 0; i < 8; i++) steps = pushStep(steps, { kind: 'search', detail: `q${i}`, url: `u${i}` }, 5)
    expect(steps).toHaveLength(5)
    expect(steps[0].label).toBe('Đã tìm “q3”')
    expect(steps[4].id).toBe(8)
  })
})

describe('chip nguồn trong câu trả lời', () => {
  it('lấy trang AI đã đọc và liên kết markdown, ưu tiên tiêu đề', () => {
    const out = extractWebSources(
      [
        { toolName: 'read_url_content', parameters: { Url: 'https://vbpl.vn/van-ban/1' } },
        { toolName: 'search_web', parameters: { query: 'x' } },
        { toolName: 'mcp_egov_web_open', parameters: { url: 'https://www.tuoitre.vn/tin' } }
      ],
      'Theo [Luật Đất đai 2024](https://vbpl.vn/van-ban/1) và https://thuvienphapluat.vn/abc.'
    )
    expect(out.map((s) => s.host)).toEqual(['vbpl.vn', 'tuoitre.vn', 'thuvienphapluat.vn'])
    expect(out[0].title).toBe('Luật Đất đai 2024')
    expect(out[1].title).toBe('tuoitre.vn')
  })

  it('bỏ trùng, trang tìm kiếm, localhost và giới hạn số lượng', () => {
    const links = Array.from({ length: 9 }, (_, i) => `https://site${i}.vn/p`).join(' ')
    const out = extractWebSources(
      undefined,
      `${links} https://site0.vn/p/ https://www.google.com/search?q=a http://localhost:3000/x`
    )
    expect(out).toHaveLength(6)
    expect(out.some((s) => s.host.includes('google') || s.host === 'localhost')).toBe(false)
    expect(new Set(out.map((s) => s.url)).size).toBe(6)
  })

  it('bỏ dấu câu dính cuối URL', () => {
    const out = extractWebSources([], 'Xem (https://dichvucong.gov.vn/p/home).')
    expect(out[0].url).toBe('https://dichvucong.gov.vn/p/home')
  })
})

describe('nhịp gõ từng ký tự', () => {
  it('văn bản ngắn gõ từng ký tự', () => {
    const p = planTyping(10)
    expect(p.chunk).toBe(1)
    expect(p.totalMs).toBe(280)
  })
  it('văn bản dài gõ theo cụm để không quá giới hạn thời gian', () => {
    const p = planTyping(1000, { perCharMs: 28, maxTotalMs: 1800 })
    expect(p.chunk).toBeGreaterThan(1)
    expect(p.totalMs).toBeLessThanOrEqual(1900)
  })
  it('chuỗi rỗng không tốn thời gian', () => {
    expect(planTyping(0).totalMs).toBe(0)
  })
})

describe('phản chiếu công cụ tra cứu nội bộ vào dòng thời gian', () => {
  it('search_web thành bước "Đã tìm", read_url_content thành bước "Mở"', async () => {
    const { mirrorWebToolCall } = await import('../src/renderer/utils/webMirror')
    const s = mirrorWebToolCall({ stepIndex: 1, toolName: 'search_web', parameters: { query: 'lệ phí' }, state: 'ACTIVE' })
    expect(s?.step).toMatchObject({ kind: 'search', detail: 'lệ phí' })
    const r = mirrorWebToolCall({
      stepIndex: 2,
      toolName: 'read_url_content',
      parameters: { Url: 'https://vbpl.vn/x' },
      state: 'ACTIVE'
    })
    expect(r?.step).toMatchObject({ kind: 'open', url: 'https://vbpl.vn/x' })
    expect(describeStep(r!.step)).toBe('Mở vbpl.vn')
  })
})
