/**
 * Chấm các tệp kết quả trong một thư mục (không gọi AI). Bỏ qua khi chạy test thường.
 *   CAPSTONE_RESULTS=<thư mục chứa các tệp .json> npx vitest run capstoneReport
 * Ghi `tong-hop.md` và `ngoai-dap-an.json` (góp ý ngoài lỗi cài sẵn, để chấm tay N/S/T/Đ) vào thư mục đó.
 */
import { writeFileSync } from 'fs'
import { join } from 'path'
import { describe, expect, it } from 'vitest'
import { loadIncidents } from './capstoneEval'
import { loadScoredRuns, renderReport } from './capstoneReport'
import { loadCapstoneCases } from './fixtures/capstoneCases'

const dir = process.env.CAPSTONE_RESULTS

describe.runIf(dir)('chấm kết quả cuối khóa', () => {
  it('tổng hợp', () => {
    const cases = loadCapstoneCases()
    const runs = loadScoredRuns(dir!, cases, loadIncidents())
    writeFileSync(join(dir!, 'tong-hop.md'), renderReport(runs, cases, loadIncidents()))
    writeFileSync(
      join(dir!, 'ngoai-dap-an.json'),
      JSON.stringify(
        runs.map((r) => ({
          file: r.file,
          config: r.run.meta.config,
          extras: r.scores.flatMap((s) => s.extras.map((x) => ({ case: s.key, ...x })))
        })),
        null,
        1
      )
    )
    expect(runs.length).toBeGreaterThan(0)
  })
})
