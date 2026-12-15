/**
 * Bộ đo Tổ thẩm định cho đề tài cuối khóa: chạy các cấu hình (event, full, quick, tác nhân đơn,
 * mô phỏng sự cố) trên 5 kịch bản và bản đối chứng sạch, ghi từng tác nhân (thời gian, token),
 * rồi chấm bằng chương trình. Không phải mã sản phẩm; chỉ dùng trong kiểm thử.
 *
 * Ghi chú: bộ chạy này tự điều phối (cùng `buildReviewerPrompt`, `mergeFindings`, `buildChairPrompt`,
 * hạn mức 2 tiến trình, hạn 240 giây) thay vì gọi `ReviewOrchestrator`, để ghi được số token và
 * thời gian từng lượt. Khác biệt: không thử mô hình dự phòng khi máy chủ quá tải.
 */
import { existsSync, readFileSync, writeFileSync } from 'fs'
import { join } from 'path'
import { findEditRanges } from '@ehub/shared/docEdits'
import {
  agentsForDepth,
  CHAIR_DEPTHS,
  CHAIR_ID,
  mergeFindings,
  MINUTES_SCHEMA,
  normalizeIncidents,
  parseFindings,
  parseMinutes,
  REVIEW_SCHEMA,
  REVIEWERS_BY_DEPTH,
  type RawFinding,
  type ReviewDepth,
  type ReviewerId,
  type ReviewFinding,
  type ReviewMinutes
} from '@ehub/shared/review'
import { buildChairPrompt, buildReviewerPrompt, type ReviewMaterial } from '../src/main/services/review/reviewerPrompts'
import { runStructured, type AgyUsage, type RunReviewerOptions } from '../src/main/services/review/runReviewer'
import { capstoneDir, cleanVariant, type CapstoneCase, type CapstoneError } from './fixtures/capstoneCases'
import type { EvalCase, PlantedError } from './fixtures/reviewEval'

/** Một lỗi cài sẵn được coi là bắt được khi có góp ý khớp lời nêu vấn đề và (nếu có) chồng lên anchor. */
export function hits(content: string, error: PlantedError, f: RawFinding): boolean {
  const text = `${f.problem} ${f.replacement ?? ''}`
  if (!error.problem.test(text)) return false
  if (!error.anchor) return true
  const anchors = findEditRanges(content, error.anchor)
  return findEditRanges(content, f.quote).some((q) =>
    anchors.some((a) => q.start < a.end && a.start < q.end)
  )
}

// ---------------------------------------------------------------- cấu hình

/** `single`: một lượt `agy` làm mọi việc của tổ; còn lại là các chế độ có sẵn của sản phẩm. */
export type EvalConfig = ReviewDepth | 'single'
export const EVAL_CONFIGS: readonly EvalConfig[] = ['event', 'full', 'quick', 'single', 'incident']

export function isEvalConfig(v: unknown): v is EvalConfig {
  return EVAL_CONFIGS.some((c) => c === v)
}

export const SINGLE_ID = 'single'
/** Các vai mà tác nhân đơn gánh: toàn bộ vai của chế độ `full`. */
export const SINGLE_ROLES: readonly ReviewerId[] = REVIEWERS_BY_DEPTH.full

export function agentIdsFor(config: EvalConfig): string[] {
  if (config === 'single') return [SINGLE_ID]
  return agentsForDepth(config).filter((a) => a !== CHAIR_ID)
}

export function configHasChair(config: EvalConfig): boolean {
  return config !== 'single' && CHAIR_DEPTHS.includes(config)
}

const paragraph = (prompt: string, start: string): string =>
  prompt.split('\n\n').find((p) => p.startsWith(start)) ?? ''

/**
 * Lời nhắc tác nhân đơn: giống `buildReviewerPrompt` (cùng khối `<<<...>>>`, cùng quy tắc `quote`),
 * chỉ thay phần nhiệm vụ bằng phần nối nhiệm vụ của các vai, và phần công cụ bằng của vai pháp lý
 * (chỉ `search_web`, chỉ tra theo số hiệu văn bản).
 */
