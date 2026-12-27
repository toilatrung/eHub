import type { DocVersion } from './docVersions'
import type { SavedReview } from './review'

export interface AgyModel {
  id: string
  name: string
}

/** Chọn mô hình nhanh (loại Flash) nếu tài khoản có hỗ trợ; ưu tiên flash-medium / flash-low. */
export function pickFastComputerUseModel(models: AgyModel[]): AgyModel | null {
  const flashModels = models.filter(
    (m) => /flash/i.test(m.id) || /flash/i.test(m.name)
  )
  if (flashModels.length === 0) return null
  return (
    flashModels.find((m) => /medium/i.test(m.id)) ??
    flashModels.find((m) => /low/i.test(m.id)) ??
    flashModels[0]
  )
}

export interface AccountProfile {
  displayName: string
  email: string
  source: 'oauth' | 'custom' | 'system'
}

export interface QuotaBucket {
  id: string
  name: string
  window: string
  remainingFraction: number
  resetTime?: string
  description?: string
}

export interface QuotaGroup {
  name: string
  description?: string
  buckets: QuotaBucket[]
}

export interface AccountQuota {
  description?: string
  groups: QuotaGroup[]
  fetchedAt: number
}

export interface ComputerUseStatus {
  installed: boolean
  binaryPath: string | null
  binDir: string | null
  version: string | null
  platform: string | null
  accessibilityGranted: boolean
  supportedSurfaces: string[]
  browserAvailable?: boolean
  browserName?: string | null
  error?: string
}

export interface DesktopWindowItem {
  id: string
  app: string
  title: string
}

export interface InteractionRequest {
  id: string
  /** Hội thoại phát sinh yêu cầu (huy hiệu "Chờ duyệt" trên thanh bên). */
  conversationId?: string
  kind: 'approval' | 'question'
  title: string
  message: string
  toolName?: string
  details?: Record<string, unknown>
  options?: string[]
  allowMultiple?: boolean
  allowAttachments?: boolean
  createdAt: number
}

export interface InteractionResponse {
  id: string
  approved: boolean
  alwaysAllowSession?: boolean
  selectedOptions?: string[]
  contextNote?: string
  attachedFiles?: string[]
}

export interface AgyStatus {
  installed: boolean
  binaryPath: string | null
  version: string | null
  authenticated: boolean
  models: AgyModel[]
  account?: AccountProfile | null
  error?: string
}

export interface OAuthFlowEvent {
  stage: 'started' | 'url' | 'needs_input' | 'success' | 'error' | 'cancelled'
  message?: string
  url?: string
  email?: string
  logLine?: string
}

export type SkillScope = 'global' | 'project'

export interface SkillItem {
  id: string
  code?: string
  name: string
  title: string
  description: string
  category: string
  folder: string
  sopPath: string
  sopFullPath?: string
  rootPath?: string
  scope: SkillScope
  packName?: string
  source: 'router' | 'agents' | 'global'
}

export interface GlobalSkillSource {
  id: string
  name: string
  path: string
  addedAt: number
  skillCount: number
}

export interface ProjectWorkspace {
  id: string
  name: string
  path: string
  lastOpenedAt: number
  hasIndexRouter?: boolean
  hasAgentsSkills?: boolean
  skillCount?: number
}

export interface AttachedItem {
  type: 'file' | 'folder' | 'image'
  path: string
  name: string
}

export interface ToolCallBlock {
  stepIndex: number
  toolName: string
  parameters?: Record<string, unknown>
  output?: string
  state: 'ACTIVE' | 'DONE' | 'ERROR'
  durationSeconds?: number
}

export interface UsageStats {
  inputTokens: number
  outputTokens: number
  thinkingTokens: number
  cacheReadTokens: number
  totalTokens: number
}

