/**
 * Giao thức ACP (Agent Client Protocol) của `agy acp`: JSON-RPC 2.0, mỗi thông điệp một dòng (NDJSON)
 * qua stdio. Các dạng thông điệp dưới đây được QUAN SÁT từ agy 1.5.31 chạy thật (xem
 * docs/acp-quan-sat-agy-1.5.31.md); tài liệu chính thức chưa mô tả đầy đủ.
 */
import type { AgyStreamEvent, SendPromptPayload, ToolCallBlock, UsageStats } from '@ehub/shared/types'
import { DESKTOP_MCP_TOOLS } from '../desktop/desktopMcpServer'
import { OFFICE_MCP_TOOLS } from '@ehub/eoffice/officeMcpTools'
import { EOFFICE_LOCAL_TOOLS } from '@ehub/eoffice/eofficeConnector'
import { UNATTENDED_READ_TOOLS } from './unattended'

/** Thông điệp JSON-RPC thô (chỉ các trường ứng dụng dùng). */
export interface AcpMessage {
  jsonrpc?: string
  id?: number | string | null
  method?: string
  params?: Record<string, unknown>
  result?: Record<string, unknown>
  error?: { code?: number; message?: string; data?: unknown }
}

export interface AcpToolCallRaw {
  sessionUpdate?: string
  toolCallId?: string
  name?: string
  args?: Record<string, unknown>
  status?: string
  kind?: string
  title?: string
  rawInput?: Record<string, unknown>
  rawOutput?: unknown
  content?: Array<{
    type?: string
    content?: { type?: string; text?: string }
    path?: string
    newText?: string
  }>
}

export interface AcpUpdateContext {
  conversationId: string
  messageId: string
  /** Số thứ tự bước công cụ ứng với `toolCallId` (cấp mới nếu chưa có). */
  toolIndexFor: (toolCallId: string) => number
}

export function parseAcpLine(line: string): AcpMessage | null {
  const trimmed = line.trim()
  if (!trimmed.startsWith('{')) return null
  try {
    const parsed = JSON.parse(trimmed) as AcpMessage
    return parsed && typeof parsed === 'object' ? parsed : null
  } catch {
    return null
  }
}

export function stepIndexOf(messageId: unknown): number {
  if (typeof messageId !== 'string') return 0
  const m = /(\d+)\s*$/.exec(messageId)
  return m ? Number(m[1]) : 0
}

export function mapAcpUsage(raw: unknown): UsageStats | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const u = raw as Record<string, unknown>
  const n = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0)
  return {
    inputTokens: n(u.inputTokens),
    outputTokens: n(u.outputTokens),
    thinkingTokens: n(u.thoughtTokens),
    cacheReadTokens: n(u.cachedReadTokens),
    totalTokens: n(u.totalTokens)
  }
}

function normalizeToolState(status: unknown): ToolCallBlock['state'] {
  if (status === 'completed') return 'DONE'
  if (status === 'failed') return 'ERROR'
  return 'ACTIVE'
}

function textOf(value: unknown): string | undefined {
  if (typeof value === 'string') return value
  if (value && typeof value === 'object') {
    const o = value as Record<string, unknown>
    if (typeof o.output === 'string') return o.output
    if (typeof o.text === 'string') return o.text
  }
  return undefined
}

/** Kết quả của công cụ: ưu tiên `rawOutput`, sau đó nội dung văn bản / bản vá trong `content`. */
export function extractToolOutput(update: AcpToolCallRaw): string | undefined {
  const raw = textOf(update.rawOutput)
  if (raw) return raw
  for (const c of update.content ?? []) {
    if (c.type === 'content' && typeof c.content?.text === 'string') return c.content.text
    if (c.type === 'diff' && typeof c.path === 'string') return `Đã ghi tệp ${c.path}`
  }
  return undefined
}

/** Dịch một `session/update` của ACP sang các sự kiện của giao diện (cùng AgyStreamEvent với stream-json). */
export function mapAcpUpdate(update: Record<string, unknown>, ctx: AcpUpdateContext): AgyStreamEvent[] {
  const { conversationId, messageId } = ctx
  const kind = update.sessionUpdate
  switch (kind) {
    case 'agent_message_chunk': {
      const content = update.content as { type?: string; text?: string } | undefined
      if (content?.type !== 'text' || !content.text) return []
      return [
        {
          type: 'text_delta',
          conversationId,
          messageId,
          delta: content.text,
          stepIndex: stepIndexOf(update.messageId)
        }
      ]
    }
    case 'agent_thought_chunk': {
      const content = update.content as { type?: string; text?: string } | undefined
      if (content?.type !== 'text' || !content.text) return []
      return [
        {
          type: 'thinking_delta',
          conversationId,
          messageId,
          delta: content.text,
          stepIndex: stepIndexOf(update.messageId)
        }
      ]
    }
    case 'tool_call':
    case 'tool_call_update': {
      const tool = update as AcpToolCallRaw
      if (!tool.toolCallId) return []
      const toolCall: ToolCallBlock = {
        stepIndex: ctx.toolIndexFor(tool.toolCallId),
        toolName: tool.name ?? tool.title ?? 'tool',
        parameters: tool.args ?? tool.rawInput,
        output: extractToolOutput(tool),
        state: normalizeToolState(tool.status)
      }
      return [{ type: 'tool_update', conversationId, messageId, toolCall }]
    }
    case 'session_info_update': {
      const title = typeof update.title === 'string' ? update.title.trim() : ''
      return title ? [{ type: 'session_title', conversationId, messageId, title }] : []
    }
    case 'usage_update': {
      const used = update.used
      const size = update.size
      if (typeof used !== 'number' || typeof size !== 'number') return []
      return [{ type: 'usage_update', conversationId, messageId, used, size }]
    }
    default:
      // available_commands_update, current_mode_update, config_option_update, user_message_chunk
      // (phát lại khi session/load) và các dạng chưa gặp: bỏ qua.
      return []
  }
}

