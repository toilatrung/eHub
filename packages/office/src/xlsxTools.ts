/**
 * Bộ công cụ bảng tính cho AI (đường nhẹ, dùng SheetJS có sẵn).
 *
 * Trước đây AI chỉ nhận đường dẫn tệp .xlsx và phải tự viết PowerShell giải nén XML để đọc
 * — chậm, hay lỗi, không tính được công thức và không ghi được Excel. Các hàm ở đây đọc theo
 * vùng (có giới hạn dòng), tổng hợp ngay trong ứng dụng và ghi ra BẢN SAO, không đụng tệp gốc.
 */
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'fs'
import { basename, dirname, extname, join } from 'path'
import * as XLSX from 'xlsx'
import { evaluateFormula, sheetLookup } from './formulaEval'
import type { OfficeCellBefore } from '@ehub/shared/types'

export const SPREADSHEET_EXTS = new Set(['.xlsx', '.xlsm', '.xls', '.xlsb', '.ods', '.csv'])
const WRITABLE_EXTS = new Set(['.xlsx', '.csv'])
export const MAX_SPREADSHEET_BYTES = 30 * 1024 * 1024
export const MAX_READ_ROWS = 200
const DEFAULT_READ_ROWS = 50
const MAX_CELL_CHARS = 200

// ---------------------------------------------------------------- loading & cache

interface CachedBook {
  mtimeMs: number
  size: number
  wb: XLSX.WorkBook
}

const bookCache = new Map<string, CachedBook>()
const BOOK_CACHE_LIMIT = 4

function cacheKey(p: string): string {
  return process.platform === 'win32' ? p.toLowerCase() : p
}

export function assertSpreadsheetPath(filePath: string): void {
  if (!filePath || typeof filePath !== 'string') throw new Error('Thiếu đường dẫn tệp bảng tính (path).')
  const ext = extname(filePath).toLowerCase()
  if (!SPREADSHEET_EXTS.has(ext)) {
    throw new Error(`Không phải tệp bảng tính (${ext || 'không có đuôi'}). Hỗ trợ: .xlsx, .xlsm, .xls, .xlsb, .ods, .csv.`)
  }
}

/** Đọc workbook (có bộ nhớ đệm theo thời điểm sửa tệp — gọi nhiều công cụ liên tiếp không phải đọc lại). */
export function loadWorkbook(filePath: string): XLSX.WorkBook {
  assertSpreadsheetPath(filePath)
  if (!existsSync(filePath)) throw new Error(`Không tìm thấy tệp: ${filePath}`)
  const st = statSync(filePath)
  if (st.size > MAX_SPREADSHEET_BYTES) {
    throw new Error(`Tệp lớn hơn ${MAX_SPREADSHEET_BYTES / 1024 / 1024}MB — hãy tách bớt dữ liệu hoặc lưu thành nhiều tệp.`)
  }
  const key = cacheKey(filePath)
  const hit = bookCache.get(key)
  if (hit && hit.mtimeMs === st.mtimeMs && hit.size === st.size) return hit.wb

  let wb: XLSX.WorkBook
  try {
    const buf = readFileSync(filePath)
    wb =
      extname(filePath).toLowerCase() === '.csv'
        ? XLSX.read(buf.toString('utf8').replace(/^\uFEFF/, ''), { type: 'string', cellDates: true })
        : XLSX.read(buf, { type: 'buffer', cellDates: true, cellFormula: true })
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    if (/EBUSY|EPERM|locked/i.test(msg)) {
      throw new Error('Tệp đang bị Excel khóa — hãy đóng tệp trong Excel rồi thử lại.')
    }
    if (/password|encrypt/i.test(msg)) {
      throw new Error('Tệp có mật khẩu bảo vệ — hãy gỡ mật khẩu rồi thử lại.')
    }
    throw new Error(`Không đọc được bảng tính: ${msg}`)
  }
  bookCache.set(key, { mtimeMs: st.mtimeMs, size: st.size, wb })
  while (bookCache.size > BOOK_CACHE_LIMIT) {
    const oldest = bookCache.keys().next().value
    if (oldest === undefined) break
    bookCache.delete(oldest)
  }
  return wb
}

export function clearWorkbookCache(): void {
  bookCache.clear()
}

function pickSheet(wb: XLSX.WorkBook, sheet?: unknown): { name: string; ws: XLSX.WorkSheet } {
  if (wb.SheetNames.length === 0) throw new Error('Bảng tính không có sheet nào.')
  let name = wb.SheetNames[0]
  if (typeof sheet === 'number' && Number.isInteger(sheet)) {
    const byIdx = wb.SheetNames[sheet - 1]
    if (!byIdx) throw new Error(`Không có sheet thứ ${sheet}. Các sheet: ${wb.SheetNames.join(', ')}`)
    name = byIdx
  } else if (typeof sheet === 'string' && sheet.trim()) {
    const wanted = sheet.trim().toLowerCase()
    const found = wb.SheetNames.find((n) => n.toLowerCase() === wanted)
    if (found) name = found
    else if (/^\d+$/.test(wanted) && wb.SheetNames[Number(wanted) - 1]) name = wb.SheetNames[Number(wanted) - 1]
    else throw new Error(`Không có sheet "${sheet}". Các sheet: ${wb.SheetNames.join(', ')}`)
  }
  return { name, ws: wb.Sheets[name] }
}