export function buildSingleAgentPrompt(
  material: ReviewMaterial,
  roles: readonly ReviewerId[] = SINGLE_ROLES
): string {
  const tasks = roles.map((r, i) => {
    const t = paragraph(buildReviewerPrompt(r, material), 'Nhiệm vụ: ').replace(/^Nhiệm vụ: /, '')
    return `(${i + 1}) ${t}`
  })
  const task = `Nhiệm vụ: Bạn làm MỘT MÌNH mọi việc của tổ thẩm định, rà đủ ${roles.length} phần sau:\n${tasks.join('\n')}`
  const tools = paragraph(buildReviewerPrompt('legal', material), 'Công cụ: ')
  return buildReviewerPrompt('content', material)
    .split('\n\n')
    .map((p) => (p.startsWith('Nhiệm vụ: ') ? task : p.startsWith('Công cụ: ') ? tools : p))
    .join('\n\n')
}

// ---------------------------------------------------------------- sự cố mẫu

export interface IncidentExpect {
  incident: number
  quoteAnchor: string
  severity: string
  problem: string
  check: string
}

export interface IncidentSpec {
  id: string
  title: string
  appliesTo: string
  /** Chuỗi sự cố truyền thẳng vào `ReviewRequest.incidents`. */
  incidents: string[]
  expect: IncidentExpect[]
  thamChieuChamTay: Record<string, number | string>
}

export function loadIncidents(dir?: string): IncidentSpec[] {
  const f = join(capstoneDir(dir), 'su-co-mau.json')
  return JSON.parse(readFileSync(f, 'utf8')).incidents as IncidentSpec[]
}

/** Danh sách sự cố đúng như sản phẩm gửi đi (qua `normalizeIncidents`). */
export function incidentTexts(i: IncidentSpec): string[] {
  return normalizeIncidents(i.incidents)
}

/** Các mục `expect` của sự cố dưới dạng lỗi cài sẵn để dùng `hits` (khớp biểu thức và chồng lên đoạn neo). */
export function incidentExpectations(i: IncidentSpec): PlantedError[] {
  return i.expect.map((e, n) => ({ id: `${i.id}/expect-${n + 1}`, anchor: e.quoteAnchor, problem: new RegExp(e.problem, 'i') }))
}

// ---------------------------------------------------------------- bản ghi kết quả

export interface AgentRecord {
  findings?: RawFinding[]
  error?: string
  seconds: number
  startedAt: string
  endedAt: string
  promptChars: number
  usage?: AgyUsage
}

export interface ChairRecord {
  raw?: unknown
  minutes?: ReviewMinutes
  error?: string
  seconds: number
  startedAt: string
  endedAt: string
  usage?: AgyUsage
}

export interface CaseRecord {
  caseId: string
  /** Kịch bản dự thảo gốc ('draft'), bản sạch ('clean'), hoặc sự cố áp lên bản sạch ('incident'). */
  variant: 'draft' | 'clean' | 'incident'
  startedAt?: string
  endedAt?: string
  /** Thời gian chờ cả đợt như người dùng thấy (đến khi xong Chủ tọa nếu có). */
  seconds?: number
  agents: Record<string, AgentRecord>
  chair?: ChairRecord
  incidentTexts?: string[]
}

export interface RunMeta {
  config: EvalConfig
  variant: 'draft' | 'clean' | 'both' | 'incident'
  model: string
  today: string
  concurrency: number
  timeoutMs: number
  commit?: string
  startedAt: string
  endedAt?: string
  agyVersion?: string
}

export interface RunFile {
  meta: RunMeta
  cases: Record<string, CaseRecord>
}

export function loadRunFile(path: string): RunFile | null {
  return existsSync(path) ? (JSON.parse(readFileSync(path, 'utf8')) as RunFile) : null
}

// ---------------------------------------------------------------- chạy

export interface RunEvalOptions {
  config: EvalConfig
  /** 'incident' chỉ dùng được khi config là 'incident'. */
  variant: 'draft' | 'clean' | 'both'
  cases: readonly CapstoneCase[]
  incidents?: readonly IncidentSpec[]
  outFile: string
  binaryPath: string
  modelId?: string
  today: string
  timeoutMs?: number
  concurrency?: number
  spawnFn?: RunReviewerOptions['spawnFn']
  commit?: string
  agyVersion?: string
  /** Chỉ chạy các kịch bản có mã nằm trong danh sách này (mặc định tất cả). */
  only?: readonly string[]
  signal?: AbortSignal
  log?: (line: string) => void
}

