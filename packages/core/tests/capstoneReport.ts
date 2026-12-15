/** Tổng hợp các tệp kết quả của `capstoneEval.ts` thành bảng số liệu (Markdown) và JSON. */
import { readdirSync } from 'fs'
import { join } from 'path'
import { agentIdsFor, configHasChair, incidentExpectations, loadRunFile, referenceMentioned, scoreCase, type CaseScore, type EvalConfig, type IncidentSpec, type RunFile } from './capstoneEval'
import type { CapstoneCase } from './fixtures/capstoneCases'

export interface ScoredRun {
  file: string
  run: RunFile
  scores: CaseScore[]
}

export function median(xs: readonly number[]): number | undefined {
  if (xs.length === 0) return undefined
  const s = [...xs].sort((a, b) => a - b)
  const m = Math.floor(s.length / 2)
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}

const fmt = (n: number | undefined, d = 1): string => (n === undefined ? 'không đo được' : String(Math.round(n * 10 ** d) / 10 ** d).replace('.', ','))
const int = (n: number): string => n.toLocaleString('vi-VN')

export function scoreRun(file: string, run: RunFile, cases: readonly CapstoneCase[], incidents: readonly IncidentSpec[] = []): ScoredRun {
  const scores = Object.entries(run.cases).map(([key, rec]) => {
    const base = cases.find((c) => rec.caseId === c.id || rec.caseId === `${c.id}-sach`)
    if (rec.variant === 'incident') {
      const spec = incidents.find((i) => i.id === key)
      const evalCase = { id: rec.caseId, title: base?.title ?? rec.caseId, content: base?.content ?? '', errors: spec ? incidentExpectations(spec) : [] }
      return { ...scoreCase(evalCase, rec, run.meta.config), key }
    }
    const evalCase =
      rec.variant === 'draft' && base
        ? base
        : { id: rec.caseId, title: base?.title ?? rec.caseId, content: base?.clean ?? '', errors: [] }
    return scoreCase(evalCase, rec, run.meta.config)
  })
  return { file, run, scores }
}

export function loadScoredRuns(dir: string, cases: readonly CapstoneCase[], incidents: readonly IncidentSpec[] = []): ScoredRun[] {
  return readdirSync(dir)
    .filter((f) => f.endsWith('.json') && !f.startsWith('tong-hop') && !f.startsWith('ngoai-dap-an'))
    .sort()
    .flatMap((f) => {
      const run = loadRunFile(join(dir, f))
      return run?.meta?.config && run.cases ? [scoreRun(f, run, cases, incidents)] : []
    })
}

const draftScores = (r: ScoredRun): CaseScore[] => r.scores.filter((s) => s.variant === 'draft')
const cleanScores = (r: ScoredRun): CaseScore[] => r.scores.filter((s) => s.variant === 'clean')

function group(runs: readonly ScoredRun[], config: EvalConfig, variant: 'draft' | 'clean'): ScoredRun[] {
  return runs.filter((r) => r.run.meta.config === config && (variant === 'draft' ? draftScores(r) : cleanScores(r)).length > 0)
}