// ---------------------------------------------------------------- cell helpers

function cellAt(ws: XLSX.WorkSheet, r: number, c: number): XLSX.CellObject | undefined {
  return ws[XLSX.utils.encode_cell({ r, c })] as XLSX.CellObject | undefined
}

/** Giá trị hiển thị (đã định dạng như Excel) của một ô. */
export function cellDisplay(cell: XLSX.CellObject | undefined): string {
  if (!cell || cell.v === undefined || cell.v === null) return ''
  let s: string
  if (cell.w !== undefined) s = cell.w
  else if (cell.v instanceof Date) s = cell.v.toLocaleDateString('vi-VN')
  else s = String(cell.v)
  s = s.replace(/\r?\n/g, ' ').trim()
  return s.length > MAX_CELL_CHARS ? s.slice(0, MAX_CELL_CHARS) + '…' : s
}

/** Giá trị số của một ô (nhận cả chuỗi kiểu "1.234,5" hoặc "1,234.5"), không phải số → null. */
export function cellNumber(cell: XLSX.CellObject | undefined): number | null {
  if (!cell || cell.v === undefined || cell.v === null || cell.v === '') return null
  if (typeof cell.v === 'number') return Number.isFinite(cell.v) ? cell.v : null
  if (typeof cell.v === 'boolean') return null
  return parseLooseNumber(String(cell.v))
}

export function parseLooseNumber(raw: string): number | null {
  let s = raw.trim().replace(/\s/g, '')
  if (!s || !/^[-+]?[\d.,]+%?$/.test(s)) return null
  const pct = s.endsWith('%')
  if (pct) s = s.slice(0, -1)
  const lastDot = s.lastIndexOf('.')
  const lastComma = s.lastIndexOf(',')
  if (lastDot >= 0 && lastComma >= 0) {
    // Dấu xuất hiện sau cùng là dấu thập phân.
    if (lastComma > lastDot) s = s.replace(/\./g, '').replace(',', '.')
    else s = s.replace(/,/g, '')
  } else if (lastComma >= 0) {
    // "1,5" → 1.5 ; "1,234,567" → 1234567
    s = /^[-+]?\d{1,3}(,\d{3})+$/.test(s) ? s.replace(/,/g, '') : s.replace(',', '.')
  } else if (lastDot >= 0 && /^[-+]?\d{1,3}(\.\d{3})+$/.test(s)) {
    // "1.234.567" kiểu Việt Nam → 1234567 (một dấu chấm với đúng 3 chữ số vẫn hiểu là phần nghìn)
    s = s.replace(/\./g, '')
  }
  const n = Number(s)
  if (!Number.isFinite(n)) return null
  return pct ? n / 100 : n
}

function sheetRange(ws: XLSX.WorkSheet): XLSX.Range | null {
  const ref = ws['!ref']
  if (!ref) return null
  return XLSX.utils.decode_range(ref)
}

function rowIsEmpty(ws: XLSX.WorkSheet, r: number, range: XLSX.Range): boolean {
  for (let c = range.s.c; c <= range.e.c; c++) {
    if (cellDisplay(cellAt(ws, r, c)) !== '') return false
  }
  return true
}

/**
 * Đoán hàng tiêu đề: trong 15 hàng đầu, hàng đầu tiên có ≥ 2 ô chữ (không phải số) và
 * chiếm ít nhất một nửa số ô có dữ liệu của hàng đó. Bảng hành chính hay có vài dòng
 * tiêu đề cơ quan/tên biểu phía trên — các dòng đó thường chỉ có 1 ô nên bị bỏ qua.
 */
export function guessHeaderRow(ws: XLSX.WorkSheet): number | null {
  const range = sheetRange(ws)
  if (!range) return null
  const last = Math.min(range.e.r, range.s.r + 14)
  for (let r = range.s.r; r <= last; r++) {
    let filled = 0
    let texty = 0
    for (let c = range.s.c; c <= range.e.c; c++) {
      const cell = cellAt(ws, r, c)
      const d = cellDisplay(cell)
      if (!d) continue
      filled++
      if (cellNumber(cell) === null) texty++
    }
    if (texty >= 2 && texty * 2 >= filled) return r
  }
  return null
}

function headerLabels(ws: XLSX.WorkSheet, headerRow: number, range: XLSX.Range): string[] {
  const labels: string[] = []
  for (let c = range.s.c; c <= range.e.c; c++) {
    labels.push(cellDisplay(cellAt(ws, headerRow, c)))
  }
  return labels
}

/** Tìm cột theo chữ cái ("C"), số thứ tự (3) hoặc tên tiêu đề (không phân biệt hoa thường, dấu cách). */
export function resolveColumn(
  spec: unknown,
  labels: string[],
  startCol: number
): number {
  if (typeof spec === 'number' && Number.isInteger(spec) && spec >= 1) return spec - 1
  const raw = String(spec ?? '').trim()
  if (!raw) throw new Error('Thiếu tên cột.')
  const norm = (s: string): string => s.toLowerCase().replace(/\s+/g, ' ').trim()
  const wanted = norm(raw)
  const exact = labels.findIndex((l) => norm(l) === wanted)
  if (exact >= 0) return startCol + exact
  if (/^[A-Z]{1,3}$/i.test(raw)) return XLSX.utils.decode_col(raw.toUpperCase())
  if (/^\d{1,4}$/.test(raw) && Number(raw) >= 1) return Number(raw) - 1
  const partial = labels.findIndex((l) => norm(l).includes(wanted))
  if (partial >= 0) return startCol + partial
  const known = labels.filter(Boolean).map((l) => `"${l}"`).join(', ')
  throw new Error(`Không tìm thấy cột "${raw}". Các cột tiêu đề: ${known || '(không có)'}; có thể dùng chữ cái cột như "C".`)
}

