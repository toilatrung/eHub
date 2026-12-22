import type { Edition } from '@ehub/shared/edition'

const edition: Edition = {
  id: 'gov',
  productName: 'eGovAI',
  appName: 'GoogleAI',
  // Dữ liệu của các bản eGovAI đã phát hành nằm ở %APPDATA%\egovai-desktop (tên gói cũ) — giữ nguyên.
  userDataDir: 'egovai-desktop',
  // Tên & cổng đã dùng từ các bản trước — giữ nguyên để không phải đăng ký lại với agy.
  mcpServerName: 'egovai-desktop',
  mcpPort: 47821,
  requiresEhubId: true,
  // Máy chủ eHub ID thử nghiệm (Vercel + MongoDB Atlas). Người dùng vẫn đổi được trong Cài đặt.
  ehubIdUrl: 'https://ehubid-api.vercel.app',
  tagline: 'Trợ lý AI cho cán bộ, công chức',
  updateRepo: 'toilatrung/eHub',
  installerPrefix: 'eGovAI-Setup-',
  audience: 'cán bộ, công chức cơ quan nhà nước'
}

export default edition
