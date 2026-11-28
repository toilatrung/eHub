/**
 * Lớp kết nối eOffice: tìm máy chủ MCP eOffice trên máy (đóng kèm app, hoặc phần phụ trợ đang cài)
 * và đăng ký nó với agy dưới tên `eoffice` (stdio, chạy cục bộ) để AI dùng các công cụ văn phòng
 * nâng cao: đọc/sửa Word có theo dõi thay đổi, Excel có tính công thức và định dạng, PowerPoint, PDF.
 * Hiện phần phụ trợ là bộ công cụ bên ngoài người dùng tự cài — xem ./externalBackend (TẠM THỜI).
 */
import { existsSync, readFileSync } from 'fs'
import { homedir } from 'os'
import { extname, join } from 'path'
import { parseAgyMcpList, type AgyMcpRunner } from './agyMcp'
import {
  EXTERNAL_CLI,
  EXTERNAL_EXE,
  EXTERNAL_INSTALL_DIR_NAME,
  EXTERNAL_LAUNCHER_FILE,
  EXTERNAL_MCP_ENV,
  LEGACY_MCP_SERVER_NAME
} from './externalBackend'

export const EOFFICE_MCP_SERVER_NAME = 'eoffice'

/**
 * Công cụ eOffice chạy hoàn toàn trên máy — được phép sẵn. KHÔNG gồm `search`, `image`, `media`
 * (gửi dữ liệu ra ngoài) và `selection` (đọc vùng chọn đang mở trong ứng dụng văn phòng).
 */
export const EOFFICE_LOCAL_TOOLS = [
  'info',
  'convert',
  'create_docx',
  'create_xlsx',
  'create_pdf',
  'create_pptx',
  'docs_read',
  'docs_apply',
  'docs_check',
  'merge',
  'pdf_read',
  'sheet_read',
  'sheet_apply',
  'sheet_check',
  'slides_read',
  'slides_apply',
  'slides_audit',
  'slides_render',
  'slides_check',
  'slides_replace',
  'render',
  'guide',
  'capabilities',
  'open',
  'deck_start',
  'deck_page',
  'deck_build',
  'deck_replace'
] as const

export interface EOfficeInstall {
  /** Tệp chạy của máy chủ MCP — chạy như Node với ELECTRON_RUN_AS_NODE=1. */
  exe: string
  /** Mã CLI/MCP. */
  cli: string
  source: 'bundled' | 'installed'
}

function fromInstallDir(dir: string, source: EOfficeInstall['source']): EOfficeInstall | null {
  const exe = join(dir, EXTERNAL_EXE)
  const cli = join(dir, EXTERNAL_CLI)
  return existsSync(exe) && existsSync(cli) ? { exe, cli, source } : null
}

export interface DetectOptions {
  /** Thư mục resources của app (process.resourcesPath) — dùng khi eOffice được đóng kèm. */
  resourcesPath?: string
  env?: NodeJS.ProcessEnv
  home?: string
}

let cached: { at: number; value: EOfficeInstall | null } | null = null

/** Tìm máy chủ eOffice: bản đóng kèm app → EOFFICE_DIR → phần phụ trợ đang cài (người dùng → cả máy). */
export function detectEOffice(opts: DetectOptions = {}): EOfficeInstall | null {
  const env = opts.env ?? process.env
  const home = opts.home ?? homedir()
  const candidates: Array<[string, EOfficeInstall['source']]> = []
  if (opts.resourcesPath) candidates.push([join(opts.resourcesPath, 'eoffice'), 'bundled'])
  if (env.EOFFICE_DIR) candidates.push([env.EOFFICE_DIR, 'installed'])
  // Phần phụ trợ ghi thư mục launcher (…\resources\cli) mỗi lần chạy.
  try {
    const launcher = readFileSync(join(home, EXTERNAL_LAUNCHER_FILE), 'utf8').trim()
    if (launcher) candidates.push([join(launcher, '..', '..'), 'installed'])
  } catch {
    // chưa chạy phần phụ trợ lần nào
  }
  if (env.LOCALAPPDATA) candidates.push([join(env.LOCALAPPDATA, 'Programs', EXTERNAL_INSTALL_DIR_NAME), 'installed'])
  if (env.ProgramFiles) candidates.push([join(env.ProgramFiles, EXTERNAL_INSTALL_DIR_NAME), 'installed'])
  for (const [dir, source] of candidates) {
    const found = fromInstallDir(dir, source)
    if (found) return found
  }
  return null
}

/** Như detectEOffice nhưng nhớ kết quả 60 giây (gọi trước mỗi lượt chat). */
export function detectEOfficeCached(opts: DetectOptions = {}): EOfficeInstall | null {
  const now = Date.now()
  if (cached && now - cached.at < 60_000) return cached.value
  cached = { at: now, value: detectEOffice(opts) }
  return cached.value
}