function escapeMdCell(s: string): string {
  return s.replace(/\|/g, '\\|')
}

function formatTable(header: string[], rows: string[][]): string {
  const lines = [`| ${header.map(escapeMdCell).join(' | ')} |`, `|${header.map(() => '---').join('|')}|`]
  for (const r of rows) lines.push(`| ${r.map(escapeMdCell).join(' | ')} |`)
  return lines.join('\n')
}

function formatNumberVi(n: number): string {
  const rounded = Math.round(n * 10000) / 10000
  return rounded.toLocaleString('vi-VN', { maximumFractionDigits: 4 })
}

// ---------------------------------------------------------------- xlsx_inspect

export interface SheetSummary {
  name: string
  ref: string | null
  rowCount: number
  colCount: number
  headerRow: number | null
  headers: string[]
  formulaCount: number
  mergeCount: number
}

export function summarizeSheet(name: string, ws: XLSX.WorkSheet): SheetSummary {
  const range = sheetRange(ws)
  if (!range) {
    return { name, ref: null, rowCount: 0, colCount: 0, headerRow: null, headers: [], formulaCount: 0, mergeCount: 0 }
  }
  let formulaCount = 0
  for (const key of Object.keys(ws)) {
    if (key[0] === '!') continue
    if ((ws[key] as XLSX.CellObject).f) formulaCount++
  }
  const headerRow = guessHeaderRow(ws)
  return {
    name,
    ref: ws['!ref'] ?? null,
    rowCount: range.e.r - range.s.r + 1,
    colCount: range.e.c - range.s.c + 1,
    headerRow: headerRow === null ? null : headerRow + 1,
    headers: headerRow === null ? [] : headerLabels(ws, headerRow, range).filter(Boolean),
    formulaCount,
    mergeCount: (ws['!merges'] ?? []).length
  }
}

export function inspectWorkbook(filePath: string, previewRows = 5): string {
  const wb = loadWorkbook(filePath)
  const parts: string[] = [`Tệp: ${basename(filePath)} — ${wb.SheetNames.length} sheet`]
  for (const name of wb.SheetNames) {
    const ws = wb.Sheets[name]
    const s = summarizeSheet(name, ws)
    if (!s.ref) {
      parts.push(`\n## Sheet "${name}": trống`)
      continue
    }
    const extra = [
      s.formulaCount ? `${s.formulaCount} ô công thức (giá trị là kết quả đã lưu lần cuối)` : 'không có công thức',
      s.mergeCount ? `${s.mergeCount} vùng gộp ô` : ''
    ].filter(Boolean)
    parts.push(
      `\n## Sheet "${name}": vùng ${s.ref}, ${s.rowCount} hàng × ${s.colCount} cột; ${extra.join('; ')}`
    )
    if (s.headerRow) parts.push(`Hàng tiêu đề (đoán): ${s.headerRow} — ${s.headers.map((h) => `"${h}"`).join(', ')}`)
    const range = sheetRange(ws)!
    const startR = s.headerRow ? s.headerRow - 1 : range.s.r
    const endR = Math.min(range.e.r, startR + previewRows)
    parts.push(readRangeTable(ws, { s: { r: startR, c: range.s.c }, e: { r: endR, c: range.e.c } }))
  }
  parts.push(
    '\nDùng xlsx_read_range để đọc tiếp theo vùng, xlsx_query để lọc/nhóm/tính tổng (không cần tự cộng).'
  )
  return parts.join('\n')
}

// ---------------------------------------------------------------- xlsx_read_range

function readRangeTable(ws: XLSX.WorkSheet, range: XLSX.Range): string {
  const header = ['Hàng']
  for (let c = range.s.c; c <= range.e.c; c++) header.push(XLSX.utils.encode_col(c))
  const rows: string[][] = []
  for (let r = range.s.r; r <= range.e.r; r++) {
    const row = [String(r + 1)]
    for (let c = range.s.c; c <= range.e.c; c++) row.push(cellDisplay(cellAt(ws, r, c)))
    rows.push(row)
  }
  return formatTable(header, rows)
}

export interface ReadRangeArgs {
  path: string
  sheet?: string | number
  range?: string
  offset?: number
  limit?: number
  showFormulas?: boolean
}

