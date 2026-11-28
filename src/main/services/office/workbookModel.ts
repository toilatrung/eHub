/**
 * Chuyển đổi giữa tệp bảng tính (SheetJS) và WorkbookModel — dạng dữ liệu gọn mà trình
 * bảng tính Univer ở giao diện dùng. Giữ giá trị gốc (số vẫn là số), công thức, gộp ô và
 * độ rộng cột; khi lưu thì vá vào workbook gốc để không làm mất sheet/cấu trúc khác.
 */
import { existsSync, readFileSync, statSync, writeFileSync } from 'fs'
import { extname } from 'path'
import * as XLSX from 'xlsx'
import type { WbCell, WbSheet, WorkbookModel } from '../../../shared/types'
import { fillFormulaValues } from './xlsxTools'

/** Giới hạn ô gửi sang giao diện để trình bảng tính không bị treo với tệp rất lớn. */
export const MAX_MODEL_CELLS = 400_000

/** Date (SheetJS tạo theo giờ máy) → số serial ngày của Excel (hệ 1900). */
export function dateToSerial(d: Date): number {
  const utc = Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes(), d.getSeconds())
  const serial = utc / 86_400_000 + 25_569
  return Math.round(serial * 86_400) / 86_400
}

export function sheetToModel(name: string, ws: XLSX.WorkSheet): WbSheet {
  const ref = ws['!ref']
  const range = ref ? XLSX.utils.decode_range(ref) : { s: { r: 0, c: 0 }, e: { r: 0, c: 0 } }
  const cells: WbSheet['cells'] = {}
  for (const key of Object.keys(ws)) {
    if (key[0] === '!') continue
    const cell = ws[key] as XLSX.CellObject
    const { r, c } = XLSX.utils.decode_cell(key)
    const out: WbCell = {}
    if (cell.f) out.f = String(cell.f)
    if (cell.v !== undefined && cell.v !== null && cell.t !== 'z') {
      if (cell.v instanceof Date) {
        // Giữ ngày tháng là số serial kèm định dạng — lưu lại vẫn là ô ngày trong Excel.
        out.v = dateToSerial(cell.v)
        out.z = typeof cell.z === 'string' && !/General/i.test(cell.z) ? cell.z : 'dd/mm/yyyy'
      } else if (cell.t === 'e') out.v = cell.w ?? '#ERROR'
      else out.v = cell.v as string | number | boolean
    }
    if (out.z === undefined && typeof cell.z === 'string' && cell.t === 'n' && !/^General$/i.test(cell.z)) {
      out.z = cell.z
    }
    if (out.v === undefined && out.f === undefined) continue
    ;(cells[r] ??= {})[c] = out
  }
  const colWidths: Record<number, number> = {}
  ;(ws['!cols'] ?? []).forEach((col, i) => {
    const w = col?.wch ?? col?.width ?? (col?.wpx ? col.wpx / 7 : undefined)
    if (w) colWidths[i] = Math.round(w)
  })
  return {
    name,
    rowCount: range.e.r + 1,
    colCount: range.e.c + 1,
    cells,
    merges: (ws['!merges'] ?? []).map((m) => ({ r1: m.s.r, c1: m.s.c, r2: m.e.r, c2: m.e.c })),
    colWidths
  }
}

export function workbookToModel(wb: XLSX.WorkBook): WorkbookModel {
  let budget = MAX_MODEL_CELLS
  const sheets: WbSheet[] = []
  for (const name of wb.SheetNames) {
    const ws = wb.Sheets[name]
    const count = Object.keys(ws).filter((k) => k[0] !== '!').length
    if (count > budget) {
      throw new Error(
        `Bảng tính quá lớn để mở trong ứng dụng (hơn ${MAX_MODEL_CELLS.toLocaleString('vi-VN')} ô). Hãy mở bằng Excel.`
      )
    }
    budget -= count
    sheets.push(sheetToModel(name, ws))
  }
  return { sheets }
}

