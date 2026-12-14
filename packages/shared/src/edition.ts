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
  /** Tên ứng dụng Electron (`app.setName`, xuất hiện trong User-Agent mặc định). */
  appName: string
  /**
   * Thư mục dữ liệu người dùng: %APPDATA%\<userDataDir> (dự án, hội thoại, cài đặt).
   * Ghim tường minh vì mặc định Electron lấy theo tên gói trong package.json (@ehub/<app>).
   * KHÔNG đổi giá trị của ấn bản đã phát hành, nếu không người dùng mất dữ liệu cũ.
   */
  userDataDir: string
  /**
   * Tên máy chủ MCP desktop đăng ký với agy và cổng ưu tiên. Mỗi ấn bản một tên/cổng riêng để
   * cài nhiều app trên cùng máy không ghi đè đăng ký của nhau trong cấu hình agy.
   */
  mcpServerName: string
  mcpPort: number
  /** Dòng giới thiệu ngắn dưới tên sản phẩm. */
  tagline: string
  /** Kho GitHub "owner/repo" để kiểm tra bản cập nhật; null = tắt cập nhật tự động. */
  updateRepo: string | null
  /** Tên tệp bộ cài trên GitHub Release, VD "eGovAI-Setup-" (+ version + ".exe"). */
  installerPrefix: string
  /**
   * true: bắt buộc đăng nhập bằng eHub ID đã được cấp dịch vụ; bỏ hẳn đăng nhập và thông tin
   * tài khoản Google trên giao diện.
   */
  requiresEhubId?: boolean
  /** Địa chỉ máy chủ eHub ID đóng sẵn trong bộ cài; người dùng nhập địa chỉ khác thì dùng địa chỉ đó. */
  ehubIdUrl?: string
  /** Đối tượng người dùng, chèn vào lời nhắc hệ thống. */
  audience: string
  /** Quy tắc riêng của ấn bản, nối vào lời nhắc soạn thảo (VD mẫu giáo án cho giáo viên). */
  extraPromptRules?: string
  /**
   * Ghi đè chuỗi giao diện theo ấn bản (gộp sâu vào i18n/vi.json, en.json của lõi).
   * Mọi chữ "eGovAI" trong chuỗi lõi được thay bằng productName trước khi gộp.
   */
  i18n?: { vi?: Record<string, unknown>; en?: Record<string, unknown> }
}