export function readRange(args: ReadRangeArgs): string {
  const wb = loadWorkbook(args.path)
  const { name, ws } = pickSheet(wb, args.sheet)
  const full = sheetRange(ws)
  if (!full) return `Sheet "${name}" trống.`

  let target: XLSX.Range
  if (args.range && String(args.range).trim()) {
    const raw = String(args.range).trim().toUpperCase()
    // Cho phép "A:D" (cả cột) và "5:20" (cả hàng).
    if (/^[A-Z]+:[A-Z]+$/.test(raw)) {
      const [a, b] = raw.split(':')
      target = { s: { r: full.s.r, c: XLSX.utils.decode_col(a) }, e: { r: full.e.r, c: XLSX.utils.decode_col(b) } }
    } else if (/^\d+:\d+$/.test(raw)) {
      const [a, b] = raw.split(':').map(Number)
      target = { s: { r: a - 1, c: full.s.c }, e: { r: b - 1, c: full.e.c } }
    } else {
      target = XLSX.utils.decode_range(raw)
    }
  } else {
    target = { s: { ...full.s }, e: { ...full.e } }
  }
  target.e.r = Math.min(target.e.r, full.e.r)
  target.e.c = Math.min(target.e.c, full.e.c)

  const offset = Math.max(0, Math.floor(Number(args.offset ?? 0)) || 0)
  const limit = Math.min(MAX_READ_ROWS, Math.max(1, Math.floor(Number(args.limit ?? DEFAULT_READ_ROWS)) || DEFAULT_READ_ROWS))
  const startR = target.s.r + offset
  if (startR > target.e.r) return `Đã hết dữ liệu (vùng ${XLSX.utils.encode_range(target)} có ${target.e.r - target.s.r + 1} hàng).`
  const endR = Math.min(target.e.r, startR + limit - 1)
  const slice: XLSX.Range = { s: { r: startR, c: target.s.c }, e: { r: endR, c: target.e.c } }

  let table = readRangeTable(ws, slice)
  if (args.showFormulas) {
    const formulas: string[] = []
    for (let r = slice.s.r; r <= slice.e.r; r++) {
      for (let c = slice.s.c; c <= slice.e.c; c++) {
        const cell = cellAt(ws, r, c)
        if (cell?.f) formulas.push(`${XLSX.utils.encode_cell({ r, c })}: =${cell.f}`)
      }
    }
    if (formulas.length) table += `\n\nCông thức:\n${formulas.slice(0, 200).join('\n')}`
  }
  const remaining = target.e.r - endR
  const tail =
    remaining > 0
      ? `\n\nCòn ${remaining} hàng nữa — gọi lại với offset=${offset + (endR - startR + 1)}.`
      : ''
  return `Sheet "${name}", vùng ${XLSX.utils.encode_range(slice)}:\n${table}${tail}`
}

// ---------------------------------------------------------------- xlsx_query

type FilterOp = '=' | '!=' | '>' | '>=' | '<' | '<=' | 'contains' | 'not_contains' | 'empty' | 'not_empty'
type AggFn = 'sum' | 'count' | 'avg' | 'min' | 'max' | 'count_distinct'

export interface QueryArgs {
  path: string
  sheet?: string | number
  headerRow?: number
  filters?: Array<{ column: string | number; op?: FilterOp; value?: unknown }>
  groupBy?: Array<string | number> | string
  aggregates?: Array<{ column?: string | number; fn: AggFn; as?: string }>
  columns?: Array<string | number>
  sortBy?: string
  sortDesc?: boolean
  limit?: number
}

function normText(s: string): string {
  return s.toLowerCase().normalize('NFC').trim()
}

function matchFilter(cell: XLSX.CellObject | undefined, op: FilterOp, value: unknown): boolean {
  const disp = cellDisplay(cell)
  switch (op) {
    case 'empty':
      return disp === ''
    case 'not_empty':
      return disp !== ''
    case 'contains':
      return normText(disp).includes(normText(String(value ?? '')))
    case 'not_contains':
      return !normText(disp).includes(normText(String(value ?? '')))
    default: {
      const num = cellNumber(cell)
      const target = typeof value === 'number' ? value : parseLooseNumber(String(value ?? ''))
      if (num !== null && target !== null) {
        if (op === '=') return num === target
        if (op === '!=') return num !== target
        if (op === '>') return num > target
        if (op === '>=') return num >= target
        if (op === '<') return num < target
        if (op === '<=') return num <= target
      }
      const a = normText(disp)
      const b = normText(String(value ?? ''))
      if (op === '=') return a === b
      if (op === '!=') return a !== b
      if (op === '>') return a > b
      if (op === '>=') return a >= b
      if (op === '<') return a < b
      if (op === '<=') return a <= b
      return false
    }
  }
}

/** Hàng "Tổng cộng/Cộng/Tổng số" ở cuối bảng — loại khỏi phép tính để không cộng hai lần. */
function isTotalRow(ws: XLSX.WorkSheet, r: number, range: XLSX.Range): boolean {
  for (let c = range.s.c; c <= Math.min(range.e.c, range.s.c + 3); c++) {
    const d = normText(cellDisplay(cellAt(ws, r, c)))
    if (/^(tổng cộng|tổng số|tổng|cộng|total)\b/.test(d)) return true
  }
  return false
}