export function resetEOfficeCache(): void {
  cached = null
}

/** Tham số `agy mcp add` cho máy chủ eOffice (stdio). */
export function buildEOfficeMcpAddArgs(install: EOfficeInstall): string[] {
  return [
    'mcp',
    'add',
    ...EXTERNAL_MCP_ENV.flatMap((e) => ['--env', e]),
    EOFFICE_MCP_SERVER_NAME,
    install.exe,
    install.cli,
    'mcp'
  ]
}

/**
 * Đăng ký (hoặc sửa đăng ký) máy chủ `eoffice` với agy cho khớp bản đang có trên máy, và gỡ
 * đăng ký tên cũ của bản trước. Không có máy chủ eOffice → gỡ đăng ký cũ (nếu có) để agy không gọi một máy chủ không tồn tại.
 */
export async function syncEOfficeMcpRegistration(
  install: EOfficeInstall | null,
  runner: AgyMcpRunner
): Promise<{ ok: boolean; registered: boolean; changed: boolean; reason?: string }> {
  try {
    const { stdout } = await runner.execAgy(['mcp', 'list'])
    const entries = parseAgyMcpList(stdout)
    let legacyRemoved = false
    if (entries.some((e) => e.name === LEGACY_MCP_SERVER_NAME)) {
      await runner.execAgy(['mcp', 'remove', LEGACY_MCP_SERVER_NAME]).catch(() => undefined)
      legacyRemoved = true
    }
    const entry = entries.find((e) => e.name === EOFFICE_MCP_SERVER_NAME)
    if (!install) {
      if (entry) {
        await runner.execAgy(['mcp', 'remove', EOFFICE_MCP_SERVER_NAME]).catch(() => undefined)
        return { ok: true, registered: false, changed: true }
      }
      return { ok: true, registered: false, changed: legacyRemoved }
    }
    const target = entry?.target.toLowerCase() ?? ''
    const matches =
      entry &&
      entry.status === 'enabled' &&
      target.includes(install.exe.toLowerCase()) &&
      target.includes(install.cli.toLowerCase())
    if (matches) return { ok: true, registered: true, changed: legacyRemoved }
    if (entry) await runner.execAgy(['mcp', 'remove', EOFFICE_MCP_SERVER_NAME]).catch(() => undefined)
    await runner.execAgy(buildEOfficeMcpAddArgs(install))
    return { ok: true, registered: true, changed: true }
  } catch (err) {
    return { ok: false, registered: false, changed: false, reason: err instanceof Error ? err.message : String(err) }
  }
}

const WORD_EXTS = new Set(['.docx', '.doc', '.odt'])
const SLIDE_EXTS = new Set(['.pptx', '.ppt', '.odp'])
const SHEET_EXTS = new Set(['.xlsx', '.xlsm', '.xls', '.ods', '.csv'])

/** Gợi ý gửi kèm prompt khi có máy chủ eOffice: công cụ nào cho loại tệp nào. */
export function describeEOfficeTools(attachmentPaths: string[], available: boolean): string | null {
  if (!available) return null
  const exts = new Set(attachmentPaths.map((p) => extname(p).toLowerCase()))
  const hints: string[] = []
  if ([...exts].some((e) => WORD_EXTS.has(e))) {
    hints.push('Word: `docs_read` để đọc theo khối, `docs_apply` để sửa giữ nguyên định dạng (track=true để hiện theo dõi thay đổi), lưu bản mới bằng out="<tên>-AI.docx".')
  }
  if ([...exts].some((e) => SLIDE_EXTS.has(e))) {
    hints.push('PowerPoint: `slides_read`, `slides_apply`, `slides_audit` (kiểm tra tràn chữ), `slides_render` (xem ảnh trang).')
  }
  if (exts.has('.pdf')) {
    hints.push('PDF: `pdf_read` để đọc chữ (kể cả tiếng Việt), `convert` để chuyển sang Word/Excel.')
  }
  if ([...exts].some((e) => SHEET_EXTS.has(e))) {
    hints.push('Excel cần giữ màu/kẻ khung hoặc tính lại công thức phức tạp (VLOOKUP…): dùng `sheet_apply` với out="<tên>-AI.xlsx".')
  }
  hints.push('Tạo tệp mới: `create_docx` (từ nội dung), `create_xlsx`, `create_pptx`.')
  return (
    '[Bộ công cụ văn phòng eOffice (máy chủ MCP `eoffice`, chạy trên máy) đã sẵn sàng — gọi thẳng theo tham số, gọi `guide` nếu cần hướng dẫn. ' +
    hints.join(' ') +
    ' KHÔNG ghi đè tệp gốc của người dùng: luôn ghi ra tệp mới qua tham số out.]'
  )
}
