/**
 * Chạy lại riêng tác nhân pháp lý bằng `agy` thật trên các kịch bản có lỗi viện dẫn. Bỏ qua khi chạy test thường.
 *   LEGAL_RUN=<tệp .json> npx vitest run legalRerun
 * Ghi góp ý thô, địa chỉ nguồn và kết quả sau gộp (góp ý nào bị hạ "chưa kiểm chứng").
 */
import { execFileSync } from 'child_process'
import { writeFileSync } from 'fs'
import { join } from 'path'
import { describe, expect, it } from 'vitest'
import { mergeFindings, type RawFinding } from '@ehub/shared/review'
import { buildReviewerPrompt } from '../src/main/services/review/reviewerPrompts'
import { resolveLegalSources } from '../src/main/services/review/resolveSources'
import { runReviewer } from '../src/main/services/review/runReviewer'
import { hits } from './capstoneEval'
import { loadCapstoneCases } from './fixtures/capstoneCases'

const out = process.env.LEGAL_RUN

describe.runIf(out)('tác nhân pháp lý chạy thật', () => {
  it('kb có lỗi viện dẫn', async () => {
    const binaryPath = join(process.env.LOCALAPPDATA ?? '', 'agy', 'bin', 'agy.exe')
    const agyVersion = execFileSync(binaryPath, ['--version'], { encoding: 'utf8' }).trim()
    const cases = loadCapstoneCases().filter((c) => c.errors.some((e) => e.type === 'vien-dan-phap-luat-sai'))
    const result: Record<string, unknown> = { agyVersion, cases: {} }
    await Promise.all(
      cases.map(async (c) => {
        const t0 = Date.now()
        let findings: RawFinding[] | undefined
        let error: string | undefined
        let usage: unknown
        try {
          findings = await runReviewer({
            binaryPath,
            prompt: buildReviewerPrompt('legal', {
              title: c.title,
              content: c.content,
              attachments: [],
              today: 'ngày 14 tháng 12 năm 2026',
              nonce: `legal-${c.id}`
            }),
            timeoutMs: 240_000,
            signal: new AbortController().signal,
            onUsage: (u) => (usage = u)
          })
        } catch (e) {
          error = String(e instanceof Error ? e.message : e)
        }
        const rawFindings = findings
        if (findings) findings = await resolveLegalSources(findings)
        const merged = findings ? mergeFindings(c.content, [{ reviewer: 'legal', findings }]) : undefined
        const legalErrors = c.errors.filter((e) => e.type === 'vien-dan-phap-luat-sai')
        ;(result.cases as Record<string, unknown>)[c.id] = {
          seconds: Math.round((Date.now() - t0) / 100) / 10,
          usage,
          error,
          rawFindings,
          findings,
          mergedCount: merged?.findings.length,
          unverified: merged?.findings.filter((f) => f.unverified).length,
          withSource: merged?.findings.filter((f) => !f.unverified).length,
          legalErrorsCaught: merged ? legalErrors.filter((e) => merged.findings.some((f) => hits(c.content, e, f))).map((e) => e.id) : [],
          legalErrors: legalErrors.map((e) => e.id)
        }
      })
    )
    writeFileSync(out!, JSON.stringify(result, null, 1))
    expect(Object.keys(result.cases as object).length).toBeGreaterThan(0)
  }, 900_000)
})