export function queryWorkbook(args: QueryArgs): string {
  const wb = loadWorkbook(args.path)
  const { name, ws } = pickSheet(wb, args.sheet)
  const range = sheetRange(ws)
  if (!range) return `Sheet "${name}" trống.`

  const headerR =
    typeof args.headerRow === 'number' && args.headerRow >= 1 ? args.headerRow - 1 : guessHeaderRow(ws)
  if (headerR === null) {
    throw new Error('Không xác định được hàng tiêu đề — hãy truyền headerRow (số thứ tự hàng tiêu đề).')
  }
  const labels = headerLabels(ws, headerR, range)
  const col = (spec: unknown): number => resolveColumn(spec, labels, range.s.c)
  const colName = (c: number): string => labels[c - range.s.c] || XLSX.utils.encode_col(c)

  const filters = (args.filters ?? []).map((f) => ({ c: col(f.column), op: (f.op ?? '=') as FilterOp, value: f.value }))
  const groupSpecs = Array.isArray(args.groupBy) ? args.groupBy : args.groupBy ? [args.groupBy] : []
  const groupCols = groupSpecs.map(col)
  const aggs = (args.aggregates ?? []).map((a) => {
    const fn = a.fn
    if (!['sum', 'count', 'avg', 'min', 'max', 'count_distinct'].includes(fn)) {
      throw new Error(`Phép tính không hỗ trợ: ${fn}. Dùng sum, count, avg, min, max, count_distinct.`)
    }
    const c = a.column === undefined || a.column === '' ? null : col(a.column)
    if (c === null && fn !== 'count') throw new Error(`Phép ${fn} cần chỉ rõ cột.`)
    const label = a.as || (c === null ? 'Số dòng' : `${fn}(${colName(c)})`)
    return { fn, c, label }
  })

  // Hàng dữ liệu: sau tiêu đề, bỏ hàng trống và hàng tổng cộng.
  const dataRows: number[] = []
  let skippedTotals = 0
  for (let r = headerR + 1; r <= range.e.r; r++) {
    if (rowIsEmpty(ws, r, range)) continue
    if (isTotalRow(ws, r, range)) {
      skippedTotals++
      continue
    }
    if (filters.every((f) => matchFilter(cellAt(ws, r, f.c), f.op, f.value))) dataRows.push(r)
  }
  const limit = Math.min(MAX_READ_ROWS, Math.max(1, Math.floor(Number(args.limit ?? MAX_READ_ROWS)) || MAX_READ_ROWS))
  const notes: string[] = [`Sheet "${name}", tiêu đề ở hàng ${headerR + 1}; ${dataRows.length} dòng dữ liệu khớp điều kiện.`]
  if (skippedTotals) notes.push(`Đã bỏ qua ${skippedTotals} dòng tổng cộng có sẵn trong bảng.`)

  // Không có phép tính → trả các dòng khớp (lọc dữ liệu).
  if (aggs.length === 0 && groupCols.length === 0) {
    const showCols = (args.columns ?? []).length
      ? (args.columns ?? []).map(col)
      : Array.from({ length: range.e.c - range.s.c + 1 }, (_, i) => range.s.c + i)
    let rows = dataRows
    if (args.sortBy) {
      const sc = col(args.sortBy)
      rows = [...rows].sort((a, b) => compareCells(cellAt(ws, a, sc), cellAt(ws, b, sc)) * (args.sortDesc ? -1 : 1))
    }
    const shown = rows.slice(0, limit)
    const table = formatTable(
      ['Hàng', ...showCols.map(colName)],
      shown.map((r) => [String(r + 1), ...showCols.map((c) => cellDisplay(cellAt(ws, r, c)))])
    )
    if (rows.length > shown.length) notes.push(`Chỉ hiện ${shown.length}/${rows.length} dòng đầu.`)
    return `${notes.join(' ')}\n${table}`
  }

  const effectiveAggs = aggs.length ? aggs : [{ fn: 'count' as AggFn, c: null, label: 'Số dòng' }]
  interface Acc { sum: number; n: number; min: number; max: number; distinct: Set<string>; rows: number }
  const groups = new Map<string, { keys: string[]; accs: Acc[] }>()
  let nonNumeric = 0
  for (const r of dataRows) {
    const keys = groupCols.map((c) => cellDisplay(cellAt(ws, r, c)) || '(trống)')
    const k = JSON.stringify(keys)
    let g = groups.get(k)
    if (!g) {
      g = {
        keys,
        accs: effectiveAggs.map(() => ({ sum: 0, n: 0, min: Infinity, max: -Infinity, distinct: new Set<string>(), rows: 0 }))
      }
      groups.set(k, g)
    }
    effectiveAggs.forEach((a, i) => {
      const acc = g!.accs[i]
      acc.rows++
      if (a.c === null) return
      const cell = cellAt(ws, r, a.c)
      if (a.fn === 'count_distinct') {
        const d = cellDisplay(cell)
        if (d) acc.distinct.add(d)
        return
      }
      if (a.fn === 'count') {
        if (cellDisplay(cell)) acc.n++
        return
      }
      const v = cellNumber(cell)
      if (v === null) {
        if (cellDisplay(cell)) nonNumeric++
        return
      }
      acc.sum += v
      acc.n++
      acc.min = Math.min(acc.min, v)
      acc.max = Math.max(acc.max, v)
    })
  }

  const resultOf = (a: (typeof effectiveAggs)[number], acc: Acc): number | null => {
    switch (a.fn) {
      case 'count':
        return a.c === null ? acc.rows : acc.n
      case 'count_distinct':
        return acc.distinct.size
      case 'sum':
        return acc.sum
      case 'avg':
        return acc.n ? acc.sum / acc.n : null
      case 'min':
        return acc.n ? acc.min : null
      case 'max':
        return acc.n ? acc.max : null
    }
  }

  let out = [...groups.values()].map((g) => ({ keys: g.keys, vals: effectiveAggs.map((a, i) => resultOf(a, g.accs[i])) }))
  if (args.sortBy) {
    const idx = effectiveAggs.findIndex((a) => a.label === args.sortBy)
    const gi = groupCols.findIndex((c) => normText(colName(c)) === normText(String(args.sortBy)))
    out.sort((x, y) => {
      const d =
        idx >= 0
          ? (x.vals[idx] ?? -Infinity) - (y.vals[idx] ?? -Infinity)
          : gi >= 0
            ? x.keys[gi].localeCompare(y.keys[gi], 'vi', { numeric: true })
            : 0
      return args.sortDesc ? -d : d
    })
  }
  const totalGroups = out.length
  out = out.slice(0, limit)
  const header = [...groupCols.map(colName), ...effectiveAggs.map((a) => a.label)]
  const rows = out.map((o) => [...o.keys, ...o.vals.map((v) => (v === null ? '' : formatNumberVi(v)))])
  if (groupCols.length && totalGroups > 1) {
    // Dòng tổng chung cho các phép cộng/đếm.
    const grand = effectiveAggs.map((a, i) => {
      if (a.fn === 'sum' || a.fn === 'count') {
        return formatNumberVi(out.reduce((s, o) => s + (o.vals[i] ?? 0), 0))
      }
      return ''
    })
    rows.push([...groupCols.map((_, i) => (i === 0 ? 'TỔNG CỘNG' : '')), ...grand])
  }
  if (totalGroups > out.length) notes.push(`Chỉ hiện ${out.length}/${totalGroups} nhóm.`)
  if (nonNumeric) notes.push(`${nonNumeric} ô không phải số bị bỏ qua khi tính.`)
  return `${notes.join(' ')}\n${formatTable(header, rows)}`
}

