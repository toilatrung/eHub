# Hướng dẫn cài đặt eGovAI

Bộ cài eGovAI hiện **chưa được ký số**, nên Windows có thể cảnh báo hoặc chặn. Chỉ tải bộ cài từ
<https://github.com/toilatrung/eHub/releases> hoặc đường dẫn do quản trị hệ thống gửi.

## 1. Kiểm tra máy

Mở PowerShell và chạy:

```powershell
(Get-MpComputerStatus).SmartAppControlState
```

- `Off`: cài bình thường, làm tiếp mục 3.
- `On` hoặc `Eval`: Smart App Control có thể chặn eGovAI, xem mục 2.

Máy do cơ quan quản lý: hỏi bộ phận công nghệ thông tin trước khi thay đổi.

## 2. Smart App Control đang bật

Smart App Control không cho phép riêng một ứng dụng. Muốn cài eGovAI thì phải tắt:
**Windows Security → App & browser control → Smart App Control settings → Off**.

Lưu ý trước khi tắt:

- Máy mất lớp bảo vệ này với **mọi** ứng dụng, không riêng eGovAI.
- Trên nhiều phiên bản Windows 11, đã tắt thì không bật lại được nếu không cài lại máy.

Không đồng ý với hai điểm trên thì đừng tắt, hãy liên hệ quản trị hệ thống.

## 3. Cài đặt

1. Chạy tệp `eGovAI-Setup-<phiên bản>.exe`.
2. Nếu hiện "Windows protected your PC": bấm **More info → Run anyway**.
   Không thấy nút này thì bấm chuột phải vào tệp → **Properties** → tích **Unblock** → **OK**, rồi chạy lại.

## 4. Đăng nhập

1. Mở eGovAI, bấm **Đăng nhập bằng eHub ID** và nhập tài khoản được cấp.
2. Nếu ứng dụng hỏi địa chỉ máy chủ, nhập địa chỉ trong thư thông báo.
3. Nếu hiện "Tài khoản chưa được đăng ký sử dụng eGovAI": liên hệ quản trị hệ thống để kích hoạt,
   sau đó bấm **Kiểm tra lại**.
