import { app } from 'electron'
import { join } from 'path'
import edition from '@ehub/edition'

// Phải chạy TRƯỚC mọi lần đọc app.getPath('userData') — vì vậy là import đầu tiên của main/index.ts.
// Mặc định Electron đặt thư mục dữ liệu theo tên gói trong package.json; trong monorepo eHub tên gói
// là @ehub/<app>, nên ghim tường minh theo ấn bản để không mất dữ liệu của các bản đã phát hành.
app.setPath('userData', join(app.getPath('appData'), edition.userDataDir))