// ---- Phê duyệt công cụ ----

export type PermissionDecision = 'allow' | 'deny' | 'ask'

export interface AcpPermissionOption {
  optionId: string
  name?: string
  kind?: string
}

const DESKTOP_TOOL_NAMES = new Set(DESKTOP_MCP_TOOLS.map((t) => t.name))
const OFFICE_TOOL_NAMES = new Set(OFFICE_MCP_TOOLS.map((t) => t.name))
const EOFFICE_TOOL_NAMES = new Set<string>(EOFFICE_LOCAL_TOOLS)

/** Tên công cụ MCP có thể kèm tiền tố máy chủ (`egovai-desktop/xlsx_read`, `mcp_x_xlsx_read`…). */
function toolNameCandidates(name: string | undefined): string[] {
  if (!name) return []
  const out = new Set<string>([name])
  out.add(name.split(/[/:.]/).pop() ?? name)
  return [...out]
}

function nameInSet(name: string | undefined, set: Set<string>): boolean {
  const cands = toolNameCandidates(name)
  if (cands.some((c) => set.has(c))) return true
  // Tiền tố dạng `mcp_<máy chủ>_<công cụ>`.
  if (name) for (const t of set) if (name.endsWith(`_${t}`)) return true
  return false
}

/**
 * Quyết định ban đầu cho một yêu cầu cấp quyền của lõi. `ask` = hiện hộp thoại cho cán bộ.
 * Thay cho `--dangerously-skip-permissions`: công cụ nguy hiểm không bao giờ được tự duyệt.
 */
export function decidePermission(
  tool: { name?: string; kind?: string },
  payload: Pick<SendPromptPayload, 'unattended' | 'computerUseEnabled' | 'mode'>
): PermissionDecision {
  const kind = tool.kind ?? ''
  const readOnly = kind === 'read' || kind === 'search' || kind === 'think'
  const isDesktop = nameInSet(tool.name, DESKTOP_TOOL_NAMES)
  const isOffice = nameInSet(tool.name, OFFICE_TOOL_NAMES) || nameInSet(tool.name, EOFFICE_TOOL_NAMES)

  if (payload.unattended) {
    // Không có người duyệt: chỉ đọc.
    if (readOnly) return 'allow'
    const cands = toolNameCandidates(tool.name)
    if ((isDesktop || isOffice) && cands.some((c) => UNATTENDED_READ_TOOLS.has(c))) return 'allow'
    return 'deny'
  }

  if (isDesktop) {
    if (payload.computerUseEnabled) return 'allow' // máy chủ egovai-desktop tự hỏi xác nhận từng thao tác
    return toolNameCandidates(tool.name).includes('desktop_ask_user') ? 'allow' : 'deny'
  }
  if (isOffice) return 'allow'
  if (readOnly) return 'allow'
  if (kind === 'edit' && payload.mode === 'accept-edits') return 'allow'
  return 'ask'
}

/** Chọn phương án trả lời cho lõi: cho phép/từ chối (một lần hoặc luôn trong phiên). */
export function pickPermissionOption(
  options: AcpPermissionOption[] | undefined,
  allow: boolean,
  always = false
): string | null {
  const list = options ?? []
  const want = allow ? (always ? ['allow_always', 'allow_once'] : ['allow_once', 'allow_always']) : ['reject_once', 'reject_always']
  for (const k of want) {
    const found = list.find((o) => o.kind === k)
    if (found) return found.optionId
  }
  const byId = list.find((o) => o.optionId === (allow ? 'allow' : 'deny'))
  return byId?.optionId ?? null
}

// ---- Tham số chạy ----

export function buildAcpArgs(payload: SendPromptPayload): string[] {
  const args = ['acp']
  if (payload.useSandbox) args.push('--sandbox')
  const seen = new Set<string>([payload.projectPath.toLowerCase()])
  for (const dir of payload.globalSkillDirs ?? []) {
    const key = dir.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    args.push('--add-dir', dir)
  }
  return args
}

/** Khoá phiên ACP: đổi khoá thì phải mở tiến trình mới (đối số dòng lệnh khác). */
export function buildAcpSessionKey(binaryPath: string, payload: SendPromptPayload): string {
  return JSON.stringify({
    binaryPath,
    projectPath: payload.projectPath.toLowerCase(),
    useSandbox: Boolean(payload.useSandbox),
    dirs: (payload.globalSkillDirs ?? []).map((d) => d.toLowerCase()).sort()
  })
}

/** Lệnh `/goal`, `/compact`, `/schedule` của lõi phải được gửi nguyên văn, không kèm lời mở đầu. */
export const AGENT_SLASH_COMMANDS = ['goal', 'compact', 'schedule'] as const

export function isAgentSlashCommand(prompt: string): boolean {
  return /^\/(goal|compact|schedule)(\s|$)/.test(prompt.trim())
}

export function acpThoughtLevel(effort: SendPromptPayload['effort']): string | null {
  switch (effort) {
    case 'low':
    case 'medium':
    case 'high':
    case 'xhigh':
      return effort
    case 'max':
      return 'xhigh'
    default:
      return null
  }
}
