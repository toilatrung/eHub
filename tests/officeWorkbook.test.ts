import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import * as XLSX from 'xlsx'
import { dateToSerial, saveWorkbookModel, workbookToModel } from '../src/main/services/office/workbookModel'
import { clearWorkbookCache } from '../src/main/services/office/xlsxTools'
import { executeOfficeTool, onOfficeWritten } from '../src/main/services/office/officeMcpTools'
import { openDocumentFile } from '../src/main/services/document/documentService'
import { applyBefore, modelToUniver, univerToModel } from '../src/renderer/src/utils/univerWorkbook'
import type { OfficeWrittenEvent } from '../src/shared/types'

let dir: string
let src: string

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), 'egov-wb-'))
  src = join(dir, 'bang.xlsx')
  const ws = XLSX.utils.aoa_to_sheet([
    ['BẢNG TỔNG HỢP'],
    ['Thôn', 'Số hộ', 'Ngày lập', 'Tỷ lệ'],
    ['Thôn 1', 412, new Date(2026, 10, 28), 0.25],
    ['Thôn 2', 388, new Date(2026, 0, 5), 0.5]
  ], { cellDates: true })
  ws['B5'] = { t: 'n', v: 800, f: 'SUM(B3:B4)' }
  ws['D3'].z = '0%'
  ws['!ref'] = 'A1:D5'
  ws['!merges'] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: 3 } }]
  ws['!cols'] = [{ wch: 20 }, { wch: 10 }]
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, 'Tổng hợp')
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['x']]), 'Phụ')
  writeFileSync(src, XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer)
})

afterAll(() => {
  clearWorkbookCache()
  rmSync(dir, { recursive: true, force: true })
})

