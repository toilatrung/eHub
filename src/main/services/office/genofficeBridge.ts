/**
 * Cầu nối GenOffice: dò bộ GenOffice trên máy (cài riêng, hoặc đóng kèm trong eGovAI) và đăng ký
 * máy chủ MCP `genoffice` (stdio, chạy cục bộ) với agy để AI dùng các công cụ văn phòng nâng cao:
 * đọc/sửa Word có theo dõi thay đổi, Excel có tính công thức và định dạng, PowerPoint, PDF.
 */
import { existsSync, readFileSync } from 'fs'
import { homedir } from 'os'
import { extname, join } from 'path'
import { parseAgyMcpList, type AgyMcpRunner } from '../desktop/desktopMcpServer'

export const GENOFFICE_MCP_SERVER_NAME = 'genoffice'

/**
 * Công cụ GenOffice chạy hoàn toàn trên máy — được phép sẵn. KHÔNG gồm `search`, `image`, `media`
 * (gửi dữ liệu ra ngoài) và `selection` (đọc vùng chọn đang mở trong ứng dụng GenOffice).
 */
export const GENOFFICE_LOCAL_TOOLS = [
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

export interface GenOfficeInstall {
  /** GenOffice.exe — chạy như Node với ELECTRON_RUN_AS_NODE=1. */
  exe: string
  /** genoffice.cjs — mã CLI/MCP. */
  cli: string
  source: 'bundled' | 'installed'
}

function fromInstallDir(dir: string, source: GenOfficeInstall['source']): GenOfficeInstall | null {
  const exe = join(dir, 'GenOffice.exe')
  const cli = join(dir, 'resources', 'cli', 'genoffice.cjs')
  return existsSync(exe) && existsSync(cli) ? { exe, cli, source } : null
}

export interface DetectOptions {
  /** Thư mục resources của eGovAI (process.resourcesPath) — dùng khi GenOffice được đóng kèm. */
  resourcesPath?: string
  env?: NodeJS.ProcessEnv
  home?: string
}

let cached: { at: number; value: GenOfficeInstall | null } | null = null

/** Tìm GenOffice: bản đóng kèm eGovAI → bản cài cho người dùng → bản cài cho cả máy. */
export function detectGenOffice(opts: DetectOptions = {}): GenOfficeInstall | null {
  const env = opts.env ?? process.env
  const home = opts.home ?? homedir()
  const candidates: Array<[string, GenOfficeInstall['source']]> = []
  if (opts.resourcesPath) candidates.push([join(opts.resourcesPath, 'genoffice'), 'bundled'])
  if (env.EGOVAI_GENOFFICE_DIR) candidates.push([env.EGOVAI_GENOFFICE_DIR, 'installed'])
  // GenOffice ghi thư mục launcher (…\resources\cli) mỗi lần chạy.
  try {
    const launcher = readFileSync(join(home, '.genoffice', 'launcher'), 'utf8').trim()
    if (launcher) candidates.push([join(launcher, '..', '..'), 'installed'])
  } catch {
    // chưa chạy GenOffice lần nào
  }
  if (env.LOCALAPPDATA) candidates.push([join(env.LOCALAPPDATA, 'Programs', 'GenOffice'), 'installed'])
  if (env.ProgramFiles) candidates.push([join(env.ProgramFiles, 'GenOffice'), 'installed'])
  for (const [dir, source] of candidates) {
    const found = fromInstallDir(dir, source)
    if (found) return found
  }
  return null
}

/** Như detectGenOffice nhưng nhớ kết quả 60 giây (gọi trước mỗi lượt chat). */
export function detectGenOfficeCached(opts: DetectOptions = {}): GenOfficeInstall | null {
  const now = Date.now()
  if (cached && now - cached.at < 60_000) return cached.value
  cached = { at: now, value: detectGenOffice(opts) }
  return cached.value
}

export function resetGenOfficeCache(): void {
  cached = null
}

/** Tham số `agy mcp add` cho máy chủ GenOffice (stdio). */
export function buildGenOfficeMcpAddArgs(install: GenOfficeInstall): string[] {
  return [
    'mcp',
    'add',
    '--env',
    'ELECTRON_RUN_AS_NODE=1',
    '--env',
    'GENOFFICE_MCP_COMPACT_SCHEMAS=1',
    GENOFFICE_MCP_SERVER_NAME,
    install.exe,
    install.cli,
    'mcp'
  ]
}

/**
 * Đăng ký (hoặc sửa đăng ký) máy chủ `genoffice` với agy cho khớp bản GenOffice đang có.
 * Không có GenOffice → gỡ đăng ký cũ (nếu có) để agy không gọi một máy chủ không tồn tại.
 */
export async function syncGenOfficeMcpRegistration(
  install: GenOfficeInstall | null,
  runner: AgyMcpRunner
): Promise<{ ok: boolean; registered: boolean; changed: boolean; reason?: string }> {
  try {
    const { stdout } = await runner.execAgy(['mcp', 'list'])
    const entry = parseAgyMcpList(stdout).find((e) => e.name === GENOFFICE_MCP_SERVER_NAME)
    if (!install) {
      if (entry) {
        await runner.execAgy(['mcp', 'remove', GENOFFICE_MCP_SERVER_NAME]).catch(() => undefined)
        return { ok: true, registered: false, changed: true }
      }
      return { ok: true, registered: false, changed: false }
    }
    const target = entry?.target.toLowerCase() ?? ''
    const matches =
      entry &&
      entry.status === 'enabled' &&
      target.includes(install.exe.toLowerCase()) &&
      target.includes(install.cli.toLowerCase())
    if (matches) return { ok: true, registered: true, changed: false }
    if (entry) await runner.execAgy(['mcp', 'remove', GENOFFICE_MCP_SERVER_NAME]).catch(() => undefined)
    await runner.execAgy(buildGenOfficeMcpAddArgs(install))
    return { ok: true, registered: true, changed: true }
  } catch (err) {
    return { ok: false, registered: false, changed: false, reason: err instanceof Error ? err.message : String(err) }
  }
}

const WORD_EXTS = new Set(['.docx', '.doc', '.odt'])
const SLIDE_EXTS = new Set(['.pptx', '.ppt', '.odp'])
const SHEET_EXTS = new Set(['.xlsx', '.xlsm', '.xls', '.ods', '.csv'])

/** Gợi ý gửi kèm prompt khi có GenOffice: công cụ nào cho loại tệp nào. */
export function describeGenOfficeTools(attachmentPaths: string[], available: boolean): string | null {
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
    '[Bộ công cụ văn phòng GenOffice (máy chủ MCP `genoffice`, chạy trên máy) đã sẵn sàng — gọi thẳng theo tham số, gọi `guide` nếu cần hướng dẫn. ' +
    hints.join(' ') +
    ' KHÔNG ghi đè tệp gốc của người dùng: luôn ghi ra tệp mới qua tham số out.]'
  )
}
