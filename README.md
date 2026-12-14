<div align="center">

<img src="design/egovai-mark.svg" alt="eHub" width="112" height="112" />

# eHub

**Bộ ứng dụng AI trên máy tính, giao diện Tiếng Việt: cho cán bộ, cho giáo viên, và bộ công cụ văn phòng dùng chung**

Ba phần mềm cùng chạy trên một lõi chung (Electron, chạy trên lõi Google Antigravity chính thức `agy.exe`).

[![Phiên bản eGovAI](https://img.shields.io/github/v/release/toilatrung/eHub?label=eGovAI&color=B3121B)](https://github.com/toilatrung/eHub/releases/latest)
[![Nền tảng](https://img.shields.io/badge/Windows-10%20%7C%2011%20(64--bit)-0078D4)](https://github.com/toilatrung/eHub/releases/latest)
[![Giấy phép](https://img.shields.io/badge/gi%E1%BA%A5y%20ph%C3%A9p-MIT-F2C230)](LICENSE)
[![Ký số](https://img.shields.io/badge/k%C3%BD%20s%E1%BB%91-SignPath-2E7D32)](#code-signing-policy)

[**Tải eGovAI**](https://egovai.vercel.app) · [Bản phát hành](https://github.com/toilatrung/eHub/releases) · [Ghi chú phiên bản eGovAI](apps/egovai/docs/releases) · [Ký số bộ cài](docs/code-signing.md)

</div>

---

## Mục lục

- [Các phần mềm](#các-phần-mềm)
- [Cài đặt eGovAI](#cài-đặt-egovai)
- [Phát triển](#phát-triển)
- [Cấu trúc mã nguồn](#cấu-trúc-mã-nguồn)
- [Phát hành phiên bản mới](#phát-hành-phiên-bản-mới)
- [Code signing policy](#code-signing-policy)
- [Privacy policy](#privacy-policy)
- [Giấy phép](#giấy-phép)

## Các phần mềm

| Phần mềm | Dành cho | Thư mục | Trạng thái |
|---|---|---|---|
| **eGovAI** | Cán bộ, công chức: soạn văn bản hành chính theo NĐ 30/2020/NĐ-CP, xử lý Word/Excel/PDF, tra cứu web, điều khiển máy có kiểm soát, kho kỹ năng (SOP), tác vụ định kỳ | [`apps/egovai`](apps/egovai) | Đã phát hành (v0.3.0) |
| **eEduAI** | Giáo viên: kế hoạch bài dạy theo CV 5512, ra đề theo ma trận, phiếu học tập, văn bản tổ chuyên môn | [`apps/eeduai`](apps/eeduai) | Khung chạy được trên lõi chung; tính năng riêng theo mockup [`design/eeduai-studio.html`](design/eeduai-studio.html) đang làm |
| **eOffice** | Bộ ứng dụng & công cụ văn phòng cho AI (Word, Excel, PowerPoint, PDF), do eHub tự viết | [`apps/eoffice`](apps/eoffice), gói [`packages/eoffice`](packages/eoffice) | Công cụ `xlsx_*` và lớp kết nối MCP `eoffice` đã chạy; ứng dụng và máy chủ MCP tự viết chưa làm — xem [README của eOffice](apps/eoffice/README.md) |

Tính năng chung của eGovAI và eEduAI (lấy từ lõi): chat với AI, tab Tài liệu xem/sửa trực tiếp và xuất Word, sửa văn bản theo từng chỗ (`egov-edit`), điền chỗ trống theo vị trí, công cụ bảng tính `xlsx_*`, trình duyệt tích hợp, Interactive Prompt, tự chuyển mô hình khi máy chủ quá tải, nhật ký kiểm toán, chặn tài liệu mật.

## Cài đặt eGovAI

1. Tải bộ cài `eGovAI-Setup-<phiên bản>.exe` tại **[egovai.vercel.app](https://egovai.vercel.app)** hoặc trang [Releases](https://github.com/toilatrung/eHub/releases/latest).
2. Chạy bộ cài (Windows 10/11, 64-bit). Ở lần mở đầu tiên, eGovAI tự tải gói tài nguyên: cập nhật lên bản mới nhất và cài lõi AI `agy` của Google.
3. Mở eGovAI, đăng nhập tài khoản Google và chọn thư mục dự án để bắt đầu.

> [!NOTE]
> Windows 11 Smart App Control có thể chặn bản chưa ký số. Xem [docs/code-signing.md](docs/code-signing.md) để biết lý do và cách xử lý.

## Phát triển

**Yêu cầu:** Node.js 22+, pnpm 10, Windows 10/11. Đóng gói bộ cài cần thêm .NET Framework 4.x (`csc.exe`).

```powershell
pnpm install          # cài cho toàn bộ workspace (apps/*, packages/*)
pnpm dev:egovai       # chạy eGovAI ở chế độ phát triển (pnpm dev cũng là eGovAI)
pnpm dev:eeduai       # chạy eEduAI
pnpm test             # kiểm thử toàn bộ (vitest, ở gốc)
pnpm typecheck        # kiểm tra kiểu mọi gói
pnpm build            # build mọi app vào apps/<app>/out
pnpm package:egovai   # đóng gói bộ cài eGovAI vào apps/egovai/dist
```

Chạy nhanh bản eGovAI đã build: `apps\egovai\scripts\start-egovai.cmd`.

**Công nghệ:** pnpm workspaces · Electron 35 · React 19 · TypeScript · Zustand · Tailwind CSS 4 · electron-vite · Vitest.

## Cấu trúc mã nguồn

```text
eHub/
├── apps/
│   ├── egovai/                   # eGovAI — vỏ mỏng trên lõi chung
│   │   ├── src/edition.ts        # Ấn bản: tên, thư mục dữ liệu, MCP, kho cập nhật, lời nhắc riêng
│   │   ├── src/{main,preload,renderer}/  # Điểm vào, chỉ nạp @ehub/core
│   │   ├── electron.vite.config.ts
│   │   ├── installer/            # Bộ cài/gỡ cài (C#/WPF), script đóng gói (pnpm deploy), ký số
│   │   ├── scripts/              # Phát hành, khởi chạy nhanh
│   │   └── docs/releases/        # Ghi chú phát hành eGovAI
│   ├── eeduai/                   # eEduAI — vỏ mỏng + bảng màu, chuỗi giao diện, lời nhắc cho giáo viên
│   └── eoffice/                  # eOffice — ứng dụng văn phòng tự viết (khung), NOTICE ghi công
├── packages/
│   ├── core/                     # @ehub/core — lõi app Electron dùng chung
│   │   ├── src/main/             # Tiến trình chính: agent (agy), document, desktop (MCP), browser,
│   │   │                         # security, workspace, scheduler, update
│   │   ├── src/preload/          # Cầu nối IPC an toàn (window.googleAI)
│   │   ├── src/renderer/         # Giao diện React: chat, trình soạn thảo, stores, i18n, styles
│   │   └── tests/
│   ├── eoffice/                  # @ehub/eoffice — công cụ xlsx_*, mô hình bảng tính, lớp kết nối MCP eOffice
│   └── shared/                   # @ehub/shared — kiểu dữ liệu IPC, docBlocks, docEdits, draftMarkdown, Edition
├── docs/                         # Tài liệu chung (ký số, đề xuất, kế hoạch)
├── design/                       # Logo, mockup (eGovAI, eEduAI, eOffice studio)
├── site/                         # Trang giới thiệu eGovAI (HTML tĩnh, Vercel)
└── .github/workflows/            # CI: build & ký số bộ cài eGovAI
```

**Ấn bản (edition):** mỗi app khai báo `src/edition.ts`; lõi đọc qua bí danh `@ehub/edition` (cấu hình trong `electron.vite.config.ts` của app). Muốn thêm một app mới: sao chép `apps/eeduai`, đổi `edition.ts`, `package.json`, `index.html`.

**Quy ước:**

- Mã dùng chung đặt trong `packages/*`; app chỉ chứa phần riêng (ấn bản, giao diện riêng, bộ cài).
- `@ehub/shared` không phụ thuộc Electron; `@ehub/eoffice` không phụ thuộc `@ehub/core`.
- Service chỉ gọi nhau qua hàm/kiểu được export; kiểu dữ liệu đi qua IPC đặt ở `packages/shared/src/types.ts`.
- Mỗi thay đổi logic cần có kiểm thử trong `packages/<gói>/tests/` (vitest chạy với ấn bản eGovAI).
- **Không đổi** `userDataDir`, `mcpServerName` của ấn bản đã phát hành (người dùng sẽ mất dữ liệu / phải đăng ký lại MCP).

## Phát hành phiên bản mới

eGovAI:

1. Tăng `version` trong `apps/egovai/package.json`.
2. Viết ghi chú vào `apps/egovai/docs/releases/v<phiên bản>.md`.
3. Commit, rồi chạy:

   ```powershell
   pnpm release:egovai
   ```

Script [`apps/egovai/scripts/release.ps1`](apps/egovai/scripts/release.ps1) chạy kiểm thử, đóng gói bộ cài, tính SHA-256, tạo tag `v<phiên bản>`, đẩy lên GitHub và tạo Release kèm bộ cài. Mặc định script yêu cầu bộ cài được ký số hợp lệ — cấu hình theo [docs/code-signing.md](docs/code-signing.md) (hoặc thêm `-AllowUnsigned`).

eEduAI chưa có bộ cài và kênh phát hành riêng (`updateRepo: null` — tắt tự cập nhật).

Trang giới thiệu ở `site/` deploy lên Vercel bằng `npx vercel deploy --prod` trong thư mục `site`. Nút tải tự lấy bộ cài từ bản phát hành mới nhất nên không cần deploy lại khi ra phiên bản mới.

## Code signing policy

Bản eGovAI dành cho hồ sơ SignPath được dựng từ mã nguồn công khai trên [GitHub Actions](.github/workflows/release.yml). Dự án đang chuẩn bị đăng ký ký miễn phí với [SignPath Foundation](https://signpath.org). Xem [hồ sơ chuẩn bị](docs/signpath-egovai.md).

- Committers and reviewers: [thành viên của kho](https://github.com/toilatrung/eHub/graphs/contributors)
- Approvers: [toilatrung](https://github.com/toilatrung)

Khi chính sách ký được kích hoạt, Approver phê duyệt thủ công từng yêu cầu trên SignPath. Bộ cài không chứa `agy.exe`. Các tệp bên thứ ba có chữ ký hợp lệ giữ chữ ký gốc.

## Privacy policy

Các ứng dụng eHub không tự gửi dữ liệu người dùng đi đâu, trừ các trường hợp sau:

- Nội dung trò chuyện, tệp đính kèm và yêu cầu người dùng gửi cho AI được chuyển tới dịch vụ Google Antigravity thông qua lõi `agy.exe`, theo điều khoản của Google.
- Ở lần dùng đầu (hoặc khi thiếu lõi AI), eGovAI tự kết nối đến máy chủ Antigravity của Google để tải CLI bản mới nhất và kiểm tra chữ ký. CLI được cài riêng cho tài khoản Windows hiện tại, trong `%LOCALAPPDATA%\agy\bin`.
- Khi khởi động, eGovAI gọi GitHub API (`api.github.com/repos/toilatrung/eHub/releases/latest`, không kèm thông tin cá nhân) để kiểm tra phiên bản mới.
- Trình duyệt tích hợp chỉ truy cập các trang mà người dùng (hoặc AI theo yêu cầu của người dùng) mở.

Nhật ký kiểm toán và cài đặt được lưu cục bộ trên máy.

## Giấy phép

eGovAI, eEduAI và các gói `packages/*` phát hành theo [Giấy phép MIT](LICENSE). Ghi công nguồn tham khảo của eOffice: [apps/eoffice/NOTICE](apps/eoffice/NOTICE).
