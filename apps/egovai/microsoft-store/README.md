# Microsoft Store đang tạm dừng

Thư mục này lưu script đóng gói MSIX, hướng dẫn Partner Center và bản vá cho mã dùng chung. Các gói MSIX đã dựng được lưu cục bộ trong `dist\`. Stage, nhật ký và tệp thử nằm trong `build\`.

Khi tiếp tục, chép `build-msix.ps1` về `apps/egovai/installer/`. Từ gốc repo, chạy `git apply --check apps/egovai/microsoft-store/runtime-and-stage.patch` để kiểm tra khả năng áp dụng rồi dùng `git apply` với cùng đường dẫn. Rà soát xung đột nếu mã dùng chung đã thay đổi. Dùng Windows PowerShell gọi trực tiếp `apps/egovai/installer/build-msix.ps1` với tham số trong [hướng dẫn Store](microsoft-store.md). Các ví dụ `pnpm package:msix` trong hướng dẫn ghi lại lệnh của đợt thử trước.
