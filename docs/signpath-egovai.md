# Hồ sơ đăng ký SignPath Foundation cho eGovAI

## Phạm vi đề nghị ký

- Kho công khai `toilatrung/eHub`, giấy phép MIT. Sản phẩm đăng ký là ứng dụng eGovAI cho Windows x64 và bộ cài GitHub Releases.
- Ứng viên v0.3.2 dựng bằng `pnpm package:egovai`. Bộ cài trong `apps/egovai/dist/`, stage ở `apps/egovai/build/`.
- `agy.exe` là CLI mã đóng của Google, cần cho tính năng AI. Ở lần dùng đầu, eGovAI hiện màn hình "Tải gói tài nguyên" (có ghi điều khoản và nút Để sau) rồi tự tải CLI bản mới nhất từ Google. Ứng dụng kiểm tra SHA-512, Authenticode của Google LLC và phiên bản thực thi trước khi đặt tệp vào `%LOCALAPPDATA%\agy\bin`. CI và bộ cài eGovAI không tải CLI. CLI cài riêng được quản lý riêng với eGovAI.
- Bản thẩm định chưa ký. Sau khi được duyệt, chạy workflow ở chế độ ký, kiểm tra mọi PE và cài thử bản đã ký trên Windows 11 bật Smart App Control.

## Nội dung điền hồ sơ

> eGovAI is a maintained MIT-licensed Windows desktop application for Vietnamese office workflows, including Word drafting and Excel editing. We request signing for the Windows x64 eGovAI installer and its eligible executable components built by GitHub Actions in the public toilatrung/eHub repository.
>
> The candidate installer and signing artifacts exclude Google's proprietary Antigravity CLI. The CLI is a separate runtime dependency required for AI features. On first run the app shows a resource-pack screen that states the Google terms, offers a "Later" button, and automatically installs or updates the CLI from Google's distribution service. The app verifies the vendor-provided SHA-512 and Google's Authenticode signature before installing it per user. We do not ask SignPath to sign the CLI.
>
> Could you confirm whether this runtime dependency is permitted in your OSS program? Please also confirm the eligible signing scope for the PE inventory, particularly the icon-modified Electron executable, Electron DLLs, and the prebuilt Apache-2.0 agent-desktop helper. We can provide the unsigned installer, CI run and PE inventory for review.

Nộp qua [trang Apply](https://signpath.org/apply). Chép liên kết commit, CI run và phiên bản ứng viên đã phát hành theo hình thức mà SignPath yêu cầu. Nếu dự án chưa có bản đã phát hành với đúng cấu trúc này, hỏi SignPath họ có chấp nhận bản chuyển đổi đang thẩm định hay yêu cầu một bản phát hành công khai trước. Chỉ điền lời ghi công “Free code signing provided by SignPath.io, certificate by SignPath Foundation” sau khi được duyệt. [Điều kiện SignPath Foundation](https://signpath.org/terms)

## CI và các bước cần chủ dự án xác nhận

1. **Thẩm định trước khi gửi ký.** Workflow **Build & ký bộ cài eGovAI** mặc định build bản unsigned và lưu artifact `egovai-signpath-review` cùng `egovai-signpath-pe-inventory`. Cần chạy từ nguồn đã push để lấy URL GitHub Actions. Cần nêu rõ `pnpm deploy --legacy` đóng gói các phụ thuộc chạy sau bước cài workspace bằng lockfile, và gửi danh sách tệp thực tế của lần build để SignPath đối chiếu.
2. **Cần xác nhận phạm vi PE.** Build hiện dùng bản Electron upstream được đổi icon, DLL Electron và các tệp native có sẵn trong gói phụ thuộc. SignPath phân biệt việc đưa binary mã mở upstream vào bộ cài với ký lại các binary đó. Danh sách PE phải được SignPath duyệt trước khi kích hoạt hai mẫu XML trong `.signpath/artifact-configurations/`. Nếu mẫu rộng `app/**` vượt phạm vi được duyệt, thu hẹp mẫu và cung cấp PE có chữ ký upstream hợp lệ hoặc nguồn build thích hợp trước khi ký bộ cài. [Điều kiện SignPath Foundation](https://signpath.org/terms)
3. **Sau khi được duyệt.** Thiết lập project slug `eGovAI`, policy `release-signing`, nguồn GitHub Actions có xác minh xuất xứ, quy trình phê duyệt thủ công và cấu hình artifact được duyệt. Đặt secret `SIGNPATH_API_TOKEN` và variable `SIGNPATH_ORGANIZATION_ID` trong GitHub Actions, rồi chọn `sign_with_signpath`. Chủ dự án xác nhận MFA, quyền tác giả, quyền rà soát và người duyệt ký. [Tích hợp GitHub của SignPath](https://docs.signpath.io/trusted-build-systems/github)
4. **Kiểm tra bản đã ký.** Workflow từ chối ghép nếu còn PE chưa có chữ ký hợp lệ. Kiểm tra thêm chữ ký bộ cài, checksum, rồi cài trên máy Windows 11 bật SAC. Thử cả máy sạch, máy có agy cài sẵn, nút **Để sau** và luồng tải lại sau lỗi mạng. Dùng dữ liệu giả lập khi thử chat đăng nhập. Giữ tùy chọn tải lên GitHub Release tắt cho tới khi nghiệm thu.
5. **Cần xác nhận quyền tích hợp Google.** Tải CLI trực tiếp từ Google giải quyết việc đưa tệp mã đóng ra khỏi bộ cài. Quyền dùng eGovAI để gọi CLI và truy cập Antigravity cần xác nhận riêng với Google. [Điều khoản Antigravity](https://antigravity.google/terms)
