/**
 * TẠM THỜI — phần phụ trợ bên ngoài cho máy chủ MCP eOffice.
 *
 * Trong lúc eOffice (bản tự viết của eHub) chưa có bản dựng, lớp kết nối eOffice dùng một bộ công cụ
 * văn phòng mã mở mà người dùng TỰ CÀI trên máy (không đóng kèm trong bộ cài eHub). Mọi đường dẫn và
 * tên tệp riêng của bộ công cụ đó chỉ nằm trong tệp này; khi eOffice có bản dựng, thay các hằng số
 * dưới đây bằng của eOffice (eOffice.exe, resources/cli/eoffice.cjs) và xoá phần còn lại.
 * Nguồn tham khảo: xem apps/eoffice/NOTICE.
 */
import { join } from 'path'

/** Tên tệp chạy và tệp CLI/MCP bên trong thư mục cài. */
export const EXTERNAL_EXE = 'GenOffice.exe'
export const EXTERNAL_CLI = join('resources', 'cli', 'genoffice.cjs')

/** Tệp ghi thư mục launcher, nằm trong thư mục người dùng (bộ công cụ tự ghi mỗi lần chạy). */
export const EXTERNAL_LAUNCHER_FILE = join('.genoffice', 'launcher')

/** Thư mục cài mặc định (theo người dùng / cho cả máy). */
export const EXTERNAL_INSTALL_DIR_NAME = 'GenOffice'

/** Tên đăng ký MCP cũ (bản eGovAI trước) — được gỡ khỏi agy khi đăng ký tên `eoffice`. */
export const LEGACY_MCP_SERVER_NAME = 'genoffice'

/** Biến môi trường bật chế độ gọn lược đồ công cụ của máy chủ MCP bên ngoài. */
export const EXTERNAL_MCP_ENV = ['ELECTRON_RUN_AS_NODE=1', 'GENOFFICE_MCP_COMPACT_SCHEMAS=1']