describe('WorkbookModel', () => {
  it('mở tệp giữ số là số, công thức, ngày (serial + định dạng), gộp ô, độ rộng cột', async () => {
    const doc = await openDocumentFile(src)
    const sheet = doc.workbook!.sheets[0]
    expect(doc.workbook!.sheets.map((s) => s.name)).toEqual(['Tổng hợp', 'Phụ'])
    expect(sheet.cells[2][1]).toEqual({ v: 412 })
    expect(sheet.cells[4][1]).toMatchObject({ f: 'SUM(B3:B4)', v: 800 })
    expect(sheet.cells[2][2].v).toBe(dateToSerial(new Date(2026, 10, 28)))
    expect(sheet.cells[2][2].z).toBeTruthy()
    expect(sheet.cells[2][3]).toMatchObject({ v: 0.25, z: '0%' })
    expect(sheet.merges).toEqual([{ r1: 0, c1: 0, r2: 0, c2: 3 }])
    expect(sheet.colWidths[0]).toBe(20)
  })

  it('dateToSerial đúng mốc Excel', () => {
    expect(dateToSerial(new Date(1900, 0, 1))).toBe(2) // Excel tính cả ngày 29/2/1900 không có thật
    expect(dateToSerial(new Date(2026, 10, 28))).toBe(46354)
  })

  it('lưu lại không làm mất công thức, kiểu số và sheet khác', () => {
    const copy = join(dir, 'luu.xlsx')
    writeFileSync(copy, readFileSync(src))
    const model = workbookToModel(XLSX.read(readFileSync(copy), { type: 'buffer', cellFormula: true, cellNF: true, cellStyles: true, cellDates: true }))
    model.sheets[0].cells[2][1] = { v: 500 }
    saveWorkbookModel(copy, model)
    const wb = XLSX.read(readFileSync(copy), { type: 'buffer', cellFormula: true, cellNF: true, cellStyles: true })
    const ws = wb.Sheets['Tổng hợp']
    expect(wb.SheetNames).toEqual(['Tổng hợp', 'Phụ'])
    expect(ws['B3'].v).toBe(500)
    expect(ws['B3'].t).toBe('n')
    expect(ws['B5'].f).toBe('SUM(B3:B4)')
    expect(ws['D3'].z).toBe('0%')
    expect(ws['!merges']).toHaveLength(1)
    expect(wb.Sheets['Phụ']['A1'].v).toBe('x')
  })

  it('chuyển qua Univer rồi về không mất dữ liệu; tô sáng AI không bị lưu', () => {
    const model = workbookToModel(XLSX.read(readFileSync(src), { type: 'buffer', cellFormula: true, cellNF: true, cellStyles: true, cellDates: true }))
    const data = modelToUniver(model, { id: 't', name: 'bang.xlsx', highlights: [{ sheet: 'Tổng hợp', refs: ['B3', 'F9'] }] })
    const sheet0 = data.sheets[data.sheetOrder[0]]!
    expect(sheet0.cellData![4][1].f).toBe('=SUM(B3:B4)')
    const hlStyle = sheet0.cellData![2][1].s as string
    expect(data.styles[hlStyle]?.bg?.rgb).toBeTruthy()
    expect(sheet0.cellData![8][5].s).toBeTruthy() // ô trống được tô
    expect(sheet0.mergeData).toEqual([{ startRow: 0, endRow: 0, startColumn: 0, endColumn: 3 }])

    const back = univerToModel(data)
    expect(back.sheets[0].cells[2][1]).toEqual({ v: 412 })
    expect(back.sheets[0].cells[4][1]).toEqual({ f: 'SUM(B3:B4)', v: 800 })
    expect(back.sheets[0].cells[2][3]).toEqual({ v: 0.25, z: '0%' })
    expect(back.sheets[0].cells[8]).toBeUndefined()
    expect(back.sheets[0].colWidths[0]).toBe(20)
  })

  it('Hoàn tác trả ô về giá trị cũ, ô vốn trống thì xóa', () => {
    const model = workbookToModel(XLSX.read(readFileSync(src), { type: 'buffer', cellFormula: true, cellNF: true, cellStyles: true }))
    model.sheets[0].cells[2][1] = { v: 999 }
    model.sheets[0].cells[9] = { 0: { v: 'AI thêm' } }
    const reverted = applyBefore(model, 'Tổng hợp', [{ ref: 'B3', v: 412 }, { ref: 'A10' }])
    expect(reverted.sheets[0].cells[2][1]).toEqual({ v: 412 })
    expect(reverted.sheets[0].cells[9][0]).toBeUndefined()
  })
})

describe('AI ghi nhiều lần', () => {
  it('lần ghi sau vẫn đưa tệp gốc thì ghi tiếp vào bản -AI, không mất lần trước; phát sự kiện kèm giá trị cũ', () => {
    const events: OfficeWrittenEvent[] = []
    const off = onOfficeWritten((e) => events.push(e))
    try {
      const r1 = executeOfficeTool('xlsx_write_cells', { path: src, cells: [{ ref: 'E2', value: 'Ghi chú' }] })
      const r2 = executeOfficeTool('xlsx_write_cells', { path: src, cells: [{ ref: 'E3', value: 'Tốt' }, { ref: 'B3', value: '420' }] })
      expect(r1.isError).toBeFalsy()
      expect(r2.isError).toBeFalsy()
      const ws = XLSX.read(readFileSync(join(dir, 'bang-AI.xlsx')), { type: 'buffer' }).Sheets['Tổng hợp']
      expect(ws['E2'].v).toBe('Ghi chú')
      expect(ws['E3'].v).toBe('Tốt')
      expect(ws['B3'].v).toBe(420)

      expect(events).toHaveLength(2)
      expect(events[0]).toMatchObject({ sheet: 'Tổng hợp', changedRefs: ['E2'], createdNew: true })
      expect(events[1].createdNew).toBe(false)
      expect(events[1].before).toEqual([{ ref: 'E3' }, { ref: 'B3', v: 412 }])
    } finally {
      off()
    }
  })
})