export function renderReport(runs: readonly ScoredRun[], cases: readonly CapstoneCase[], incidents: readonly IncidentSpec[] = []): string {
  const out: string[] = []
  const configs: EvalConfig[] = ['single', 'event', 'full', 'quick']
  const errorsTotal = cases.reduce((n, c) => n + c.errors.length, 0)

  out.push('## Tệp kết quả đã tổng hợp', '', '| Tệp | Cấu hình | Dữ liệu | Số kịch bản | Mô hình | Bắt đầu |', '|---|---|---|---|---|---|')
  for (const r of runs) {
    out.push(`| ${r.file} | ${r.run.meta.config} | ${r.run.meta.variant} | ${r.scores.length} | ${r.run.meta.model} | ${r.run.meta.startedAt} |`)
  }

  // ---- 1. Tổng quan trên dự thảo có lỗi
  out.push('', '## Tổng quan trên 5 dự thảo có lỗi cài sẵn (mức tự động, chưa duyệt tay)', '')
  const present = configs.filter((c) => group(runs, c, 'draft').length > 0)
  out.push(`| Chỉ số | ${present.join(' | ')} |`, `|---|${present.map(() => '---').join('|')}|`)
  const row = (label: string, f: (rs: ScoredRun[], c: EvalConfig) => string): void => {
    out.push(`| ${label} | ${present.map((c) => f(group(runs, c, 'draft'), c)).join(' | ')} |`)
  }
  const perRun = <T>(rs: ScoredRun[], f: (s: CaseScore[]) => T): T[] => rs.map((r) => f(draftScores(r)))
  const range = (xs: number[]): string => (xs.length === 0 ? '-' : xs.length === 1 ? String(xs[0]) : `${Math.min(...xs)}–${Math.max(...xs)}`)
  row('Số lần chạy', (rs) => String(rs.length))
  row(`Lỗi bắt được / ${errorsTotal} (mỗi lần)`, (rs) => perRun(rs, (s) => s.reduce((n, x) => n + x.caught.length, 0)).join(', '))
  row('Sửa tự động được (mỗi lần)', (rs) => perRun(rs, (s) => s.reduce((n, x) => n + x.autoFixable.length, 0)).join(', '))
  row('Tổng góp ý sau gộp (mỗi lần)', (rs) => perRun(rs, (s) => s.reduce((n, x) => n + x.mergedTotal, 0)).join(', '))
  row('Góp ý ngoài lỗi cài sẵn (mỗi lần, cần chấm tay)', (rs) => perRun(rs, (s) => s.reduce((n, x) => n + x.extras.length, 0)).join(', '))
  row('Góp ý thô / bị bỏ vì trích sai (mỗi lần)', (rs) => perRun(rs, (s) => `${s.reduce((n, x) => n + x.rawTotal, 0)}/${s.reduce((n, x) => n + x.dropped, 0)}`).join(', '))
  row('Tác nhân lỗi / tổng lượt tác nhân (mỗi lần)', (rs, c) => perRun(rs, (s) => `${s.reduce((n, x) => n + x.failedAgents.length, 0)}/${s.length * agentIdsFor(c).length}`).join(', '))
  row('Chủ tọa lỗi (mỗi lần)', (rs, c) => (configHasChair(c) ? perRun(rs, (s) => s.filter((x) => x.chairFailed).length).join(', ') : '-'))
  row('Thời gian một đợt, trung vị (giây)', (rs) => fmt(median(rs.flatMap((r) => draftScores(r).flatMap((s) => (s.seconds === undefined ? [] : [s.seconds]))))))
  row('Thời gian một đợt, nhỏ nhất–lớn nhất (giây)', (rs) => {
    const xs = rs.flatMap((r) => draftScores(r).flatMap((s) => (s.seconds === undefined ? [] : [s.seconds])))
    return xs.length ? `${fmt(Math.min(...xs))}–${fmt(Math.max(...xs))}` : 'không đo được'
  })
  row('Token cả 5 dự thảo (mỗi lần; tổng = vào + ra, không gồm đọc bộ nhớ đệm)', (rs) =>
    perRun(rs, (s) => {
      const t = s.reduce((n, x) => n + x.tokens.total, 0)
      const m = s.reduce((n, x) => n + x.tokens.measured, 0)
      const c = s.reduce((n, x) => n + x.tokens.calls, 0)
      return m === c ? int(t) : `${int(t)} (${m}/${c} lượt có số liệu)`
    }).join('; ')
  )
  row('Số lượt `agy` mỗi dự thảo', (_rs, c) => String(agentIdsFor(c).length + (configHasChair(c) ? 1 : 0)))

  // ---- 2. Theo loại lỗi
  const types = [...new Set(cases.flatMap((c) => c.errors.map((e) => e.type)))]
  out.push('', '## Theo loại lỗi (số lần bắt / (số lỗi × số lần chạy))', '', `| Loại lỗi | Số lỗi | ${present.join(' | ')} |`, `|---|---|${present.map(() => '---').join('|')}|`)
  for (const t of types) {
    const ids = cases.flatMap((c) => c.errors.filter((e) => e.type === t).map((e) => `${c.id}/${e.id}`))
    const cells = present.map((cfg) => {
      const rs = group(runs, cfg, 'draft')
      const n = rs.reduce((acc, r) => acc + draftScores(r).reduce((m, s) => m + s.caught.filter((id) => ids.includes(`${s.key}/${id}`)).length, 0), 0)
      return `${n}/${ids.length * rs.length}`
    })
    out.push(`| ${t} | ${ids.length} | ${cells.join(' | ')} |`)
  }

  // ---- 3. Theo kịch bản
  out.push('', '## Theo kịch bản (số lần bắt / (số lỗi × số lần chạy)); lỗi bị sót ở mọi lần chạy', '', `| Kịch bản | Số lỗi | ${present.join(' | ')} | Sót ở mọi lần (theo cấu hình) |`, `|---|---|${present.map(() => '---').join('|')}|---|`)
  for (const c of cases) {
    const cells = present.map((cfg) => {
      const rs = group(runs, cfg, 'draft')
      const n = rs.reduce((acc, r) => acc + (draftScores(r).find((s) => s.key === c.id)?.caught.length ?? 0), 0)
      return `${n}/${c.errors.length * rs.length}`
    })
    const never = present.map((cfg) => {
      const rs = group(runs, cfg, 'draft')
      const ids = c.errors.filter((e) => rs.every((r) => (draftScores(r).find((s) => s.key === c.id)?.missed ?? []).includes(e.id))).map((e) => e.id)
      return `${cfg}: ${ids.join(', ') || '—'}`
    })
    out.push(`| ${c.id} | ${c.errors.length} | ${cells.join(' | ')} | ${never.join('; ')} |`)
  }

  // ---- 4. Ổn định
  for (const cfg of present) {
    const rs = group(runs, cfg, 'draft')
    if (rs.length < 2) continue
    out.push('', `## Ổn định, cấu hình ${cfg} (${rs.length} lần)`, '', `| Lỗi | ${rs.map((_, i) => `Lần ${i + 1}`).join(' | ')} | Số lần bắt |`, `|---|${rs.map(() => '---').join('|')}|---|`)
    for (const c of cases) {
      for (const e of c.errors) {
        const marks = rs.map((r) => (draftScores(r).find((s) => s.key === c.id)?.caught.includes(e.id) ? 'có' : 'sót'))
        out.push(`| ${c.id}/${e.id} | ${marks.join(' | ')} | ${marks.filter((m) => m === 'có').length}/${rs.length} |`)
      }
    }
  }

  // ---- 5. Theo tác nhân
  for (const cfg of present.filter((c) => c === 'event' || c === 'full')) {
    const rs = group(runs, cfg, 'draft')
    out.push('', `## Theo tác nhân, cấu hình ${cfg} (cộng mọi lần chạy)`, '', '| Tác nhân | Lỗi trúng vai dự kiến | Lỗi ngoài vai dự kiến | Góp ý ngoài lỗi cài sẵn | Giây (trung vị) | Token trung bình/lượt |', '|---|---|---|---|---|---|')
    for (const a of agentIdsFor(cfg)) {
      let inRole = 0
      let outRole = 0
      let extra = 0
      const secs: number[] = []
      const toks: number[] = []
      for (const r of rs) {
        for (const s of draftScores(r)) {
          const c = cases.find((x) => x.id === s.key)!
          for (const [eid, by] of Object.entries(s.hitBy)) {
            if (!by.includes(a as never)) continue
            const exp = c.errors.find((e) => e.id === eid)?.expectedReviewers ?? []
            if (exp.includes(a)) inRole++
            else outRole++
          }
          extra += s.extras.filter((x) => x.agent === a).length
          if (s.agentSeconds[a] !== undefined) secs.push(s.agentSeconds[a])
          const u = r.run.cases[s.key].agents[a]?.usage?.totalTokens
          if (u !== undefined) toks.push(u)
        }
      }
      out.push(`| ${a} | ${inRole} | ${outRole} | ${extra} | ${fmt(median(secs))} | ${toks.length ? int(Math.round(toks.reduce((x, y) => x + y, 0) / toks.length)) : 'không đo được'} |`)
    }
  }

  // ---- 6. Bản sạch
  const cleanPresent = configs.filter((c) => group(runs, c, 'clean').length > 0)
  if (cleanPresent.length) {
    out.push('', '## Bản đối chứng sạch (mọi góp ý đều là báo nhầm hoặc nhiễu hoặc lỗi người soạn bỏ sót; cần chấm tay N/S/T/Đ)', '', `| Cấu hình | Lần | ${cases.map((c) => c.id.slice(0, 4)).join(' | ')} | Tổng góp ý | Trong đó must_fix | Góp ý thô / bỏ vì trích sai |`, `|---|---|${cases.map(() => '---').join('|')}|---|---|---|`)
    for (const cfg of cleanPresent) {
      group(runs, cfg, 'clean').forEach((r, i) => {
        const ss = cleanScores(r)
        const cells = cases.map((c) => String(ss.find((s) => s.key === `${c.id}-sach`)?.mergedTotal ?? '-'))
        out.push(`| ${cfg} | ${i + 1} | ${cells.join(' | ')} | ${ss.reduce((n, s) => n + s.mergedTotal, 0)} | ${ss.reduce((n, s) => n + s.mustFixExtras, 0)} | ${ss.reduce((n, s) => n + s.rawTotal, 0)}/${ss.reduce((n, s) => n + s.dropped, 0)} |`)
      })
    }
  }

  // ---- 7. Pháp lý
  const legalIds = cases.flatMap((c) => c.errors.filter((e) => e.type === 'vien-dan-phap-luat-sai').map((e) => `${c.id}/${e.id}`))
  const legalCfgs = present.filter((c) => c === 'full')
  for (const cfg of legalCfgs) {
    const rs = group(runs, cfg, 'draft')
    out.push('', `## Pháp lý, cấu hình ${cfg}`, '', '| Lần | Lỗi viện dẫn bắt được / 4 | Góp ý pháp lý bị hạ “chưa kiểm chứng” (cả 5 dự thảo) |', '|---|---|---|')
    rs.forEach((r, i) => {
      const caught = draftScores(r).reduce((n, s) => n + s.caught.filter((id) => legalIds.includes(`${s.key}/${id}`)).length, 0)
      out.push(`| ${i + 1} | ${caught} | ${draftScores(r).reduce((n, s) => n + s.legalUnverified, 0)} |`)
    })
  }

  // ---- 8. Sự cố
  const incRuns = runs.filter((r) => r.run.meta.config === 'incident')
  if (incRuns.length) {
    out.push('', '## Mô phỏng sự cố (mục expect khớp cơ học bằng biểu thức và đoạn neo; ý nghĩa cần chấm tay)', '', '| Tệp | Sự cố | Mục expect khớp / tổng | Góp ý (sau gộp) | Ngoài expect | Giây | Token | Số tham chiếu có trong chữ đầu ra |', '|---|---|---|---|---|---|---|---|')
    for (const r of incRuns) {
      for (const [key, rec] of Object.entries(r.run.cases)) {
        const spec = incidents.find((i) => i.id === key)
        const text = (rec.agents.incident?.findings ?? []).map((f) => `${f.problem} ${f.replacement ?? ''}`).join('\n')
        const nums = spec ? Object.entries(spec.thamChieuChamTay).filter(([, v]) => typeof v === 'number') : []
        const refs = nums.length ? nums.map(([, v]) => `${(v as number).toLocaleString('vi-VN')}: ${referenceMentioned(v as number, text) ? 'có' : 'không'}`).join('; ') : '-'
        const sc = r.scores.find((s) => s.key === key)
        const failed = rec.agents.incident?.findings === undefined
        out.push(`| ${r.file} | ${key} | ${failed ? '-' : `${sc?.caught.length}/${sc?.planted}`} | ${failed ? `LỖI: ${rec.agents.incident?.error}` : sc?.mergedTotal} | ${failed ? '-' : sc?.extras.length} | ${fmt(rec.seconds)} | ${sc ? int(sc.tokens.total) : '-'} | ${refs} |`)
      }
    }
  }
  return out.join('\n')
}