function compareCells(a: XLSX.CellObject | undefined, b: XLSX.CellObject | undefined): number {
  const na = cellNumber(a)
  const nb = cellNumber(b)
  if (na !== null && nb !== null) return na - nb
  return cellDisplay(a).localeCompare(cellDisplay(b), 'vi', { numeric: true })
}

// ---------------------------------------------------------------- writing

/** Tên bản sao mặc định cạnh tệp gốc: "so-lieu.xlsx" → "so-lieu-AI.xlsx". */
export function defaultAiCopyPath(sourcePath: string): string {
  const ext = extname(sourcePath)
  const base = basename(sourcePath, ext).replace(/-AI$/i, '')
  const outExt = WRITABLE_EXTS.has(ext.toLowerCase()) ? ext : '.xlsx'
  return join(dirname(sourcePath), `${base}-AI${outExt}`)
}

function isAiCopy(p: string): boolean {
  return /-AI\.(xlsx|csv)$/i.test(basename(p))
}

function samePath(a: string, b: string): boolean {
  return cacheKey(a) === cacheKey(b)
}

/**
 * Chỉ cho ghi vào tệp mới hoặc tệp bản sao "-AI" do chính AI tạo — tệp gốc của cán bộ
 * không bao giờ bị ghi đè.
 */
export function assertWritableTarget(target: string, sourcePath?: string): void {
  const ext = extname(target).toLowerCase()
  if (!WRITABLE_EXTS.has(ext)) throw new Error('Chỉ ghi được tệp .xlsx hoặc .csv.')
  if (sourcePath && samePath(target, sourcePath) && !isAiCopy(sourcePath)) {
    throw new Error('Không ghi đè tệp gốc. Bỏ trống outputPath để ghi ra bản sao "-AI" cạnh tệp gốc.')
  }
  if (existsSync(target) && !isAiCopy(target)) {
    throw new Error(`Tệp ${basename(target)} đã tồn tại — chọn tên khác (ứng dụng chỉ ghi đè các tệp có đuôi "-AI").`)
  }
}

export interface CellWrite {
  ref: string
  value?: string | number | boolean | null
  formula?: string
}

function toCell(w: CellWrite): XLSX.CellObject {
  if (w.formula && String(w.formula).trim()) {
    return { t: 'n', f: String(w.formula).trim().replace(/^=/, '') } as XLSX.CellObject
  }
  const v = w.value
  if (v === null || v === undefined || v === '') return { t: 's', v: '' }
  if (typeof v === 'number') return { t: 'n', v }
  if (typeof v === 'boolean') return { t: 'b', v }
  const s = String(v)
  if (s.startsWith('=') && s.length > 1) return { t: 'n', f: s.slice(1) } as XLSX.CellObject
  // Tham số MCP đều là chuỗi: "1234", "-12.5" → số; giữ nguyên mã có số 0 đầu như "001".
  if (/^-?(0|[1-9]\d{0,14})(\.\d+)?$/.test(s.trim())) return { t: 'n', v: Number(s.trim()) }
  return { t: 's', v: s }
}

function extendRef(ws: XLSX.WorkSheet, r: number, c: number): void {
  const range = sheetRange(ws) ?? { s: { r, c }, e: { r, c } }
  range.s.r = Math.min(range.s.r, r)
  range.s.c = Math.min(range.s.c, c)
  range.e.r = Math.max(range.e.r, r)
  range.e.c = Math.max(range.e.c, c)
  ws['!ref'] = XLSX.utils.encode_range(range)
}

