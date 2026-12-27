import { existsSync } from 'fs'

/**
 * Lời báo khi không khởi chạy được agy.exe. Windows trả ENOENT kèm tên agy.exe cả khi agy.exe còn nguyên
 * mà thư mục làm việc đã bị xóa hay đổi tên, nên phải tự kiểm tra thư mục trước.
 */
export function describeSpawnError(
  err: NodeJS.ErrnoException,
  binaryPath: string,
  cwd: string,
  exists: (path: string) => boolean = existsSync
): string {
  if (err.code === 'ENOENT') {
    if (!exists(cwd)) {
      return `Thư mục dự án không còn trên máy: ${cwd}. Thư mục có thể đã bị xóa, đổi tên hoặc nằm trên ổ đĩa chưa kết nối. Hãy khôi phục thư mục hoặc chọn dự án khác rồi thử lại.`
    }
    if (!exists(binaryPath)) {
      return `Không còn thấy lõi AI tại ${binaryPath}. Tệp có thể đã bị phần mềm diệt virus cách ly. Hãy khởi động lại eGovAI để tải lại lõi AI.`
    }
  }
  if (err.code === 'EPERM' || err.code === 'EACCES' || err.code === 'UNKNOWN') {
    return `Windows hoặc phần mềm diệt virus có thể đang chặn lõi AI (${err.code}): ${binaryPath}. Hãy nhờ quản trị máy kiểm tra tệp này.`
  }
  return `Không thể khởi chạy lõi AI: ${err.message}`
}
