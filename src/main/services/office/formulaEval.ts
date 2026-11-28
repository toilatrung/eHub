/**
 * Bộ tính công thức tối giản cho các công thức AI hay ghi (tỷ lệ, tổng, trung bình…) để lưu
 * kèm giá trị đã tính vào tệp. Không tính được (hàm lạ, tham chiếu sheet khác…) → trả null
 * và để Excel tự tính khi mở. Bộ tính đầy đủ sẽ do GenOffice (IronCalc) đảm nhận.
 *
 * Hỗ trợ: số, ô (A1, $A$1), vùng (A1:B9), + - * / ^, %, ngoặc, so sánh (= <> < <= > >=),
 * SUM, AVERAGE, MIN, MAX, COUNT, COUNTA, ROUND, ROUNDUP, ROUNDDOWN, ABS, IF, IFERROR.
 */
import * as XLSX from 'xlsx'

type Val = number | string | boolean | null
type Arg = Val | Val[]

class FormulaError extends Error {}

interface Tok {
  t: 'num' | 'str' | 'ref' | 'range' | 'fn' | 'op' | '(' | ')' | ','
  v: string
}

function tokenize(src: string): Tok[] {
  const out: Tok[] = []
  let i = 0
  while (i < src.length) {
    const ch = src[i]
    if (/\s/.test(ch)) {
      i++
      continue
    }
    const rest = src.slice(i)
    let m: RegExpMatchArray | null
    if ((m = rest.match(/^\d+(\.\d+)?([eE][-+]?\d+)?/))) {
      out.push({ t: 'num', v: m[0] })
    } else if ((m = rest.match(/^"((?:[^"]|"")*)"/))) {
      out.push({ t: 'str', v: m[1].replace(/""/g, '"') })
    } else if ((m = rest.match(/^\$?[A-Za-z]{1,3}\$?\d+:\$?[A-Za-z]{1,3}\$?\d+/))) {
      out.push({ t: 'range', v: m[0].replace(/\$/g, '').toUpperCase() })
    } else if ((m = rest.match(/^[A-Za-z][A-Za-z0-9.]*(?=\s*\()/))) {
      out.push({ t: 'fn', v: m[0].toUpperCase() })
    } else if ((m = rest.match(/^\$?[A-Za-z]{1,3}\$?\d+/))) {
      out.push({ t: 'ref', v: m[0].replace(/\$/g, '').toUpperCase() })
    } else if ((m = rest.match(/^(<>|<=|>=|[-+*/^%=<>&])/))) {
      out.push({ t: 'op', v: m[0] })
    } else if (ch === '(' || ch === ')' || ch === ',' || ch === ';') {
      out.push({ t: ch === ';' ? ',' : (ch as '(' | ')' | ','), v: ch })
    } else {
      throw new FormulaError(`Ký tự không hỗ trợ: ${ch}`)
    }
    i += m ? m[0].length : 1
  }
  return out
}

function toNum(v: Val): number {
  if (v === null || v === '') return 0
  if (typeof v === 'number') return v
  if (typeof v === 'boolean') return v ? 1 : 0
  const n = Number(v)
  if (!Number.isFinite(n)) throw new FormulaError('#VALUE!')
  return n
}

function flatten(args: Arg[]): Val[] {
  const out: Val[] = []
  for (const a of args) {
    if (Array.isArray(a)) out.push(...a)
    else out.push(a)
  }
  return out
}

function numbersOf(args: Arg[]): number[] {
  // Như Excel: trong vùng chỉ lấy ô số; đối số trực tiếp thì ép kiểu.
  const out: number[] = []
  for (const a of args) {
    if (Array.isArray(a)) {
      for (const v of a) if (typeof v === 'number') out.push(v)
    } else out.push(toNum(a))
  }
  return out
}

function roundTo(n: number, digits: number, mode: 'half' | 'up' | 'down'): number {
  const f = Math.pow(10, digits)
  const x = Math.abs(n) * f
  const r = mode === 'half' ? Math.round(x + 1e-9) : mode === 'up' ? Math.ceil(x - 1e-9) : Math.floor(x + 1e-9)
  return (Math.sign(n) * r) / f
}

const FUNCS: Record<string, (args: Arg[]) => Val> = {
  SUM: (a) => numbersOf(a).reduce((s, n) => s + n, 0),
  AVERAGE: (a) => {
    const n = numbersOf(a)
    if (!n.length) throw new FormulaError('#DIV/0!')
    return n.reduce((s, x) => s + x, 0) / n.length
  },
  MIN: (a) => {
    const n = numbersOf(a)
    return n.length ? Math.min(...n) : 0
  },
  MAX: (a) => {
    const n = numbersOf(a)
    return n.length ? Math.max(...n) : 0
  },
  COUNT: (a) => flatten(a).filter((v) => typeof v === 'number').length,
  COUNTA: (a) => flatten(a).filter((v) => v !== null && v !== '').length,
  ROUND: (a) => roundTo(toNum(a[0] as Val), toNum((a[1] ?? 0) as Val), 'half'),
  ROUNDUP: (a) => roundTo(toNum(a[0] as Val), toNum((a[1] ?? 0) as Val), 'up'),
  ROUNDDOWN: (a) => roundTo(toNum(a[0] as Val), toNum((a[1] ?? 0) as Val), 'down'),
  ABS: (a) => Math.abs(toNum(a[0] as Val))
}

export type CellLookup = (ref: string) => Val

