# eHub ID

Máy chủ đăng nhập OIDC cho eGovAI, kèm trang quản trị người dùng và tài khoản Google cho lõi AI
(agy). Phát triển từ mã ethieutoanoidc.

## Chạy thử trên máy (không cần Docker)

Hai cửa sổ terminal, tại thư mục gốc eHub:

```powershell
npm --prefix apps/ehubid/backend run dev:local
```

```powershell
npm --prefix apps/ehubid/frontend run dev
```

Nếu Smart App Control chặn `mongod.exe` (tệp không ký số), chạy MongoDB bản Linux trong WSL (giải
nén vào `~/ehubid-mongo`) rồi đặt biến môi trường trước khi chạy `dev:local`:

```powershell
wsl -d Ubuntu-24.04 -- bash -c "~/ehubid-mongo/bin/mongod --dbpath ~/ehubid-mongo/data --port 27777 --bind_ip 127.0.0.1"
```

```powershell
$env:MONGO_URI = "mongodb://127.0.0.1:27777/ehubid"
```

Không đặt `MONGO_URI` thì lần đầu, `dev:local` tải MongoDB (khoảng 880 MB) từ fastdl.mongodb.org. Redis được thay bằng bản
trong bộ nhớ. Tài khoản quản trị thử nghiệm nằm ở `backend/.local-data/secrets.json`. Frontend cần
`frontend/.env.local` chứa `VITE_API_BASE_URL=http://localhost:3010`.

Trang quản trị: http://localhost:5173/admin

## Phân chia mã nguồn

| Phần | Thư mục | Chạy ở đâu |
|---|---|---|
| Người dùng: đăng nhập eHub ID, nhận phiên agy | `packages/core` (ứng dụng eGovAI) | Máy người dùng |
| Quản trị: API và kho phiên | `apps/ehubid/backend` | Máy chủ (VPS) |
| Quản trị: trang web | `apps/ehubid/frontend` | Máy chủ (VPS) |
| Quản trị: công cụ tạo phiên | `apps/ehubid/admin-tool` | Máy quản trị viên |

eGovAI chỉ **nhận** phiên, không còn chức năng nạp.

## Hai giao diện quản trị

| Giao diện | Địa chỉ | Việc làm được |
|---|---|---|
| Quản trị máy chủ | `<địa chỉ web>/admin` | Người dùng, tài khoản Google, gán tài khoản, hệ thống. Là ứng dụng riêng (`frontend/admin.html`, `frontend/src/admin`), không chung luồng với cổng người dùng. |
| Công cụ trên máy quản trị | `http://127.0.0.1:47832` | Chỉ tạo phiên Google: dán mã, xác nhận (`admin-tool/`). |

Hai trang web vẫn dùng chung cookie phiên của máy chủ eHub ID.

## Thêm tài khoản Google

1. Trên máy quản trị viên (đã cài agy), chạy công cụ và để cửa sổ mở. Máy chủ ở xa thì đặt địa chỉ trước:

   ```powershell
   $env:EHUB_SERVER = 'https://id.coquan.gov.vn'; $env:EHUB_ADMIN_ORIGIN = 'https://id.coquan.gov.vn'; .\apps\ehubid\admin-tool\start.cmd
   ```

2. Trang quản trị (`/admin`, đăng nhập riêng) › Tài khoản Google: nhập email, bấm **Thêm tài khoản Google**.
3. Cửa sổ **Tạo phiên Google** của công cụ trên máy mở ra. Đăng nhập trên tab Google, dán mã xác thực vào
   cửa sổ đó (nếu Google đưa mã), rồi bấm **Đúng, lưu lên eHub ID**. Trang trên máy chủ không làm được hai bước này.
4. Công cụ gửi phiên lên máy chủ. Chỉ khi đó tài khoản mới được lưu. Phiên agy sẵn có trên máy được giữ nguyên.
5. Gán tài khoản cho người dùng. Phiên hết hiệu lực thì bấm **Nạp lại**.

Vé thêm tài khoản dùng một lần, hết hạn sau 10 phút. Công cụ chỉ nghe ở `127.0.0.1`, chỉ nhận yêu cầu
từ `EHUB_ADMIN_ORIGIN`, và chỉ gửi phiên tới `EHUB_SERVER`.

## Nối eGovAI

Đặt địa chỉ máy chủ trong eGovAI (Cài đặt › Tài khoản eHub ID, hoặc biến `EHUB_ID_URL`), rồi đăng nhập.

## Triển khai máy chủ nội bộ

`docker compose up -d` với `backend/.env` (xem `backend/.env.example`); bắt buộc có
`GOOGLE_TOKEN_KEY` và HTTPS (eGovAI từ chối `http://` ngoài chính máy chạy máy chủ). Tạo quản trị
viên đầu tiên bằng `backend/scripts/create-admin.ts` với `ADMIN_EMAIL`, `ADMIN_PASSWORD`.

## Giới hạn bảo mật cần biết

- Phiên Google được ghi vào Windows Credential Manager của người dùng: người đó **lấy được token**.
  Khoá tài khoản eHub ID không thu hồi token đã lấy; phải thu hồi trong tài khoản Google.
- eGovAI chỉ xoá phiên khi đăng xuất, hoặc khi mở ứng dụng mà máy chủ báo phiên đã bị khoá.
- Đăng nhập eGovAI bằng eHub ID ghi đè phiên agy sẵn có trên máy.
- Nhiều người dùng chung một tài khoản Google có thể bị Google khoá và phải chia hạn mức.
- `/login` chặn 15 phút sau 10 lần sai (đếm trong bộ nhớ của một tiến trình; sau reverse proxy thì mọi
  người dùng chung một địa chỉ IP). `/metrics` và `/introspect` chỉ dành cho quản trị viên.