export interface ChatMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
  createdAt: number
  attachments?: AttachedItem[]
  activeSkill?: {
    id: string
    code?: string
    title: string
  }
  toolCalls?: ToolCallBlock[]
  thinkingSeconds?: number
  thinkingTokens?: number
  usage?: UsageStats
  status?: 'streaming' | 'done' | 'error' | 'aborted'
  error?: string
  /** Ghi chú trạng thái từ ứng dụng (VD "máy chủ quá tải, đã chuyển sang mô hình nhanh"). */
  statusNote?: string
  /** statusNote chỉ là ghi chú tạm (đang thử lại), xoá khi lượt hoàn tất. */
  statusNoteTransient?: boolean
}

export interface Conversation {
  id: string
  projectId: string
  title: string
  agyConversationId?: string
  createdAt: number
  updatedAt: number
  modelId?: string
  pinned?: boolean
  /**
   * Tiêu đề do lõi AI gợi ý (ACP `session_info_update`). Chỉ lưu, KHÔNG tự thay tiêu đề: lõi đặt
   * tên theo toàn bộ lời nhắc đầu (kể cả phần hướng dẫn của ứng dụng) nên thường lệch nội dung.
   */
  aiTitle?: string
  /** Mức dùng ngữ cảnh gần nhất do lõi báo (ACP `usage_update`). */
  contextUsage?: { used: number; size: number }
  /**
   * Văn bản trên tab Tài liệu khác bản AI đã biết (người dùng tự sửa, hoặc có chỗ sửa không
   * áp được) — lượt gửi kế tiếp kèm toàn văn hiện tại rồi xoá cờ.
   */
  docUnsynced?: boolean
  /** Các bản văn bản cũ (chụp trước mỗi lượt AI sửa) để so sánh và quay lại. */
  docVersions?: DocVersion[]
  /** Kết quả đợt thẩm định gần nhất (đã kiểm tra, có giới hạn kích thước) để mở lại sau. */
  reviewResult?: SavedReview
  messages: ChatMessage[]
}

export type ExecutionMode = 'default' | 'plan' | 'accept-edits'
export type ReasoningEffort = 'low' | 'medium' | 'high' | 'xhigh' | 'max'
export type WritingTone = 'formal_admin' | 'concise_executive' | 'detailed_legal'

export interface AgencyRulesProfile {
  enabled: boolean
  parentAgency: string
  agencyName: string
  departmentName: string
  locationName: string
  defaultSignerRole: string
  defaultSignerName: string
  staffName: string
  staffRole: string
  enforceDecree30: boolean
  supportPartyDocs: boolean
  writingTone: WritingTone
  verifyLegalStatus: boolean
  noFabricatedData: boolean
  askBeforeCritical: boolean
  commonLegalRefs: string
  customRules: string
}

export const DEFAULT_AGENCY_PROFILE: AgencyRulesProfile = {
  enabled: true,
  parentAgency: '',
  agencyName: '',
  departmentName: '',
  locationName: '',
  defaultSignerRole: 'CHỦ TỊCH',
  defaultSignerName: '',
  staffName: '',
  staffRole: '',
  enforceDecree30: true,
  supportPartyDocs: true,
  writingTone: 'formal_admin',
  verifyLegalStatus: true,
  noFabricatedData: true,
  askBeforeCritical: true,
  commonLegalRefs: 'Nghị định 30/2020/NĐ-CP',
  customRules: ''
}