/** Tính công thức (không có dấu "=" đầu). Không tính được → null. */
export function evaluateFormula(formula: string, lookup: CellLookup): number | string | boolean | null {
  try {
    const toks = tokenize(formula.replace(/^=/, ''))
    let pos = 0
    const peek = (): Tok | undefined => toks[pos]
    const take = (): Tok => {
      const t = toks[pos++]
      if (!t) throw new FormulaError('Thiếu toán hạng')
      return t
    }

    const rangeValues = (range: string): Val[] => {
      const r = XLSX.utils.decode_range(range)
      if ((r.e.r - r.s.r + 1) * (r.e.c - r.s.c + 1) > 200000) throw new FormulaError('Vùng quá lớn')
      const vals: Val[] = []
      for (let row = r.s.r; row <= r.e.r; row++) {
        for (let c = r.s.c; c <= r.e.c; c++) vals.push(lookup(XLSX.utils.encode_cell({ r: row, c })))
      }
      return vals
    }

    // Thứ tự ưu tiên: so sánh < & < +- < */ < ^ < đơn ngôi < %
    const parseCompare = (): Val => {
      let left = parseConcat()
      while (peek()?.t === 'op' && ['=', '<>', '<', '<=', '>', '>='].includes(peek()!.v)) {
        const op = take().v
        const right = parseConcat()
        const a = typeof left === 'string' || typeof right === 'string' ? String(left ?? '') : toNum(left)
        const b = typeof left === 'string' || typeof right === 'string' ? String(right ?? '') : toNum(right)
        left =
          op === '=' ? a === b : op === '<>' ? a !== b : op === '<' ? a < b : op === '<=' ? a <= b : op === '>' ? a > b : a >= b
      }
      return left
    }
    const parseConcat = (): Val => {
      let left = parseAdd()
      while (peek()?.t === 'op' && peek()!.v === '&') {
        take()
        left = String(left ?? '') + String(parseAdd() ?? '')
      }
      return left
    }
    const parseAdd = (): Val => {
      let left = parseMul()
      while (peek()?.t === 'op' && (peek()!.v === '+' || peek()!.v === '-')) {
        const op = take().v
        const right = parseMul()
        left = op === '+' ? toNum(left) + toNum(right) : toNum(left) - toNum(right)
      }
      return left
    }
    const parseMul = (): Val => {
      let left = parsePow()
      while (peek()?.t === 'op' && (peek()!.v === '*' || peek()!.v === '/')) {
        const op = take().v
        const right = toNum(parsePow())
        if (op === '/' && right === 0) throw new FormulaError('#DIV/0!')
        left = op === '*' ? toNum(left) * right : toNum(left) / right
      }
      return left
    }
    const parsePow = (): Val => {
      let left = parseUnary()
      while (peek()?.t === 'op' && peek()!.v === '^') {
        take()
        left = Math.pow(toNum(left), toNum(parseUnary()))
      }
      return left
    }
    const parseUnary = (): Val => {
      if (peek()?.t === 'op' && (peek()!.v === '-' || peek()!.v === '+')) {
        const op = take().v
        const v = toNum(parseUnary())
        return op === '-' ? -v : v
      }
      let v = parsePrimary()
      while (peek()?.t === 'op' && peek()!.v === '%') {
        take()
        v = toNum(v) / 100
      }
      return v
    }
    const parseArgs = (): Arg[] => {
      const args: Arg[] = []
      if (peek()?.t === ')') {
        take()
        return args
      }
      for (;;) {
        if (peek()?.t === 'range') args.push(rangeValues(take().v))
        else args.push(parseCompare())
        const t = take()
        if (t.t === ')') return args
        if (t.t !== ',') throw new FormulaError('Thiếu dấu phẩy')
      }
    }
    const parsePrimary = (): Val => {
      const t = take()
      switch (t.t) {
        case 'num':
          return Number(t.v)
        case 'str':
          return t.v
        case 'ref':
          return lookup(t.v)
        case '(': {
          const v = parseCompare()
          if (take().t !== ')') throw new FormulaError('Thiếu ngoặc đóng')
          return v
        }
        case 'fn': {
          if (take().t !== '(') throw new FormulaError('Thiếu ngoặc mở')
          const name = t.v
          if (name === 'TRUE' || name === 'FALSE') {
            if (take().t !== ')') throw new FormulaError('Thiếu ngoặc đóng')
            return name === 'TRUE'
          }
          if (name === 'IF' || name === 'IFERROR') {
            const args = parseArgs()
            if (name === 'IF') {
              const cond = args[0] as Val
              const truthy = typeof cond === 'string' ? cond !== '' : toNum(cond) !== 0
              return (truthy ? args[1] ?? true : args[2] ?? false) as Val
            }
            return args[0] as Val
          }
          const fn = FUNCS[name]
          if (!fn) throw new FormulaError(`Hàm chưa hỗ trợ: ${name}`)
          return fn(parseArgs())
        }
        default:
          throw new FormulaError('Cú pháp không hợp lệ')
      }
    }

    // IFERROR cần bắt lỗi của đối số đầu: xử lý riêng ở mức chuỗi đơn giản.
    const iferr = formula.replace(/^=/, '').trim().match(/^IFERROR\((.*),([^,]*)\)$/i)
    if (iferr) {
      const inner = evaluateFormula(iferr[1], lookup)
      return inner !== null ? inner : evaluateFormula(iferr[2], lookup)
    }

    const v = parseCompare()
    if (pos !== toks.length) throw new FormulaError('Thừa ký tự')
    if (typeof v === 'number' && !Number.isFinite(v)) return null
    return v ?? null
  } catch {
    return null
  }
}

/** Lấy giá trị một ô trong sheet để dùng khi tính công thức. */
export function sheetLookup(ws: XLSX.WorkSheet): CellLookup {
  return (ref: string) => {
    const cell = ws[ref] as XLSX.CellObject | undefined
    if (!cell || cell.v === undefined || cell.v === null) return null
    if (cell.v instanceof Date) return cell.v.getTime()
    return cell.v as Val
  }
}