const iso = (t: number): string => new Date(t).toISOString()
const tenths = (ms: number): number => Math.round(ms / 100) / 10

function save(file: string, run: RunFile): void {
  writeFileSync(file, JSON.stringify(run, null, 1))
}

interface Unit {
  key: string
  variant: CaseRecord['variant']
  evalCase: EvalCase
  incidents?: string[]
  incidentTexts?: string[]
}

function unitsFor(o: RunEvalOptions): Unit[] {
  const pick = (c: { id: string }): boolean => !o.only?.length || o.only.includes(c.id)
  if (o.config === 'incident') {
    return (o.incidents ?? []).flatMap((inc) => {
      const base = o.cases.find((c) => c.id === inc.appliesTo)
      if (!base || !pick(inc)) return []
      const texts = incidentTexts(inc)
      // Theo su-co-mau.json mới: sự cố áp lên dự thảo gốc (có lỗi cài sẵn), đúng như người dùng sẽ nạp.
      return [{ key: inc.id, variant: 'incident' as const, evalCase: base, incidents: texts, incidentTexts: texts }]
    })
  }
  return o.cases.flatMap((c) => {
    if (!pick(c)) return []
    const out: Unit[] = []
    if (o.variant !== 'clean') out.push({ key: c.id, variant: 'draft', evalCase: c })
    if (o.variant !== 'draft') out.push({ key: `${c.id}-sach`, variant: 'clean', evalCase: cleanVariant(c) })
    return out
  })
}

