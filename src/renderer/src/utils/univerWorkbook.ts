/**
 * Chuyển đổi WorkbookModel (dữ liệu từ tiến trình chính) ↔ IWorkbookData của Univer.
 * Không import mã chạy của Univer — chỉ kiểu dữ liệu — để kiểm thử được bằng vitest.
 */
import type { IWorkbookData, IWorksheetData, ICellData, IStyleData } from '@univerjs/presets'
import type { OfficeCellBefore, WbCell, WbSheet, WorkbookModel } from '../../../shared/types'

export const AI_HIGHLIGHT_STYLE_PREFIX = 'egov-ai-hl'
const AI_BG = '#FDF0C2'
const AI_BORDER = '#F2C230'
/** Univer đo độ rộng cột bằng px; Excel bằng số ký tự (wch). */
const PX_PER_CHAR = 7
const PX_PADDING = 5
const DEFAULT_LOCALE = 'viVN'

export function colLetter(index: number): string {
  let n = index
  let label = ''
  while (n >= 0) {
    label = String.fromCharCode((n % 26) + 65) + label
    n = Math.floor(n / 26) - 1
  }
  return label
}

export function decodeRef(ref: string): { r: number; c: number } | null {
  const m = /^([A-Z]{1,3})(\d{1,7})$/.exec(ref.trim().toUpperCase())
  if (!m) return null
  let c = 0
  for (const ch of m[1]) c = c * 26 + (ch.charCodeAt(0) - 64)
  return { r: Number(m[2]) - 1, c: c - 1 }
}

export interface Highlight {
  sheet: string
  refs: string[]
}

function sheetId(i: number): string {
  return `sheet-${i + 1}`
}

/** Kiểu ô: tô sáng AI và/hoặc định dạng số. Gộp vào một id kiểu để Univer dùng lại. */
function styleKey(z: string | undefined, hl: boolean, styles: Record<string, IStyleData>): string | undefined {
  if (!z && !hl) return undefined
  const key = `${hl ? AI_HIGHLIGHT_STYLE_PREFIX : 'egov-fmt'}:${z ?? ''}`
  if (!styles[key]) {
    const s: IStyleData = {}
    if (z) s.n = { pattern: z }
    if (hl) {
      s.bg = { rgb: AI_BG }
      const side = { s: 1, cl: { rgb: AI_BORDER } }
      s.bd = { t: side, b: side, l: side, r: side } as IStyleData['bd']
    }
    styles[key] = s
  }
  return key
}

export function modelToUniver(
  model: WorkbookModel,
  opts: { id: string; name: string; highlights?: Highlight[] }
): IWorkbookData {
  const styles: Record<string, IStyleData> = {}
  const sheets: Record<string, Partial<IWorksheetData>> = {}
  const order: string[] = []

  model.sheets.forEach((sheet, i) => {
    const id = sheetId(i)
    order.push(id)
    const hlSet = new Set<string>()
    for (const h of opts.highlights ?? []) {
      if (h.sheet === sheet.name || (!h.sheet && i === 0)) {
        for (const ref of h.refs) hlSet.add(ref.toUpperCase())
      }
    }
    const cellData: Record<number, Record<number, ICellData>> = {}
    let maxR = sheet.rowCount - 1
    let maxC = sheet.colCount - 1
    for (const [rKey, row] of Object.entries(sheet.cells)) {
      const r = Number(rKey)
      for (const [cKey, cell] of Object.entries(row)) {
        const c = Number(cKey)
        const out: ICellData = {}
        if (cell.f) out.f = '=' + cell.f
        if (cell.v !== undefined) out.v = cell.v
        const s = styleKey(cell.z, hlSet.has(colLetter(c) + (r + 1)), styles)
        if (s) out.s = s
        ;(cellData[r] ??= {})[c] = out
      }
    }
    // Ô AI tô sáng nhưng đang trống (VD AI xóa giá trị) vẫn phải hiện màu.
    for (const ref of hlSet) {
      const pos = decodeRef(ref)
      if (!pos) continue
      const row = (cellData[pos.r] ??= {})
      if (!row[pos.c]) row[pos.c] = { s: styleKey(undefined, true, styles) }
      maxR = Math.max(maxR, pos.r)
      maxC = Math.max(maxC, pos.c)
    }
    const columnData: Record<number, { w: number }> = {}
    for (const [c, wch] of Object.entries(sheet.colWidths)) {
      columnData[Number(c)] = { w: Math.round(wch * PX_PER_CHAR + PX_PADDING) }
    }
    sheets[id] = {
      id,
      name: sheet.name,
      rowCount: Math.max(100, maxR + 50),
      columnCount: Math.max(20, maxC + 6),
      cellData,
      columnData,
      mergeData: sheet.merges.map((m) => ({
        startRow: m.r1,
        endRow: m.r2,
        startColumn: m.c1,
        endColumn: m.c2
      }))
    }
  })

  return {
    id: opts.id,
    name: opts.name,
    appVersion: '1.0.0',
    locale: DEFAULT_LOCALE as IWorkbookData['locale'],
    styles,
    sheetOrder: order,
    sheets
  }
}

