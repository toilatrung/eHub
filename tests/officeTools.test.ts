import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import * as XLSX from 'xlsx'
import {
  clearWorkbookCache,
  createWorkbook,
  defaultAiCopyPath,
  describeSpreadsheetAttachments,
  inspectWorkbook,
  parseLooseNumber,
  queryWorkbook,
  readRange,
  writeCells
} from '../src/main/services/office/xlsxTools'
import { OFFICE_MCP_TOOLS, executeOfficeTool } from '../src/main/services/office/officeMcpTools'
import { evaluateFormula } from '../src/main/services/office/formulaEval'

describe('formulaEval', () => {
  const cells: Record<string, number | string | null> = { A1: 10, A2: 20, A3: 'x', B1: 4 }
  const look = (r: string): number | string | null => cells[r] ?? null
  it('tính các công thức thường gặp', () => {
    expect(evaluateFormula('=(A2-A1)/A2', look)).toBe(0.5)
    expect(evaluateFormula('SUM(A1:A3)+B1*2', look)).toBe(38)
    expect(evaluateFormula('AVERAGE(A1:A2)', look)).toBe(15)
    expect(evaluateFormula('ROUND(A1/3,2)', look)).toBe(3.33)
    expect(evaluateFormula('IF(A1>5,"cao","thấp")', look)).toBe('cao')
    // Như Excel: dấu âm đơn ngôi ưu tiên hơn lũy thừa → (-10)^2.
    expect(evaluateFormula('-A1^2', look)).toBe(100)
    expect(evaluateFormula('50%*A1', look)).toBe(5)
    expect(evaluateFormula('IFERROR(A1/0,0)', look)).toBe(0)
  })
  it('trả null khi không tính được', () => {
    expect(evaluateFormula('A1/0', look)).toBeNull()
    expect(evaluateFormula('VLOOKUP(A1,A1:B3,2,0)', look)).toBeNull()
    expect(evaluateFormula('Sheet2!A1', look)).toBeNull()
  })
})
import { buildAgyCliArgs, buildComposedPrompt } from '../src/main/services/agent/agyAdapter'

let dir: string
let src: string

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), 'egov-office-'))
  src = join(dir, 'so-lieu-ho-ngheo-2026.xlsx')
  // Bảng kiểu hành chính: 2 dòng tiêu đề cơ quan, hàng tiêu đề ở hàng 3, dòng tổng cộng cuối.
  const ws = XLSX.utils.aoa_to_sheet([
    ['ỦY BAN NHÂN DÂN XÃ THIỆU TOÁN'],
    ['BẢNG SỐ LIỆU HỘ NGHÈO NĂM 2026'],
    ['STT', 'Thôn', 'Số hộ', 'Hộ nghèo 2025', 'Hộ nghèo 2026', 'Loại'],
    [1, 'Thôn 1', 412, 18, 11, 'A'],
    [2, 'Thôn 2', 388, 22, 16, 'B'],
    [3, 'Thôn 3', 455, 15, 9, 'A'],
    [4, 'Thôn 4', '1.301', 25, 19, 'B'],
    [],
    ['', 'Tổng cộng', 2556, 80, 55, '']
  ])
  ws['G4'] = { t: 'n', v: 7, f: 'D4-E4' }
  ws['!ref'] = 'A1:G9'
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, 'Số liệu')
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([]), 'Trống')
  writeFileSync(src, XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer)
})

afterAll(() => {
  clearWorkbookCache()
  rmSync(dir, { recursive: true, force: true })
})

describe('parseLooseNumber', () => {
  it('đọc số kiểu Việt Nam và kiểu Anh', () => {
    expect(parseLooseNumber('1.301')).toBe(1301)
    expect(parseLooseNumber('1.234.567')).toBe(1234567)
    expect(parseLooseNumber('12,5')).toBe(12.5)
    expect(parseLooseNumber('1,234,567')).toBe(1234567)
    expect(parseLooseNumber('1.234,5')).toBe(1234.5)
    expect(parseLooseNumber('4,8%')).toBeCloseTo(0.048)
    expect(parseLooseNumber('Thôn 1')).toBeNull()
  })
})