export interface AppSettings {
  language: 'vi' | 'en'
  theme: 'dark' | 'light'
  preferVietnameseReplies: boolean
  /** Mô hình cụ thể (Cài đặt › Nâng cao). Rỗng = dùng "Chế độ AI" bên dưới. */
  defaultModelId: string
  effort: ReasoningEffort
  mode: ExecutionMode
  /** Chế độ AI đơn giản cho cán bộ: Nhanh / Cân bằng / Chuyên sâu. */
  aiPreset?: 'fast' | 'balanced' | 'deep'
  /** Dòng mô hình chọn ở khung chat (VD "gemini-4-hydrogen"); rỗng = theo Chế độ AI. */
  modelFamily?: string
  useSandbox: boolean
  computerUseEnabled: boolean
  fastModelForComputerUse?: boolean
  resourcesReady: boolean
  /** Máy chủ eHub ID. Đặt rồi thì phải đăng nhập mới dùng được ứng dụng. Rỗng = tắt. */
  ehubIdUrl?: string
  accountDisplayName?: string
  accountEmail?: string
  agencyProfile?: AgencyRulesProfile
  globalSkillSources?: GlobalSkillSource[]
  /** Days to keep conversations (0 = keep forever). Pruned on app startup; pinned ones are kept. */
  historyRetentionDays: number
  /** Check GitHub for a new eGovAI release on startup and every 6 hours (default on). */
  autoUpdateCheck?: boolean
  /** Version the user chose "Bỏ qua phiên bản này" for — automatic checks stay silent for it. */
  skippedUpdateVersion?: string
  /**
   * Giao thức nói chuyện với lõi `agy`: `acp` (JSON-RPC, phê duyệt thật, mở lại phiên, huỷ) hoặc
   * `stream-json` (dự phòng, chạy `agy --print`). Trống = mặc định của ứng dụng.
   */
  agentProtocol?: AgentProtocol
  /** Số hội thoại chạy song song tối đa; vượt thì xếp hàng chờ (mặc định 4). */
  maxParallelConversations?: number
  /** Báo bằng thông báo Windows khi một hội thoại chạy nền hoàn thành (mặc định bật). */
  notifyOnDone?: boolean
}

export type AgentProtocol = 'acp' | 'stream-json'
/** Giao thức mặc định khi người dùng chưa chọn. */
export const DEFAULT_AGENT_PROTOCOL: AgentProtocol = 'acp'
export const DEFAULT_MAX_PARALLEL_CONVERSATIONS = 4

export interface EhubIdStatus {
  enabled: boolean
  user: { email: string; name: string; isAdmin: boolean } | null
  /** Thông tin cơ quan, cán bộ đã đồng bộ từ eHub ID lần gần nhất. */
  profile?: import('./ehubProfile').EhubProfileClaims
  /** Quản trị viên đã cấp dịch vụ AI cho tài khoản này. */
  activated: boolean
  error?: string
}

/** Release checker / updater state, pushed from main on `update:state`. */
export type UpdateStatus =
  | 'idle'
  | 'checking'
  | 'not-available'
  | 'available'
  | 'downloading'
  | 'verifying'
  | 'installing'
  | 'error'

export type UpdateErrorCode =
  | 'network'
  | 'rateLimit'
  | 'badResponse'
  | 'noAsset'
  | 'download'
  | 'checksum'
  | 'signature'
  | 'signatureCheck'
  | 'launch'
  | 'installFailed'
  | 'notPackaged'

export interface UpdateReleaseInfo {
  version: string
  name: string
  /** Release body (markdown). */
  notes: string
  htmlUrl: string
  publishedAt: string
  sizeBytes: number
}

export interface UpdateState {
  status: UpdateStatus
  currentVersion: string
  /** Installing is only possible in the packaged app; dev builds only check. */
  canInstall: boolean
  autoCheck: boolean
  latest?: UpdateReleaseInfo
  /** True when `latest` is the version the user chose to skip. */
  skipped?: boolean
  /** How the last check was started — the banner only pops up for new versions. */
  lastCheckManual?: boolean
  progress?: { received: number; total: number }
  errorCode?: UpdateErrorCode
  errorDetail?: string
  /** Lần cập nhật ở phiên trước hỏng: không tự cài lại ngay, tránh vòng lặp đóng/mở ứng dụng. */
  lastInstallFailed?: boolean
  lastCheckedAt?: number
}

/** Data-protection status of the local history file (shown in Settings). */
export interface StorageSecurityStatus {
  encrypted: boolean
  encryptionAvailable: boolean
  /** Writes are suspended because the existing file could not be read/decrypted (file left untouched). */
  writesBlocked: boolean
  loadError?: string
  prunedOnStartup: number
  filePath: string
  auditLogPath: string
}