/**
 * Tính sẵn giá trị cho các ô công thức vừa ghi (2 lượt để công thức tham chiếu nhau vẫn ra số).
 * Trả về số ô không tính được — các ô này để Excel tự tính khi mở tệp.
 */
export function fillFormulaValues(ws: XLSX.WorkSheet, refs: string[]): number {
  const formulaRefs = refs.filter((r) => (ws[r] as XLSX.CellObject | undefined)?.f)
  const lookup = sheetLookup(ws)
  let failed = 0
  for (let pass = 0; pass < 2; pass++) {
    failed = 0
    for (const ref of formulaRefs) {
      const cell = ws[ref] as XLSX.CellObject
      const v = evaluateFormula(String(cell.f), lookup)
      if (v === null) {
        failed++
        delete cell.v
        cell.t = 'n'
        continue
      }
      cell.v = v
      cell.t = typeof v === 'number' ? 'n' : typeof v === 'boolean' ? 'b' : 's'
      delete cell.w
    }
  }
  return failed
}

function writeBook(wb: XLSX.WorkBook, target: string): void {
  const dir = dirname(target)
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true })
  if (extname(target).toLowerCase() === '.csv') {
    writeFileSync(target, '\uFEFF' + XLSX.utils.sheet_to_csv(wb.Sheets[wb.SheetNames[0]]), 'utf8')
  } else {
    // Đánh dấu tính lại toàn bộ công thức khi mở bằng Excel.
    wb.Workbook = { ...(wb.Workbook ?? {}), CalcPr: { fullCalcOnLoad: true } } as XLSX.WorkBook['Workbook']
    writeFileSync(target, XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer)
  }
  bookCache.delete(cacheKey(target))
}

export interface WriteCellsArgs {
  path: string
  sheet?: string | number
  cells: CellWrite[]
  outputPath?: string
}

export interface WriteResult {
  text: string
  outputPath: string
  changedRefs: string[]
  sheet?: string
  /** Giá trị trước khi ghi, để giao diện hoàn tác. */
  before?: OfficeCellBefore[]
  createdNew?: boolean
}

export function writeCells(args: WriteCellsArgs): WriteResult {
  if (!Array.isArray(args.cells) || args.cells.length === 0) throw new Error('Danh sách cells đang rỗng.')
  if (args.cells.length > 5000) throw new Error('Tối đa 5.000 ô mỗi lần ghi.')
  const source = args.path
  // Nếu đang sửa tiếp bản "-AI" thì ghi đè chính nó; còn lại ghi ra bản sao.
  const target = args.outputPath && String(args.outputPath).trim()
    ? String(args.outputPath).trim()
    : isAiCopy(source)
      ? source
      : defaultAiCopyPath(source)
  assertWritableTarget(target, source)

  // Bản "-AI" đã có (từ lần ghi trước) thì sửa tiếp trên nó, không tạo lại từ tệp gốc
  // — tránh mất các thay đổi AI đã ghi trước đó.
  const continueCopy = !samePath(target, source) && existsSync(target) && isAiCopy(target)
  const createdNew = !existsSync(target)
  const wbSrc = loadWorkbook(continueCopy ? target : source)
  // Sao chép sâu để không làm hỏng bản trong bộ nhớ đệm của tệp gốc.
  const wb = XLSX.read(XLSX.write(wbSrc, { type: 'buffer', bookType: 'xlsx' }), {
    type: 'buffer',
    cellDates: true,
    cellFormula: true
  })
  let sheetName: string
  if (typeof args.sheet === 'string' && args.sheet.trim() && !wb.SheetNames.some((n) => n.toLowerCase() === args.sheet!.toString().trim().toLowerCase())) {
    sheetName = args.sheet.trim().slice(0, 31)
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([]), sheetName)
  } else {
    sheetName = pickSheet(wb, args.sheet).name
  }
  const ws = wb.Sheets[sheetName]
  const changed: string[] = []
  const before: OfficeCellBefore[] = []
  let formulas = 0
  for (const w of args.cells) {
    const ref = String(w?.ref ?? '').trim().toUpperCase()
    if (!/^[A-Z]{1,3}\d{1,7}$/.test(ref)) throw new Error(`Địa chỉ ô không hợp lệ: "${w?.ref}" (ví dụ đúng: "H2").`)
    const { r, c } = XLSX.utils.decode_cell(ref)
    if (!before.some((b) => b.ref === ref)) {
      const old = ws[ref] as XLSX.CellObject | undefined
      const entry: OfficeCellBefore = { ref }
      if (old?.f) entry.f = String(old.f)
      if (old && old.v !== undefined && old.v !== null && old.t !== 'z' && old.t !== 'e') {
        entry.v = old.v instanceof Date ? (old.w ?? old.v.toISOString()) : (old.v as string | number | boolean)
      }
      before.push(entry)
    }
    const cell = toCell(w)
    if (cell.f) formulas++
    ws[ref] = cell
    extendRef(ws, r, c)
    changed.push(ref)
  }
  const uncomputed = fillFormulaValues(ws, changed)
  writeBook(wb, target)
  const notes = [
    `Đã ghi ${changed.length} ô vào sheet "${sheetName}" của ${basename(target)} (tệp gốc giữ nguyên).`,
    formulas ? `${formulas - uncomputed}/${formulas} ô công thức đã tính sẵn giá trị${uncomputed ? '; số còn lại Excel sẽ tính khi mở tệp' : ''}.` : '',
    'Lưu ý: bản sao giữ dữ liệu và công thức; một số định dạng màu/kẻ khung của tệp gốc có thể không được giữ.'
  ].filter(Boolean)
  return {
    text: `${notes.join(' ')}\nĐường dẫn: ${target}`,
    outputPath: target,
    changedRefs: changed,
    sheet: sheetName,
    before,
    createdNew
  }
}