export async function runEval(o: RunEvalOptions): Promise<RunFile> {
  const log = o.log ?? ((): void => {})
  const existing = loadRunFile(o.outFile)
  const run: RunFile = existing ?? {
    meta: {
      config: o.config,
      variant: o.config === 'incident' ? 'incident' : o.variant,
      model: o.modelId ?? '(mặc định của agy)',
      today: o.today,
      concurrency: o.concurrency ?? 2,
      timeoutMs: o.timeoutMs ?? 240_000,
      commit: o.commit,
      startedAt: iso(Date.now()),
      agyVersion: o.agyVersion
    },
    cases: {}
  }
  if (existing && existing.meta.config !== o.config) {
    throw new Error(`Tệp ${o.outFile} là của cấu hình ${existing.meta.config}, không phải ${o.config}; dùng tệp mới.`)
  }
  const timeoutMs = o.timeoutMs ?? 240_000
  const concurrency = o.concurrency ?? 2
  const signal = o.signal ?? new AbortController().signal

  const callAgent = async <T>(
    prompt: string,
    schema: object,
    parse: (x: unknown) => T | null
  ): Promise<{ value?: T; error?: string; seconds: number; startedAt: string; endedAt: string; usage?: AgyUsage }> => {
    const t0 = Date.now()
    let usage: AgyUsage | undefined
    try {
      const value = await runStructured<T>({
        binaryPath: o.binaryPath,
        prompt,
        modelId: o.modelId,
        timeoutMs,
        signal,
        spawnFn: o.spawnFn,
        schema,
        parse,
        onUsage: (u) => (usage = u)
      })
      return { value, seconds: tenths(Date.now() - t0), startedAt: iso(t0), endedAt: iso(Date.now()), usage }
    } catch (err) {
      return {
        error: String(err instanceof Error ? err.message : err).slice(0, 300),
        seconds: tenths(Date.now() - t0),
        startedAt: iso(t0),
        endedAt: iso(Date.now()),
        usage
      }
    }
  }

  for (const unit of unitsFor(o)) {
    const rec: CaseRecord = run.cases[unit.key] ?? {
      caseId: unit.evalCase.id,
      variant: unit.variant,
      agents: {},
      ...(unit.incidentTexts ? { incidentTexts: unit.incidentTexts } : {})
    }
    run.cases[unit.key] = rec
    const material: ReviewMaterial = {
      title: unit.evalCase.title,
      content: unit.evalCase.content,
      attachments: [],
      today: o.today,
      nonce: `eval-${unit.key}`,
      incidents: unit.incidents
    }
    const todo = agentIdsFor(o.config).filter((a) => !rec.agents[a]?.findings)
    const caseStart = Date.now()
    rec.startedAt ??= iso(caseStart)
    const queue = [...todo]
    const worker = async (): Promise<void> => {
      for (let a = queue.shift(); a; a = queue.shift()) {
        const prompt =
          a === SINGLE_ID ? buildSingleAgentPrompt(material) : buildReviewerPrompt(a as ReviewerId, material)
        log(`${unit.key}/${a} …`)
        const r = await callAgent<RawFinding[]>(prompt, REVIEW_SCHEMA, parseFindings)
        rec.agents[a] = {
          ...(r.value ? { findings: r.value } : { error: r.error }),
          seconds: r.seconds,
          startedAt: r.startedAt,
          endedAt: r.endedAt,
          promptChars: prompt.length,
          ...(r.usage ? { usage: r.usage } : {})
        }
        log(`${unit.key}/${a} ${r.value ? `${r.value.length} góp ý` : `LỖI ${r.error}`} (${r.seconds}s)`)
        save(o.outFile, run)
      }
    }
    await Promise.all(Array.from({ length: Math.min(concurrency, todo.length) }, worker))

    if (configHasChair(o.config) && !rec.chair?.minutes) {
      const done = agentIdsFor(o.config).filter((a) => rec.agents[a]?.findings)
      if (done.length > 0) {
        const merged = mergedFor(unit.evalCase.content, rec, o.config)
        const failed = agentIdsFor(o.config).filter((a) => !rec.agents[a]?.findings) as ReviewerId[]
        const prompt = buildChairPrompt(material, merged.findings, failed)
        log(`${unit.key}/chair …`)
        const r = await callAgent<unknown>(prompt, MINUTES_SCHEMA, (x) => x ?? null)
        const minutes = r.value === undefined ? null : parseMinutes(r.value, merged.findings, failed)
        rec.chair = {
          ...(r.value !== undefined ? { raw: r.value } : {}),
          ...(minutes ? { minutes } : { error: r.error ?? 'Chủ tọa không trả biên bản đúng khuôn.' }),
          seconds: r.seconds,
          startedAt: r.startedAt,
          endedAt: r.endedAt,
          ...(r.usage ? { usage: r.usage } : {})
        }
        save(o.outFile, run)
      }
    }
    rec.endedAt = iso(Date.now())
    // Chỉ cộng thời gian của lần chạy này khi cả đợt chạy liền; chạy bù thì giữ số đo đầu nếu có.
    rec.seconds = todo.length > 0 || !rec.seconds ? tenths(Date.now() - caseStart) : rec.seconds
    save(o.outFile, run)
  }
  run.meta.endedAt = iso(Date.now())
  save(o.outFile, run)
  return run
}

// ---------------------------------------------------------------- chấm

/** Tên tác nhân trong tệp kết quả → vai dùng khi gộp (tác nhân đơn gộp như `content`, không hạ bậc pháp lý). */
const asReviewer = (agent: string): ReviewerId => (agent === SINGLE_ID ? 'content' : (agent as ReviewerId))

export function mergedFor(content: string, rec: CaseRecord, config: EvalConfig): ReturnType<typeof mergeFindings> {
  const results = agentIdsFor(config)
    .filter((a) => rec.agents[a]?.findings)
    .map((a) => ({ reviewer: asReviewer(a), findings: rec.agents[a].findings! }))
  return mergeFindings(content, results)
}

export interface ExtraFinding {
  id: string
  agent: string
  severity: string
  problem: string
  quote: string
}

export interface TokenSum {
  input: number
  output: number
  thinking: number
  cacheRead: number
  total: number
  /** Số lượt có số liệu / tổng lượt. */
  measured: number
  calls: number
}

export interface CaseScore {
  key: string
  variant: CaseRecord['variant']
  planted: number
  caught: string[]
  missed: string[]
  autoFixable: string[]
  /** Lỗi → tác nhân có góp ý khớp. */
  hitBy: Record<string, string[]>
  /** Số góp ý thô (trước gộp), sau gộp, bị bỏ vì trích sai. */
  rawTotal: number
  mergedTotal: number
  dropped: number
  extras: ExtraFinding[]
  mustFixExtras: number
  legalUnverified: number
  failedAgents: string[]
  chairFailed: boolean
  chairUnknownIds: number
  seconds?: number
  agentSeconds: Record<string, number>
  tokens: TokenSum
}