function modelCellToSheetCell(cell: WbCell): XLSX.CellObject | null {
  const f = cell.f ? String(cell.f).replace(/^=/, '') : ''
  const v = cell.v
  if (!f && (v === undefined || v === null || v === '')) return null
  const out: XLSX.CellObject = { t: 's' }
  if (typeof v === 'number') {
    out.t = 'n'
    out.v = v
  } else if (typeof v === 'boolean') {
    out.t = 'b'
    out.v = v
  } else if (v !== undefined && v !== null) {
    out.v = String(v)
  } else {
    out.t = 'n'
  }
  if (f) out.f = f
  if (cell.z && out.t === 'n') out.z = cell.z
  return out
}

export function modelToSheet(sheet: WbSheet): XLSX.WorkSheet {
  const ws: XLSX.WorkSheet = {}
  let maxR = 0
  let maxC = 0
  const formulaRefs: string[] = []
  for (const [rKey, row] of Object.entries(sheet.cells)) {
    const r = Number(rKey)
    for (const [cKey, cell] of Object.entries(row)) {
      const c = Number(cKey)
      const sc = modelCellToSheetCell(cell)
      if (!sc) continue
      const ref = XLSX.utils.encode_cell({ r, c })
      ws[ref] = sc
      if (sc.f && sc.v === undefined) formulaRefs.push(ref)
      maxR = Math.max(maxR, r)
      maxC = Math.max(maxC, c)
    }
  }
  ws['!ref'] = XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: maxR, c: maxC } })
  if (formulaRefs.length) fillFormulaValues(ws, formulaRefs)
  if (sheet.merges.length) {
    ws['!merges'] = sheet.merges.map((m) => ({ s: { r: m.r1, c: m.c1 }, e: { r: m.r2, c: m.c2 } }))
  }
  const widths = Object.entries(sheet.colWidths)
  if (widths.length) {
    const cols: XLSX.ColInfo[] = []
    for (const [i, w] of widths) cols[Number(i)] = { wch: w }
    ws['!cols'] = cols
  }
  return ws
}

/**
 * Lưu WorkbookModel vào tệp. Với tệp đã có: thay nội dung các sheet có trong model, giữ
 * nguyên các sheet khác và thuộc tính workbook; thứ tự sheet theo model.
 */
export function saveWorkbookModel(filePath: string, model: WorkbookModel): { mtimeMs: number } {
  if (!model?.sheets?.length) throw new Error('Bảng tính không có sheet nào để lưu.')
  const ext = extname(filePath).toLowerCase()
  if (ext === '.csv') {
    const ws = modelToSheet(model.sheets[0])
    writeFileSync(filePath, '﻿' + XLSX.utils.sheet_to_csv(ws), 'utf8')
    return { mtimeMs: statSync(filePath).mtimeMs }
  }
  if (ext !== '.xlsx' && ext !== '.xlsm') {
    throw new Error('Chỉ lưu trực tiếp được tệp .xlsx, .xlsm hoặc .csv — hãy lưu thành tệp .xlsx mới.')
  }
  let wb: XLSX.WorkBook
  if (existsSync(filePath)) {
    wb = XLSX.read(readFileSync(filePath), { type: 'buffer', cellFormula: true, cellNF: true, cellStyles: true, cellDates: true, bookVBA: ext === '.xlsm' })
  } else {
    wb = XLSX.utils.book_new()
  }
  const names: string[] = []
  for (const sheet of model.sheets) {
    const name = (sheet.name || `Sheet${names.length + 1}`).replace(/[\\/?*[\]:]/g, '-').slice(0, 31)
    wb.Sheets[name] = modelToSheet(sheet)
    names.push(name)
  }
  // Sheet có trong tệp nhưng đã bị xóa ở trình soạn thảo → bỏ.
  for (const old of wb.SheetNames) if (!names.includes(old)) delete wb.Sheets[old]
  wb.SheetNames = names
  if (wb.Workbook?.Sheets) {
    wb.Workbook.Sheets = names.map((n) => wb.Workbook!.Sheets!.find((s) => s.name === n) ?? { name: n })
  }
  const bookType = ext === '.xlsm' ? 'xlsm' : 'xlsx'
  writeFileSync(filePath, XLSX.write(wb, { type: 'buffer', bookType }) as Buffer)
  return { mtimeMs: statSync(filePath).mtimeMs }
}
