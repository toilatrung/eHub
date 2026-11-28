/**
 * Ấn bản (edition) của một ứng dụng trong eHub. Mỗi app (apps/egovai, apps/eeduai…) khai báo
 * một đối tượng `Edition` trong `src/edition.ts`; lõi chung đọc nó qua bí danh `@ehub/edition`
 * (cấu hình trong electron.vite.config.ts của từng app).
 */
export interface Edition {
  /** Mã ngắn, dùng để rẽ nhánh hành vi khi cần. */
  id: 'gov' | 'edu' | 'office'
  /** Tên sản phẩm hiển thị (tiêu đề cửa sổ, giới thiệu…). */
  productName: string
  /**
   * Tên ứng dụng Electron (`app.setName`) — quyết định thư mục dữ liệu %APPDATA%\<appName>.
   * KHÔNG đổi giá trị của ấn bản đã phát hành, nếu không người dùng mất dữ liệu cũ.
   */
  appName: string
  /** Dòng giới thiệu ngắn dưới tên sản phẩm. */
  tagline: string
  /** Kho GitHub "owner/repo" để kiểm tra bản cập nhật; null = tắt cập nhật tự động. */
  updateRepo: string | null
  /** Tên tệp bộ cài trên GitHub Release, VD "eGovAI-Setup-" (+ version + ".exe"). */
  installerPrefix: string
  /** Đối tượng người dùng, chèn vào lời nhắc hệ thống. */
  audience: string
}
