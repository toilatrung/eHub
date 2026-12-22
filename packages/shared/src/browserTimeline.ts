/**
 * Logic thuần cho tab Trình duyệt "nhìn thấy AI làm việc" (Giai đoạn 3 kế hoạch v0.3):
 * dòng thời gian tra cứu, chip nguồn trong câu trả lời, nhịp gõ từng ký tự, quyền điều khiển.
 * Không phụ thuộc Electron / React để chạy được cả ở main, renderer và test.
 */

export type BrowserStepKind = 'search' | 'open' | 'read' | 'click' | 'fill'

/** Ai đang cầm quyền điều khiển trình duyệt tích hợp. */
export type BrowserControl = 'ai' | 'user'

/** Sự kiện thô do main / renderer phát, chưa có id. */
export interface BrowserStepInput {
  kind: BrowserStepKind
  /** search: từ khóa · open: URL · read: số ký tự · click/fill: nhãn phần tử. */
  detail: string
  /** Trang tương ứng với bước này; bấm vào bước sẽ quay lại trang đó. */
  url: string
  at?: number
}

export interface BrowserStep {
  id: number
  kind: BrowserStepKind
  label: string
  url: string
  at: number
}

/** Chuỗi console mà trang tích hợp phát ra khi người dùng tự bấm/gõ vào webview. */
export const USER_INPUT_SENTINEL = '__EGOVAI_USER_INPUT__'

export const MAX_BROWSER_STEPS = 30

export function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./i, '')
  } catch {
    return url
  }
}

/** 3200 → "3.200" (cách ngăn nghìn của tiếng Việt, không phụ thuộc ICU của máy). */
export function formatCount(n: number): string {
  const v = Math.max(0, Math.round(Number.isFinite(n) ? n : 0))
  return String(v).replace(/\B(?=(\d{3})+(?!\d))/g, '.')
}

function clip(text: string, max: number): string {
  const t = text.replace(/\s+/g, ' ').trim()
  return t.length > max ? `${t.slice(0, max - 1)}…` : t
}

export function describeStep(input: BrowserStepInput): string {
  switch (input.kind) {
    case 'search':
      return `Đã tìm “${clip(input.detail, 48)}”`
    case 'open':
      return `Mở ${hostOf(input.detail || input.url)}`
    case 'read':
      return `Đọc ${formatCount(Number(input.detail))} ký tự`
    case 'click':
      return input.detail.trim() ? `Bấm “${clip(input.detail, 40)}”` : 'Bấm một phần tử'
    case 'fill':
      return input.detail.trim() ? `Điền “${clip(input.detail, 40)}”` : 'Điền một ô nhập'
  }
}

/**
 * Thêm một bước vào dòng thời gian. Bỏ qua bước trùng hệt bước cuối (cùng nhãn và cùng trang)
 * và giữ tối đa `max` bước mới nhất.
 */
export function pushStep(
  steps: readonly BrowserStep[],
  input: BrowserStepInput,
  max = MAX_BROWSER_STEPS
): BrowserStep[] {
  const label = describeStep(input)
  const last = steps[steps.length - 1]
  if (last && last.label === label && last.url === input.url) return [...steps]
  const id = (last?.id ?? 0) + 1
  const next = [...steps, { id, kind: input.kind, label, url: input.url, at: input.at ?? Date.now() }]
  return next.length > max ? next.slice(next.length - max) : next
}

// ---------------------------------------------------------------------------------------------
// Chip nguồn trong câu trả lời
// ---------------------------------------------------------------------------------------------

export interface WebSource {
  url: string
  host: string
  title: string
}

interface ToolCallLike {
  toolName: string
  parameters?: Record<string, unknown>
}

const READ_TOOL_NAMES = new Set(['read_url_content', 'read_url', 'fetch_url', 'web_fetch', 'web_open'])
const MAX_SOURCES = 6

