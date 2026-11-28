import { closeSync, openSync, readSync, statSync } from 'fs'
import { homedir } from 'os'
import { join } from 'path'
import type { ReasoningEffort } from '../../../shared/types'

/**
 * Xử lý khi máy chủ mô hình báo quá tải (HTTP 503 "No capacity", 429...).
 *
 * agy.exe tự thử lại khoảng 60 giây/lần và KHÔNG báo gì ra stdout, nên cán bộ chỉ thấy
 * "Đang soạn thảo…" kéo dài vài phút. Ta đọc nhật ký phiên của agy để phát hiện sớm,
 * rồi nối tiếp CÙNG hội thoại (`--conversation`) bằng mô hình khác:
 * - Việc chính đã làm xong (đã có bước công cụ hoàn tất) → mô hình rẻ chỉ để tóm tắt.
 * - Chưa làm gì → một mô hình mạnh thuộc dòng khác để làm tiếp.
 */

/**
 * Các dạng thông báo quá tải / giới hạn tần suất đã gặp từ lõi agy và máy chủ mô hình
 * (gRPC UNAVAILABLE, HTTP 503/529/429, "No capacity", "Too Many Requests", "quota exceeded"...).
 */
const OVERLOAD_PATTERNS: RegExp[] = [
  /no capacity|insufficient capacity|at capacity|out of capacity/i,
  /resource[_ ]exhausted/i,
  /\b(?:http|status|code|error)[\s:=(]*(?:429|503|529)\b/i,
  /\((?:code|status)\s*(?:429|503|529)\)/i,
  /\b(?:429|503|529)\b[\s:-]*(?:too many requests|service unavailable|overloaded)/i,
  /service[_ ]unavailable|temporarily unavailable|server (?:is )?(?:busy|overloaded)/i,
  /too many requests|rate[- _]?limit(?:ed|s)?\b|quota (?:exceeded|exhausted)|exceeded (?:your )?(?:current )?quota/i,
  /overloaded|overload_error|model is (?:currently )?(?:busy|unavailable)/i,
  /\((?:unavailable)\b|transport error \(unavailable|\bUNAVAILABLE\b/,
  /quá tải|máy chủ (?:đang )?bận/i
]

export function isOverloadError(text: string | undefined | null): boolean {
  if (!text) return false
  return OVERLOAD_PATTERNS.some((re) => re.test(text))
}

/** Mã HTTP trong thông báo quá tải (để ghi chú ngắn cho cán bộ), VD "503". */
export function overloadCode(text: string): string | null {
  const m = text.match(/\b(429|503|529)\b/)
  return m ? m[1] : null
}

/**
 * Thời gian chờ trước lần thử thứ `attempt` (0 = lần chuyển đầu tiên, chuyển ngay).
 * Tăng gấp đôi mỗi lần, có trần.
 */
export function backoffDelayMs(attempt: number, baseMs: number, maxMs = 20000): number {
  if (attempt <= 0 || baseMs <= 0) return 0
  return Math.min(maxMs, baseMs * 2 ** (attempt - 1))
}

/** Thông báo cuối cho cán bộ khi đã thử hết mô hình mà máy chủ vẫn quá tải. */
export function friendlyOverloadError(rawError: string, triedModels: string[]): string {
  const tried = triedModels.map((m) => describeModel(m)).filter((m, i, a) => a.indexOf(m) === i)
  const code = overloadCode(rawError)
  return (
    'Máy chủ AI đang quá tải nên chưa hoàn tất được câu trả lời' +
    (tried.length > 1 ? ` (eGovAI đã thử lần lượt: ${tried.join(' → ')})` : '') +
    '. Phần đã trả lời ở trên được giữ nguyên. Vui lòng đợi 1–2 phút rồi bấm Gửi lại, ' +
    'hoặc chọn mô hình khác ở ô chọn mô hình.' +
    (code ? ` (Mã lỗi máy chủ: ${code})` : '')
  )
}

/** Thư mục nhật ký phiên mặc định của agy: ~/.gemini/antigravity-cli/brain */
export function defaultAgyBrainRoot(): string {
  return join(homedir(), '.gemini', 'antigravity-cli', 'brain')
}

export function agyTranscriptPath(brainRoot: string, agyConversationId: string): string {
  return join(brainRoot, agyConversationId, '.system_generated', 'logs', 'transcript.jsonl')
}

export function fileSizeOrZero(path: string): number {
  try {
    return statSync(path).size
  } catch {
    return 0
  }
}

/**
 * Đọc phần mới của transcript.jsonl kể từ `offset` và trả về các thông báo lỗi quá tải.
 * Tệp có thể bị ghi lại toàn bộ — nếu nhỏ hơn offset thì đọc lại từ đầu.
 */
export function readNewOverloadErrors(
  path: string,
  offset: number
): { errors: string[]; offset: number } {
  const size = fileSizeOrZero(path)
  if (size === 0) return { errors: [], offset }
  const start = size < offset ? 0 : offset
  if (size === start) return { errors: [], offset: start }

  let text = ''
  let fd: number | null = null
  try {
    fd = openSync(path, 'r')
    const buf = Buffer.alloc(size - start)
    readSync(fd, buf, 0, buf.length, start)
    text = buf.toString('utf8')
  } catch {
    return { errors: [], offset }
  } finally {
    if (fd !== null) closeSync(fd)
  }

  // Chỉ xử lý tới dòng hoàn chỉnh cuối cùng; phần dở dang đọc lại ở lần sau.
  const lastNewline = text.lastIndexOf('\n')
  if (lastNewline < 0) return { errors: [], offset: start }
  const complete = text.slice(0, lastNewline + 1)
  const consumed = Buffer.byteLength(complete, 'utf8')

  const errors: string[] = []
  for (const line of complete.split(/\r?\n/)) {
    if (!line.trim().startsWith('{')) continue
    try {
      const step = JSON.parse(line) as { type?: string; error?: string; content?: string }
      if (step.type !== 'ERROR_MESSAGE') continue
      const msg = step.error ?? step.content ?? ''
      if (isOverloadError(msg)) errors.push(msg)
    } catch {
      // bỏ qua dòng hỏng
    }
  }
  return { errors, offset: start + consumed }
}

/**
 * Mức suy luận đi kèm mã mô hình. agy từ chối khi `--effort` không khớp hậu tố
 * (VD `--model gemini-3.8-flash-medium --effort low`), nên lượt dự phòng lấy theo hậu tố,
 * còn mô hình không có hậu tố thì không truyền `--effort`.
 */
export function effortForModel(id: string): ReasoningEffort | undefined {
  const m = id.toLowerCase().match(/-(low|medium|high|xhigh|max)$/)
  return m ? (m[1] as ReasoningEffort) : undefined
}

/** "gemini-4-hydrogen-medium" → "gemini-4-hydrogen" (bỏ hậu tố mức suy luận). */
export function modelFamily(id: string): string {
  return id.toLowerCase().replace(/-(low|medium|high|xhigh|max|thinking)$/i, '')
}

const SUMMARY_PREFS = [
  'flash-medium',
  'flash-low',
  'flash-high',
  'flash',
  'hydrogen-low',
  'gpt-oss',
  'sonnet'
]

const STRONG_PREFS = [
  'hydrogen-medium',
  'hydrogen-high',
  'claude-sonnet',
  'claude-opus',
  'flash-high',
  'flash-medium',
  'gpt-oss'
]

/**
 * Xếp hạng mô hình dự phòng: theo danh sách ưu tiên trước, rồi các mô hình còn lại;
 * loại mọi mô hình cùng dòng với các mô hình đã thử (cùng dòng thường cùng cụm máy chủ quá tải).
 */
export function rankFallbackModels(
  tried: ReadonlyArray<string | undefined>,
  models: ReadonlyArray<{ id: string }>,
  prefs: string[]
): string[] {
  const triedFamilies = new Set(tried.filter((t): t is string => Boolean(t)).map(modelFamily))
  const candidates = models.filter((m) => !triedFamilies.has(modelFamily(m.id)))
  const ranked: string[] = []
  for (const pattern of prefs) {
    for (const m of candidates) {
      if (m.id.toLowerCase().includes(pattern) && !ranked.includes(m.id)) ranked.push(m.id)
    }
  }
  for (const m of candidates) if (!ranked.includes(m.id)) ranked.push(m.id)
  // Mỗi dòng chỉ giữ một đại diện để lần chuyển sau luôn sang cụm máy chủ khác.
  const seen = new Set<string>()
  return ranked.filter((id) => {
    const fam = modelFamily(id)
    if (seen.has(fam)) return false
    seen.add(fam)
    return true
  })
}

/** Mô hình rẻ, nhanh chỉ để viết câu trả lời/tóm tắt sau khi việc chính đã xong. */
export function pickSummaryModel(
  current: string | undefined,
  models: ReadonlyArray<{ id: string }>,
  tried: ReadonlyArray<string | undefined> = []
): string | null {
  return rankFallbackModels([current, ...tried], models, SUMMARY_PREFS)[0] ?? null
}

/** Mô hình mạnh thuộc dòng khác để làm tiếp khi chưa kịp làm bước nào. */
export function pickStrongFallbackModel(
  current: string | undefined,
  models: ReadonlyArray<{ id: string }>,
  tried: ReadonlyArray<string | undefined> = []
): string | null {
  return rankFallbackModels([current, ...tried], models, STRONG_PREFS)[0] ?? null
}

/**
 * - `summary`: việc chính (bước công cụ) đã xong, chưa viết gì → chỉ cần viết câu trả lời.
 * - `resume`: đang viết dở câu trả lời → viết TIẾP từ chỗ ngắt, không lặp lại.
 * - `continue`: chưa kịp làm gì → làm yêu cầu gần nhất.
 */
export type FallbackKind = 'summary' | 'continue' | 'resume'

export function chooseFallbackKind(didWork: boolean, textSoFar: string): FallbackKind {
  if (textSoFar.trim().length > 0) return 'resume'
  return didWork ? 'summary' : 'continue'
}

const RESUME_TAIL_CHARS = 2000

export function buildFallbackPrompt(kind: FallbackKind, textSoFar = ''): string {
  if (kind === 'summary') {
    return (
      '[Hệ thống eGovAI: Mô hình trước bị máy chủ báo quá tải khi đang viết câu trả lời. ' +
      'Các bước công việc ở lượt trên đã được thực hiện — KHÔNG làm lại những việc đã xong. ' +
      'Nếu còn bước nhỏ dở dang (ví dụ chưa chép tệp kết quả vào thư mục dự án) thì làm nốt; ' +
      'sau đó viết câu trả lời cuối cho người dùng bằng tiếng Việt, ngắn gọn: đã làm gì, tệp kết quả (kèm đường dẫn đầy đủ) và nội dung chính.]'
    )
  }
  if (kind === 'resume') {
    const tail =
      textSoFar.length > RESUME_TAIL_CHARS ? '…' + textSoFar.slice(-RESUME_TAIL_CHARS) : textSoFar
    const insideDocBlock = (textSoFar.match(/```/g) ?? []).length % 2 === 1
    return (
      '[Hệ thống eGovAI: Mô hình trước bị máy chủ báo quá tải khi ĐANG VIẾT câu trả lời; người dùng đã thấy phần đã viết (đoạn cuối trích bên dưới). ' +
      'Hãy viết TIẾP ngay từ chỗ bị ngắt, nối liền mạch với chữ cuối cùng — KHÔNG lặp lại bất kỳ phần nào đã viết, KHÔNG chào, KHÔNG giải thích việc bị ngắt. ' +
      'Các bước công cụ đã làm ở lượt trên thì KHÔNG làm lại.' +
      (insideDocBlock
        ? ' Chỗ ngắt đang nằm TRONG một khối ``` (văn bản đang soạn): tiếp tục nội dung khối và đóng khối bằng ``` khi xong, KHÔNG mở khối mới.'
        : '') +
      ']\n\n<<<PHẦN ĐÃ VIẾT\n' +
      tail +
      '\nHẾT PHẦN ĐÃ VIẾT>>>'
    )
  }
  return (
    '[Hệ thống eGovAI: Mô hình trước bị máy chủ báo quá tải trước khi kịp xử lý. ' +
    'Hãy thực hiện yêu cầu ở tin nhắn gần nhất của người dùng phía trên, tuân thủ các hướng dẫn đã nêu.]'
  )
}

export function describeModel(id: string | undefined): string {
  return id && id.trim() ? id : 'mặc định'
}