describe('xlsx_inspect', () => {
  it('nhận ra hàng tiêu đề, cột, công thức và sheet trống', () => {
    const text = inspectWorkbook(src)
    expect(text).toContain('2 sheet')
    expect(text).toContain('Hàng tiêu đề (đoán): 3')
    expect(text).toContain('"Hộ nghèo 2026"')
    expect(text).toContain('1 ô công thức')
    expect(text).toContain('Sheet "Trống": trống')
  })
})

describe('xlsx_read_range', () => {
  it('đọc theo vùng có phân trang', () => {
    const text = readRange({ path: src, range: 'A3:F9', limit: 2 })
    expect(text).toContain('| 3 | STT | Thôn |')
    expect(text).toContain('| 4 | 1 | Thôn 1 |')
    expect(text).not.toContain('Thôn 2')
    expect(text).toContain('offset=2')
  })
  it('liệt kê công thức và chọn sheet theo số thứ tự dạng chuỗi', () => {
    expect(readRange({ path: src, sheet: '1', range: 'G4:G4', showFormulas: true })).toContain('G4: =D4-E4')
  })
  it('báo lỗi tiếng Việt khi sheet không có', () => {
    const res = executeOfficeTool('xlsx_read_range', { path: src, sheet: 'Không có' })
    expect(res.isError).toBe(true)
    expect(res.text).toContain('Các sheet: Số liệu, Trống')
  })
})

describe('xlsx_query', () => {
  it('tính tổng đúng, bỏ dòng trống và dòng tổng cộng có sẵn', () => {
    const text = queryWorkbook({
      path: src,
      aggregates: [
        { column: 'Số hộ', fn: 'sum', as: 'Tổng số hộ' },
        { column: 'Hộ nghèo 2026', fn: 'sum' }
      ]
    })
    expect(text).toContain('4 dòng dữ liệu')
    expect(text).toContain('bỏ qua 1 dòng tổng cộng')
    // 412 + 388 + 455 + 1301 ("1.301" dạng chuỗi)
    expect(text).toContain('2.556')
    expect(text).toContain('| 55 |')
  })
  it('nhóm theo cột, có dòng tổng chung', () => {
    const text = queryWorkbook({
      path: src,
      groupBy: ['Loại'],
      aggregates: [{ column: 'Hộ nghèo 2025', fn: 'sum', as: 'HN25' }, { fn: 'count' }],
      sortBy: 'Loại'
    })
    expect(text).toContain('| A | 33 | 2 |')
    expect(text).toContain('| B | 47 | 2 |')
    expect(text).toContain('| TỔNG CỘNG | 80 | 4 |')
  })
  it('lọc dòng theo điều kiện số', () => {
    const text = queryWorkbook({
      path: src,
      filters: [{ column: 'Hộ nghèo 2026', op: '>=', value: '16' }],
      columns: ['Thôn', 'E']
    })
    expect(text).toContain('2 dòng dữ liệu')
    expect(text).toContain('| 5 | Thôn 2 | 16 |')
    expect(text).toContain('| 7 | Thôn 4 | 19 |')
  })
  it('gợi ý tên cột khi gõ sai', () => {
    const res = executeOfficeTool('xlsx_query', { path: src, aggregates: [{ column: 'Dân số', fn: 'sum' }] })
    expect(res.isError).toBe(true)
    expect(res.text).toContain('"Số hộ"')
  })
})