export interface WorkspaceEntry {
  name: string
  relativePath: string
  fullPath: string
  isDirectory: boolean
}

export interface SendPromptPayload {
  conversationId: string
  messageId: string
  projectPath: string
  prompt: string
  agyConversationId?: string
  modelId?: string
  effort?: ReasoningEffort
  mode?: ExecutionMode
  useSandbox?: boolean
  computerUseEnabled?: boolean
  preferVietnameseReplies?: boolean
  agencyProfile?: AgencyRulesProfile
  globalSkillDirs?: string[]
  activeSkill?: SkillItem | null
  attachments?: AttachedItem[]
  /** Ngày hiện tại dạng "ngày 26 tháng 11 năm 2026" (mặc định tính ở tiến trình chính). */
  todayLabel?: string
  /** Máy chủ MCP `eoffice` đã đăng ký với agy (tiến trình chính tự điền). */
  eofficeAvailable?: boolean
  /** Không có người duyệt (tác vụ định kỳ): chỉ đọc, bỏ qua `mode` và điều khiển máy tính. */
  unattended?: boolean
}

export type AgyStreamEvent =
  | {
      type: 'init'
      conversationId: string
      messageId: string
      agyConversationId: string
      cwd?: string
      permissionMode?: string
      tools?: string[]
    }
  | {
      type: 'text_delta'
      conversationId: string
      messageId: string
      delta: string
      stepIndex: number
    }
  | {
      type: 'thinking_done'
      conversationId: string
      messageId: string
      stepIndex: number
      durationSeconds?: number
      thinkingTokens?: number
    }
  | {
      type: 'tool_update'
      conversationId: string
      messageId: string
      toolCall: ToolCallBlock
    }
  | {
      type: 'result'
      conversationId: string
      messageId: string
      agyConversationId?: string
      status: string
      response?: string
      durationSeconds?: number
      usage?: UsageStats
      /** Loại thao tác bị tự động từ chối vì không có người duyệt. */
      deniedActions?: string[]
    }
  | {
      type: 'error'
      conversationId: string
      messageId: string
      error: string
    }
  | {
      type: 'aborted'
      conversationId: string
      messageId: string
    }
  | {
      /** Thông báo tiến trình cho cán bộ (VD máy chủ quá tải, đã chuyển mô hình). */
      type: 'status'
      conversationId: string
      messageId: string
      message: string
      /** Mô hình đang trả lời sau khi chuyển (nếu có). */
      modelId?: string
      /** Mô hình mới viết TIẾP phần đang dở (không tách đoạn mới). */
      resume?: boolean
      /** Ghi chú tạm (đang thử lại/đang chờ) — ẩn đi khi lượt hoàn tất. */
      transient?: boolean
      /** Lượt đang xếp hàng chờ chỗ chạy (vượt số hội thoại song song tối đa). */
      queued?: boolean
    }
  | {
      /** Suy nghĩ của mô hình (ACP `agent_thought_chunk`), tách khỏi câu trả lời. */
      type: 'thinking_delta'
      conversationId: string
      messageId: string
      delta: string
      stepIndex: number
    }
  | {
      /** Tiêu đề hội thoại do lõi AI đặt (ACP `session_info_update`). */
      type: 'session_title'
      conversationId: string
      messageId: string
      title: string
    }
  | {
      /** Mức dùng ngữ cảnh (ACP `usage_update`): `used` trên tổng `size` token. */
      type: 'usage_update'
      conversationId: string
      messageId: string
      used: number
      size: number
    }

// ---- Phase 4: Document, Excel, Diff, AI WorkDir, Terminal, Scheduler & Customizations ----

export type DocKind = 'markdown' | 'text' | 'json' | 'docx' | 'excel' | 'pdf' | 'image' | 'unknown'

export interface ExcelSheetData {
  name: string
  rows: string[][]
}

