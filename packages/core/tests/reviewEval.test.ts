/**
 * Đo tổ thẩm định bằng `agy` thật. Bỏ qua khi chạy test thường.
 * REVIEW_EVAL=<tệp kết quả .json> npx vitest run reviewEval
 * Kết quả từng tác nhân được lưu lại; chạy lại chỉ gọi những phần còn thiếu.
 */
import { existsSync, readFileSync, writeFileSync } from 'fs'
import { join } from 'path'
import { describe, expect, it } from 'vitest'
import { findEditRanges } from '@ehub/shared/docEdits'
import { mergeFindings, REVIEWER_IDS, type RawFinding, type ReviewerId } from '@ehub/shared/review'
import { buildReviewerPrompt } from '../src/main/services/review/reviewerPrompts'
import { runReviewer } from '../src/main/services/review/runReviewer'
import { EVAL_CASES, type EvalCase, type PlantedError } from './fixtures/reviewEval'

type Saved = Record<string, { findings?: RawFinding[]; error?: string; seconds: number }>

export function hits(content: string, error: PlantedError, f: RawFinding): boolean {
  const text = `${f.problem} ${f.replacement ?? ''}`
  if (!error.problem.test(text)) return false
  if (!error.anchor) return true
  const anchors = findEditRanges(content, error.anchor)
  return findEditRanges(content, f.quote).some((q) =>
    anchors.some((a) => q.start < a.end && a.start < q.end)
  )
}

function report(cases: EvalCase[], saved: Saved): string {
  const lines: string[] = []
  let planted = 0
  let caught = 0
  let autoFix = 0
  let total = 0
  let dropped = 0
  const extra: string[] = []
  for (const c of cases) {
    const results = REVIEWER_IDS.map((reviewer) => ({
      reviewer,
      findings: saved[`${c.id}/${reviewer}`]?.findings ?? []
    }))
    const merged = mergeFindings(c.content, results)
    total += merged.findings.length
    dropped += merged.dropped
    for (const e of c.errors) {
      planted++
      const found = merged.findings.filter((f) => hits(c.content, e, f))
      if (found.length) caught++
      else lines.push(`SÓT ${c.id}/${e.id}`)
      if (found.some((f) => f.applicable)) autoFix++
    }
    for (const f of merged.findings) {
      if (!c.errors.some((e) => hits(c.content, e, f))) {
        extra.push(`[${c.id}] ${f.reviewer} ${f.severity}: ${f.problem.slice(0, 220)}`)
      }
    }
  }
  const failed = Object.entries(saved).filter(([, v]) => v.error)
  return [
    `Bắt được ${caught}/${planted} lỗi cài sẵn; sửa tự động được ${autoFix}.`,
    `Tổng ${total} góp ý, ${extra.length} ngoài lỗi cài sẵn (cần xem tay), ${dropped} bị bỏ vì trích sai.`,
    `Tác nhân lỗi: ${failed.map(([k, v]) => `${k}: ${v.error}`).join(' | ') || 'không'}`,
    ...lines,
    ...extra
  ].join('\n')
}

const output = process.env.REVIEW_EVAL

describe.runIf(output)('đo tổ thẩm định', () => {
  it('chạy bộ mẫu', async () => {
    const saved: Saved = existsSync(output!) ? JSON.parse(readFileSync(output!, 'utf8')) : {}
    const jobs = EVAL_CASES.flatMap((c) =>
      REVIEWER_IDS.filter((r) => !saved[`${c.id}/${r}`]?.findings).map((r) => ({ c, r }))
    )
    const worker = async (): Promise<void> => {
      for (let job = jobs.shift(); job; job = jobs.shift()) {
        const { c, r } = job as { c: EvalCase; r: ReviewerId }
        const started = Date.now()
        const seconds = (): number => Math.round((Date.now() - started) / 1000)
        try {
          const findings = await runReviewer({
            binaryPath: join(process.env.LOCALAPPDATA!, 'agy', 'bin', 'agy.exe'),
            prompt: buildReviewerPrompt(r, {
              title: c.title,
              content: c.content,
              attachments: [],
              today: 'ngày 14 tháng 12 năm 2026',
              nonce: `eval-${c.id}`
            }),
            timeoutMs: 240_000,
            signal: new AbortController().signal
          })
          saved[`${c.id}/${r}`] = { findings, seconds: seconds() }
        } catch (err) {
          saved[`${c.id}/${r}`] = { error: String(err).slice(0, 200), seconds: seconds() }
        }
        writeFileSync(output!, JSON.stringify(saved, null, 1))
      }
    }
    await Promise.all([worker(), worker()])
    const text = report(EVAL_CASES, saved)
    writeFileSync(`${output}.txt`, text)
    expect(Object.keys(saved).length).toBe(EVAL_CASES.length * REVIEWER_IDS.length)
  }, 3_600_000)
})