function resolveStyle(data: IWorkbookData, s: ICellData['s']): IStyleData | null {
  if (!s) return null
  if (typeof s === 'string') return data.styles?.[s] ?? null
  return s
}

/** IWorkbookData (Univer) → WorkbookModel để lưu. Bỏ tô sáng AI, giữ định dạng số. */
export function univerToModel(data: IWorkbookData): WorkbookModel {
  const sheets: WbSheet[] = []
  for (const id of data.sheetOrder) {
    const ws = data.sheets[id]
    if (!ws) continue
    const cells: WbSheet['cells'] = {}
    let maxR = 0
    let maxC = 0
    for (const [rKey, row] of Object.entries(ws.cellData ?? {})) {
      const r = Number(rKey)
      for (const [cKey, rawCell] of Object.entries(row ?? {})) {
        const cell = rawCell as ICellData | null | undefined
        if (!cell) continue
        const c = Number(cKey)
        const out: WbCell = {}
        const f = typeof cell.f === 'string' ? cell.f.replace(/^=/, '').trim() : ''
        if (f) out.f = f
        let v = cell.v as unknown
        // Ô văn bản nhiều định dạng (rich text) lưu nội dung trong p.
        if ((v === undefined || v === null) && cell.p?.body?.dataStream) {
          v = cell.p.body.dataStream.replace(/\r\n$/, '').replace(/\r/g, '\n')
        }
        if (v !== undefined && v !== null && v !== '') out.v = v as string | number | boolean
        const pattern = resolveStyle(data, cell.s)?.n?.pattern
        if (pattern && typeof out.v === 'number') out.z = pattern
        if (out.v === undefined && out.f === undefined) continue
        ;(cells[r] ??= {})[c] = out
        maxR = Math.max(maxR, r)
        maxC = Math.max(maxC, c)
      }
    }
    const colWidths: Record<number, number> = {}
    for (const [c, col] of Object.entries(ws.columnData ?? {})) {
      if (col?.w) colWidths[Number(c)] = Math.max(2, Math.round((col.w - PX_PADDING) / PX_PER_CHAR))
    }
    sheets.push({
      name: ws.name ?? id,
      rowCount: maxR + 1,
      colCount: maxC + 1,
      cells,
      merges: (ws.mergeData ?? []).map((m) => ({ r1: m.startRow, c1: m.startColumn, r2: m.endRow, c2: m.endColumn })),
      colWidths
    })
  }
  return { sheets }
}

/** Trả các ô về giá trị trước khi AI ghi (nút Hoàn tác). */
export function applyBefore(model: WorkbookModel, sheetName: string, before: OfficeCellBefore[]): WorkbookModel {
  const sheets = model.sheets.map((s) => ({ ...s, cells: { ...s.cells } }))
  const sheet = sheets.find((s) => s.name === sheetName) ?? sheets[0]
  if (!sheet) return model
  for (const b of before) {
    const pos = decodeRef(b.ref)
    if (!pos) continue
    const row = { ...(sheet.cells[pos.r] ?? {}) }
    if (b.v === undefined && b.f === undefined) delete row[pos.c]
    else row[pos.c] = { ...(b.v !== undefined ? { v: b.v } : {}), ...(b.f ? { f: b.f } : {}) }
    sheet.cells[pos.r] = row
  }
  return { sheets }
}
