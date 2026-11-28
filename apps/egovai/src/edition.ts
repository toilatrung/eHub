import type { Edition } from '@ehub/shared/edition'

const edition: Edition = {
  id: 'gov',
  productName: 'eGovAI',
  // Giữ nguyên tên cũ: dữ liệu người dùng đã phát hành nằm ở %APPDATA%\GoogleAI.
  appName: 'GoogleAI',
  tagline: 'Trợ lý AI cho cán bộ, công chức',
  updateRepo: 'toilatrung/eGovAI',
  installerPrefix: 'eGovAI-Setup-',
  audience: 'cán bộ, công chức cơ quan nhà nước'
}

export default edition
