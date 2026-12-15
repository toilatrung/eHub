/**
 * Bộ nạp 5 kịch bản sự kiện cho đề tài cuối khóa, từ `docs/capstone/kich-ban/`.
 * Thư mục đổi được bằng tham số hoặc biến môi trường `CAPSTONE_DIR`.
 */
import { existsSync, readdirSync, readFileSync } from 'fs'
import { join, resolve } from 'path'
import { findEditRanges } from '@ehub/shared/docEdits'
import type { EvalCase, PlantedError } from './reviewEval'

export const DEFAULT_CAPSTONE_DIR = resolve(__dirname, '../../../../docs/capstone/kich-ban')

export function capstoneDir(dir?: string): string {
  return dir ?? process.env.CAPSTONE_DIR ?? DEFAULT_CAPSTONE_DIR
}

export interface CapstoneError extends PlantedError {
  type: string
  severity: string
  anchored: boolean
  /** Đoạn nguyên văn trong JSON, kể cả khi `anchored` là false. */
  rawAnchor: string
  expectedReviewers: string[]
  correct: string
}

export interface CapstoneCase extends EvalCase {
  kind: string
  errors: CapstoneError[]
  /** Dự thảo đã sửa hết lỗi (đối chứng); chỉ có khi `ban-sach.json` có kịch bản này. */
  clean?: string
}

export interface CleanEdit {
  error: string
  find: string
  replace: string
}

/** Bỏ dòng chú thích mô phỏng ở đầu tệp để tác nhân không thấy. */
export function stripSimulationNote(markdown: string): string {
  return markdown.replace(/^<!--[\s\S]*?-->\s*/, '')
}

function occurrences(text: string, needle: string): number {
  let n = 0
  for (let i = text.indexOf(needle); i >= 0; i = text.indexOf(needle, i + needle.length)) n++
  return n
}

/** Áp các phép thay thế; ném lỗi nếu `find` không xuất hiện đúng một lần (dự thảo đã đổi so với bản sạch). */
export function applyCleanEdits(caseId: string, content: string, edits: readonly CleanEdit[]): string {
  let out = content
  for (const e of edits) {
    const n = occurrences(out, e.find)
    if (n !== 1) {
      throw new Error(`Bản sạch ${caseId}/${e.error}: "${e.find.slice(0, 60)}" xuất hiện ${n} lần, cần đúng 1.`)
    }
    out = out.replace(e.find, () => e.replace)
  }
  return out
}

export function loadCapstoneCases(dir?: string): CapstoneCase[] {
  const root = capstoneDir(dir)
  const cleanFile = join(root, 'ban-sach.json')
  const cleanEdits: Record<string, CleanEdit[]> = existsSync(cleanFile)
    ? (JSON.parse(readFileSync(cleanFile, 'utf8')).cases ?? {})
    : {}
  return readdirSync(root)
    .filter((f) => /^kb\d+.*\.json$/.test(f))
    .sort()
    .map((f) => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const j = JSON.parse(readFileSync(join(root, f), 'utf8')) as any
      const content = stripSimulationNote(readFileSync(join(root, j.draft), 'utf8'))
      const edits = cleanEdits[j.id]
      return {
        id: j.id,
        title: j.title,
        kind: j.kind,
        content,
        ...(edits ? { clean: applyCleanEdits(j.id, content, edits) } : {}),
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        errors: j.errors.map((e: any): CapstoneError => ({
          id: e.id,
          type: e.type,
          severity: e.severity,
          anchored: Boolean(e.anchored),
          rawAnchor: e.anchor,
          anchor: e.anchored ? e.anchor : undefined,
          expectedReviewers: e.expectedReviewers ?? [],
          correct: e.correct ?? '',
          problem: new RegExp(e.problem, e.flags)
        }))
      }
    })
}

/** Bản đối chứng sạch của một kịch bản: cùng tiêu đề, không có lỗi cài sẵn nào. */
export function cleanVariant(c: CapstoneCase): EvalCase {
  if (c.clean === undefined) throw new Error(`Kịch bản ${c.id} chưa có bản sạch trong ban-sach.json.`)
  return { id: `${c.id}-sach`, title: c.title, content: c.clean, errors: [] }
}

/** Kiểm cấu trúc dữ liệu (không gọi AI): trả danh sách vấn đề, rỗng là ổn. */
export function validateCapstoneCases(cases: readonly CapstoneCase[]): string[] {
  const problems: string[] = []
  for (const c of cases) {
    for (const e of c.errors) {
      if (!e.rawAnchor) problems.push(`${c.id}/${e.id}: thiếu anchor`)
      else if (findEditRanges(c.content, e.rawAnchor).length !== 1) {
        problems.push(`${c.id}/${e.id}: anchor không xuất hiện đúng một lần`)
      }
    }
    if (c.clean === undefined) problems.push(`${c.id}: chưa có bản sạch`)
  }
  return problems
}