export interface OpenedDocument {
  path: string
  name: string
  ext: string
  kind: DocKind
  mtimeMs: number
  sizeBytes: number
  textContent?: string
  htmlPreview?: string
  docxPlainText?: string
  sheets?: ExcelSheetData[]
  /** Bảng tính đầy đủ (công thức, kiểu số, gộp ô) cho trình bảng tính. */
  workbook?: WorkbookModel
  dataUrl?: string
  parseError?: string
  warnings?: string[]
}

// ---- Bảng tính đầy đủ cho trình bảng tính Univer ----

export interface WbCell {
  /** Giá trị (đã tính với ô công thức). */
  v?: string | number | boolean
  /** Công thức, không có dấu "=" đầu. */
  f?: string
  /** Định dạng số kiểu Excel (VD "dd/mm/yyyy", "0.0%", "#,##0"). Ngày tháng lưu dạng số serial + z. */
  z?: string
}

export interface WbMerge {
  r1: number
  c1: number
  r2: number
  c2: number
}

export interface WbSheet {
  name: string
  rowCount: number
  colCount: number
  /** cells[hàng][cột], chỉ số bắt đầu từ 0. */
  cells: Record<number, Record<number, WbCell>>
  merges: WbMerge[]
  /** Độ rộng cột theo số ký tự (wch). */
  colWidths: Record<number, number>
}

export interface WorkbookModel {
  sheets: WbSheet[]
}

/** Giá trị trước khi AI ghi — dùng cho nút Hoàn tác. */
export interface OfficeCellBefore {
  ref: string
  v?: string | number | boolean
  f?: string
}

/** Sự kiện AI vừa ghi tệp bảng tính qua công cụ xlsx_*. */
export interface OfficeWrittenEvent {
  path: string
  sheet: string
  changedRefs: string[]
  before: OfficeCellBefore[]
  createdNew: boolean
}

export interface GitFileChange {
  status: string
  path: string
  fullPath: string
  label: string
}

export interface AiWorkSession {
  name: string
  fullPath: string
  files: WorkspaceEntry[]
}

export interface AiWorkDirInfo {
  configured: boolean
  folderPath: string | null
  rulesFiles: WorkspaceEntry[]
  knowledgeFiles: WorkspaceEntry[]
  sessions: AiWorkSession[]
  error?: string
}

export interface TerminalOutputEvent {
  commandId: string
  stream: 'stdout' | 'stderr' | 'meta'
  data: string
  exitCode?: number
}

export interface ScheduledTask {
  id: string
  name: string
  projectId: string
  projectPath: string
  prompt: string
  intervalMinutes: number
  enabled: boolean
  createdAt: number
  lastRunAt?: number
  lastStatus?: 'success' | 'error' | 'running'
  lastOutput?: string
  nextRunAt?: number
}

export interface RuleFileEntry {
  name: string
  path: string
  scope: 'workspace' | 'global'
  exists: boolean
  content: string
}

export interface AntigravityCustomizations {
  cliSettingsPath: string
  cliSettingsExists: boolean
  cliSettingsJson: string
  mcpConfigPath: string
  mcpConfigExists: boolean
  mcpConfigJson: string
  hooksConfigPath: string
  hooksConfigExists: boolean
  hooksConfigJson: string
  rulesFiles: RuleFileEntry[]
}

export interface PersistedState {
  projects: ProjectWorkspace[]
  conversations: Conversation[]
  settings: AppSettings
  scheduledTasks: ScheduledTask[]
}

export const DEFAULT_SETTINGS: AppSettings = {
  language: 'vi',
  theme: 'light',
  preferVietnameseReplies: true,
  defaultModelId: '',
  effort: 'medium',
  mode: 'default',
  useSandbox: false,
  computerUseEnabled: true,
  fastModelForComputerUse: false,
  resourcesReady: false,
  agencyProfile: { ...DEFAULT_AGENCY_PROFILE },
  historyRetentionDays: 90,
  autoUpdateCheck: true,
  maxParallelConversations: DEFAULT_MAX_PARALLEL_CONVERSATIONS,
  notifyOnDone: true
}