function canonicalUrl(url: string): string {
  return url.replace(/#.*$/, '').replace(/\/+$/, '')
}

function isCitableUrl(url: string): boolean {
  let u: URL
  try {
    u = new URL(url)
  } catch {
    return false
  }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return false
  const host = u.hostname.toLowerCase()
  if (host === 'localhost' || host === '127.0.0.1' || host === '[::1]') return false
  // Trang kết quả tìm kiếm không phải nguồn.
  if (/(^|\.)google\.[a-z.]+$/.test(host) && u.pathname.startsWith('/search')) return false
  return true
}

function trimUrlTail(url: string): string {
  return url.replace(/[)\].,;:!?'"”’»]+$/, '')
}

/**
 * Lấy các trang web đã được dùng làm nguồn: trang AI đã mở/đọc bằng công cụ và các liên kết
 * có trong câu trả lời. Mục có tiêu đề (liên kết markdown) được ưu tiên hơn tên miền trơn.
 */
export function extractWebSources(
  toolCalls: readonly ToolCallLike[] | undefined,
  content: string,
  max = MAX_SOURCES
): WebSource[] {
  const titles = new Map<string, string>()
  const order: string[] = []
  const urls = new Map<string, string>()

  const add = (rawUrl: string, title?: string): void => {
    const url = trimUrlTail(rawUrl.trim())
    if (!isCitableUrl(url)) return
    const key = canonicalUrl(url)
    if (!urls.has(key)) {
      urls.set(key, url)
      order.push(key)
    }
    const t = title?.replace(/\s+/g, ' ').trim()
    if (t && !titles.has(key)) titles.set(key, t)
  }

  for (const tc of toolCalls ?? []) {
    const name = tc.toolName.toLowerCase().split('/').pop() ?? ''
    const isReadTool = [...READ_TOOL_NAMES].some((n) => name === n || name.endsWith(`_${n}`))
    if (!isReadTool) continue
    const p = tc.parameters ?? {}
    for (const k of ['Url', 'url', 'URL', 'uri']) {
      const v = p[k]
      if (typeof v === 'string' && v.trim()) {
        add(v)
        break
      }
    }
  }

  const text = content ?? ''
  const mdLink = /\[([^\]\n]{1,160})\]\((https?:\/\/[^\s)]+)\)/g
  let m: RegExpExecArray | null
  while ((m = mdLink.exec(text)) !== null) add(m[2], m[1])
  const stripped = text.replace(mdLink, ' ')
  const bare = /https?:\/\/[^\s<>()[\]]+/g
  while ((m = bare.exec(stripped)) !== null) add(m[0])

  return order.slice(0, Math.max(1, max)).map((key) => {
    const url = urls.get(key) as string
    const host = hostOf(url)
    const title = titles.get(key)
    return { url, host, title: title && title.toLowerCase() !== host ? clip(title, 60) : host }
  })
}

// ---------------------------------------------------------------------------------------------
// Gõ từng ký tự
// ---------------------------------------------------------------------------------------------

/**
 * Nhịp gõ cho `web_fill`: mỗi tick gõ `chunk` ký tự cách nhau `delayMs`. Văn bản dài được gõ
 * theo cụm để tổng thời gian không vượt `maxTotalMs` (AI không bị chậm khi điền cả đoạn dài).
 */
export function planTyping(
  length: number,
  opts: { perCharMs?: number; maxTotalMs?: number } = {}
): { chunk: number; delayMs: number; totalMs: number } {
  const perCharMs = opts.perCharMs ?? 28
  const maxTotalMs = opts.maxTotalMs ?? 1800
  const len = Math.max(0, Math.floor(length))
  if (len === 0) return { chunk: 1, delayMs: perCharMs, totalMs: 0 }
  const natural = len * perCharMs
  if (natural <= maxTotalMs) return { chunk: 1, delayMs: perCharMs, totalMs: natural }
  const chunk = Math.ceil(natural / maxTotalMs)
  return { chunk, delayMs: perCharMs, totalMs: Math.ceil(len / chunk) * perCharMs }
}

export const AI_PAUSED_MESSAGE =
  'Người dùng đang tự thao tác trên trình duyệt tích hợp nên AI đã tạm dừng. ' +
  'Không thao tác thêm; hãy báo người dùng bấm "Trả quyền cho AI" rồi mới tiếp tục.'
