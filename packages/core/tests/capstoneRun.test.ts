/**
 * Chạy bộ đo cuối khóa bằng `agy` thật. Bỏ qua khi chạy test thường.
 *
 *   CAPSTONE_RUN=<tệp kết quả .json>   (bắt buộc) mỗi lần lặp một tệp riêng
 *   CAPSTONE_CONFIG=event|full|quick|single|incident   (mặc định event)
 *   CAPSTONE_VARIANT=draft|clean|both                  (mặc định draft; bỏ qua với incident)
 *   CAPSTONE_ONLY=kb01-...,kb03-...                    (tùy chọn, lọc kịch bản hoặc sự cố)
 *   CAPSTONE_DIR=<thư mục kich-ban>                    (tùy chọn)
 *   CAPSTONE_MODEL=<mã mô hình>                        (tùy chọn)
 *   CAPSTONE_AGY=<đường dẫn agy.exe>                   (mặc định %LOCALAPPDATA%\agy\bin\agy.exe)
 *
 * Chạy lại cùng tệp chỉ gọi những lượt còn thiếu.
 */
import { execFileSync } from 'child_process'
import { join } from 'path'
import { describe, expect, it } from 'vitest'
import { isEvalConfig, loadIncidents, runEval, type EvalConfig } from './capstoneEval'
import { loadCapstoneCases } from './fixtures/capstoneCases'

const out = process.env.CAPSTONE_RUN

function git(...args: string[]): string | undefined {
  try {
    return execFileSync('git', args, { encoding: 'utf8' }).trim()
  } catch {
    return undefined
  }
}

describe.runIf(out)('đo cuối khóa bằng agy thật', () => {
  it('chạy một cấu hình', async () => {
    const cfg = process.env.CAPSTONE_CONFIG ?? 'event'
    if (!isEvalConfig(cfg)) throw new Error(`CAPSTONE_CONFIG không hợp lệ: ${cfg}`)
    const config: EvalConfig = cfg
    const variant = (process.env.CAPSTONE_VARIANT ?? 'draft') as 'draft' | 'clean' | 'both'
    const binaryPath = process.env.CAPSTONE_AGY ?? join(process.env.LOCALAPPDATA ?? '', 'agy', 'bin', 'agy.exe')
    let agyVersion: string | undefined
    try {
      agyVersion = execFileSync(binaryPath, ['--version'], { encoding: 'utf8' }).trim()
    } catch {
      agyVersion = undefined
    }
    const run = await runEval({
      config,
      variant,
      cases: loadCapstoneCases(),
      incidents: loadIncidents(),
      outFile: out!,
      binaryPath,
      modelId: process.env.CAPSTONE_MODEL,
      today: 'ngày 14 tháng 12 năm 2026',
      only: process.env.CAPSTONE_ONLY?.split(',').filter(Boolean),
      commit: git('rev-parse', '--short', 'HEAD'),
      agyVersion,
      log: (l) => console.log(l)
    })
    expect(Object.keys(run.cases).length).toBeGreaterThan(0)
  }, 3_600_000)
})