describe('xlsx_write_cells / xlsx_create', () => {
  it('ghi ra bản sao -AI, tệp gốc giữ nguyên', () => {
    const before = readFileSync(src)
    const res = writeCells({
      path: src,
      cells: [
        { ref: 'G3', value: 'Tỷ lệ giảm' },
        { ref: 'G4', formula: '=(D4-E4)/D4' },
        { ref: 'H4', value: '1234' },
        { ref: 'H5', value: '007' }
      ]
    })
    expect(res.outputPath).toBe(defaultAiCopyPath(src))
    expect(res.outputPath.endsWith('so-lieu-ho-ngheo-2026-AI.xlsx')).toBe(true)
    expect(readFileSync(src).equals(before)).toBe(true)

    const wb = XLSX.read(readFileSync(res.outputPath), { type: 'buffer', cellFormula: true })
    const ws = wb.Sheets['Số liệu']
    expect(ws['G3'].v).toBe('Tỷ lệ giảm')
    expect(ws['G4'].f).toBe('(D4-E4)/D4')
    expect(ws['G4'].v).toBeCloseTo(7 / 18)
    expect(ws['H4'].v).toBe(1234)
    expect(ws['H5'].v).toBe('007')
    expect(ws['B4'].v).toBe('Thôn 1')

    // Sửa tiếp chính bản -AI thì được phép.
    const again = writeCells({ path: res.outputPath, cells: [{ ref: 'H6', value: 'ok' }] })
    expect(again.outputPath).toBe(res.outputPath)
  })

  it('không bao giờ ghi đè tệp gốc', () => {
    const res = executeOfficeTool('xlsx_write_cells', { path: src, outputPath: src, cells: [{ ref: 'A1', value: 'x' }] })
    expect(res.isError).toBe(true)
    expect(res.text).toContain('Không ghi đè tệp gốc')
  })

  it('tạo tệp mới và không ghi đè tệp đã có', () => {
    const target = join(dir, 'bang-tong-hop.xlsx')
    const res = executeOfficeTool('xlsx_create', {
      path: target,
      sheets: [{ name: 'Tổng hợp', rows: [['Thôn', 'Số hộ'], ['Thôn 1', '412'], ['Cộng', '=SUM(B2:B2)']] }]
    })
    expect(res.isError).toBeFalsy()
    expect(existsSync(target)).toBe(true)
    const ws = XLSX.read(readFileSync(target), { type: 'buffer', cellFormula: true }).Sheets['Tổng hợp']
    expect(ws['B2'].v).toBe(412)
    expect(ws['B3'].f).toBe('SUM(B2:B2)')
    expect(ws['B3'].v).toBe(412)
    expect(executeOfficeTool('xlsx_create', { path: target, sheets: [{ rows: [['a']] }] }).isError).toBe(true)
  })
})

describe('tích hợp với agy', () => {
  it('gửi kèm tóm tắt bảng tính và quy tắc dùng công cụ khi đính kèm Excel', () => {
    const prompt = buildComposedPrompt({
      prompt: 'Tổng hợp giúp tôi',
      projectPath: dir,
      attachments: [{ path: src, type: 'file', name: 'so-lieu-ho-ngheo-2026.xlsx' }]
    } as never)
    expect(prompt).toContain('Bảng tính đính kèm')
    expect(prompt).toContain('"Số liệu" A1:G9')
    expect(prompt).toContain('xlsx_query')
    expect(prompt).toContain('KHÔNG tự viết PowerShell')
  })
  it('không thêm gợi ý khi không có bảng tính', () => {
    expect(describeSpreadsheetAttachments([join(dir, 'a.docx')])).toBeNull()
  })
  it('cho phép sẵn công cụ văn phòng kể cả khi tắt điều khiển máy', () => {
    const args = buildAgyCliArgs({ prompt: 'x', projectPath: dir, computerUseEnabled: false } as never)
    const settings = args[args.indexOf('--settings') + 1]
    for (const t of OFFICE_MCP_TOOLS) expect(settings).toContain(`egovai-desktop/${t.name}`)
    expect(settings).not.toContain('desktop_click')
  })
})