export interface CreateArgs {
  path: string
  sheets: Array<{ name?: string; rows: unknown[][]; columnWidths?: number[] }>
}

export function createWorkbook(args: CreateArgs): WriteResult {
  const target = String(args.path ?? '').trim()
  if (!target) throw new Error('Thiếu đường dẫn tệp cần tạo (path).')
  assertWritableTarget(target)
  if (!Array.isArray(args.sheets) || args.sheets.length === 0) throw new Error('Cần ít nhất một sheet.')
  const wb = XLSX.utils.book_new()
  const used = new Set<string>()
  let cellCount = 0
  args.sheets.forEach((s, i) => {
    const rows = Array.isArray(s.rows) ? s.rows.map((r) => (Array.isArray(r) ? r : [r])) : []
    const ws = XLSX.utils.aoa_to_sheet([])
    const refs: string[] = []
    rows.forEach((row, r) =>
      row.forEach((v, c) => {
        if (v === null || v === undefined || v === '') return
        const ref = XLSX.utils.encode_cell({ r, c })
        ws[ref] = toCell(typeof v === 'object' ? { ref, ...(v as object) } : { ref, value: v as string | number | boolean })
        extendRef(ws, r, c)
        refs.push(ref)
        cellCount++
      })
    )
    fillFormulaValues(ws, refs)
    const widths = s.columnWidths ?? autoWidths(rows)
    ws['!cols'] = widths.map((w) => ({ wch: Math.max(4, Math.min(80, Number(w) || 10)) }))
    let name = (s.name || `Sheet${i + 1}`).replace(/[\\/?*[\]:]/g, '-').slice(0, 31)
    while (used.has(name.toLowerCase())) name = `${name.slice(0, 28)}-${i + 1}`
    used.add(name.toLowerCase())
    XLSX.utils.book_append_sheet(wb, ws, name)
  })
  writeBook(wb, target)
  return {
    text: `Đã tạo ${basename(target)} (${wb.SheetNames.length} sheet, ${cellCount} ô).\nĐường dẫn: ${target}`,
    outputPath: target,
    changedRefs: []
  }
}

function autoWidths(rows: unknown[][]): number[] {
  const widths: number[] = []
  for (const row of rows.slice(0, 200)) {
    row.forEach((v, c) => {
      const len = String(v ?? '').length
      widths[c] = Math.max(widths[c] ?? 6, Math.min(60, len + 2))
    })
  }
  return widths
}

// ---------------------------------------------------------------- prompt hint

/**
 * Tóm tắt ngắn cấu trúc các tệp bảng tính đính kèm để gửi kèm prompt — AI biết ngay có
 * những sheet/cột nào mà không phải tự mở tệp.
 */
export function describeSpreadsheetAttachments(paths: string[]): string | null {
  const sheetsInfo: string[] = []
  for (const p of paths) {
    if (!SPREADSHEET_EXTS.has(extname(p).toLowerCase())) continue
    try {
      const wb = loadWorkbook(p)
      const sheets = wb.SheetNames.slice(0, 8).map((n) => {
        const s = summarizeSheet(n, wb.Sheets[n])
        if (!s.ref) return `"${n}" (trống)`
        const head = s.headers.length ? `; cột: ${s.headers.slice(0, 15).join(', ')}` : ''
        return `"${n}" ${s.ref}, ${s.rowCount} hàng${s.headerRow ? `, tiêu đề hàng ${s.headerRow}` : ''}${head}`
      })
      const more = wb.SheetNames.length > 8 ? `; và ${wb.SheetNames.length - 8} sheet khác` : ''
      sheetsInfo.push(`- ${basename(p)}: ${sheets.join(' | ')}${more}`)
    } catch (err) {
      sheetsInfo.push(`- ${basename(p)}: không đọc được (${err instanceof Error ? err.message : String(err)})`)
    }
  }
  if (sheetsInfo.length === 0) return null
  return (
    '[Bảng tính đính kèm (ứng dụng đã đọc sẵn cấu trúc):\n' +
    sheetsInfo.join('\n') +
    '\nĐể đọc/tính/ghi bảng tính, DÙNG công cụ MCP `xlsx_inspect`, `xlsx_read_range`, `xlsx_query` (lọc, nhóm, tổng, đếm, trung bình), `xlsx_write_cells`, `xlsx_create` của máy chủ MCP desktop của ứng dụng — gọi thẳng theo tham số, không cần đọc schema. ' +
    'KHÔNG tự viết PowerShell/Python để giải nén hay đọc XML của tệp .xlsx, KHÔNG tự cộng số liệu bằng tay — dùng xlsx_query để có số chính xác.]'
  )
}