export function sumTokens(rec: CaseRecord): TokenSum {
  const t: TokenSum = { input: 0, output: 0, thinking: 0, cacheRead: 0, total: 0, measured: 0, calls: 0 }
  const all = [...Object.values(rec.agents), ...(rec.chair ? [rec.chair] : [])]
  for (const a of all) {
    t.calls++
    if (a.usage?.totalTokens === undefined) continue
    t.measured++
    t.input += a.usage.inputTokens ?? 0
    t.output += a.usage.outputTokens ?? 0
    t.thinking += a.usage.thinkingTokens ?? 0
    t.cacheRead += a.usage.cacheReadTokens ?? 0
    t.total += a.usage.totalTokens
  }
  return t
}

export function scoreCase(evalCase: EvalCase & { errors: readonly (PlantedError | CapstoneError)[] }, rec: CaseRecord, config: EvalConfig): CaseScore {
  const merged = mergedFor(evalCase.content, rec, config)
  const hitBy: Record<string, string[]> = {}
  const caught: string[] = []
  const missed: string[] = []
  const autoFixable: string[] = []
  for (const e of evalCase.errors) {
    const found = merged.findings.filter((f) => hits(evalCase.content, e, f))
    if (found.length) {
      caught.push(e.id)
      hitBy[e.id] = [...new Set(found.map((f) => f.reviewer))]
      if (found.some((f) => f.applicable)) autoFixable.push(e.id)
    } else missed.push(e.id)
  }
  const extras: ExtraFinding[] = merged.findings
    .filter((f) => !evalCase.errors.some((e) => hits(evalCase.content, e, f)))
    .map((f: ReviewFinding) => ({
      id: f.id,
      agent: rec.agents[SINGLE_ID] ? SINGLE_ID : f.reviewer,
      severity: f.severity,
      problem: f.problem,
      quote: f.quote
    }))
  const raw = Object.values(rec.agents).reduce((n, a) => n + (a.findings?.length ?? 0), 0)
  const priorities = (rec.chair?.raw as { priorities?: { findingId?: string }[] } | undefined)?.priorities
  const ids = new Set(merged.findings.map((f) => f.id))
  return {
    key: rec.caseId,
    variant: rec.variant,
    planted: evalCase.errors.length,
    caught,
    missed,
    autoFixable,
    hitBy,
    rawTotal: raw,
    mergedTotal: merged.findings.length,
    dropped: merged.dropped,
    extras,
    mustFixExtras: extras.filter((x) => x.severity === 'must_fix').length,
    legalUnverified: merged.findings.filter((f) => f.unverified).length,
    failedAgents: agentIdsFor(config).filter((a) => !rec.agents[a]?.findings),
    chairFailed: configHasChair(config) ? !rec.chair?.minutes : false,
    chairUnknownIds: Array.isArray(priorities) ? priorities.filter((p) => !p.findingId || !ids.has(p.findingId)).length : 0,
    seconds: rec.seconds,
    agentSeconds: Object.fromEntries(Object.entries(rec.agents).map(([k, v]) => [k, v.seconds])),
    tokens: sumTokens(rec)
  }
}

/** Số liệu tham chiếu của sự cố có xuất hiện trong chữ đầu ra không (mọi dạng viết 18.200.000 / 18,2 triệu). */
export function referenceMentioned(value: number, text: string): boolean {
  const digits = String(value)
  const dotted = digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.')
  const spaced = digits.replace(/\B(?=(\d{3})+(?!\d))/g, ' ')
  const plain = text.replace(/ /g, ' ')
  if (plain.includes(dotted) || plain.includes(spaced) || plain.includes(digits)) return true
  if (value >= 1_000_000 && value % 100_000 === 0) {
    const m = (value / 1_000_000).toString().replace('.', ',')
    return new RegExp(`${m.replace(',', '[,.]')}\\s*(triệu|tr\\b)`, 'i').test(plain)
  }
  return false
}
