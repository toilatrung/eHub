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

## Nối eGovAI

1. eGovAI › Cài đặt › Tài khoản eHub ID: nhập `http://localhost:3010` (hoặc đặt biến môi trường
   `EHUB_ID_URL` để người dùng không đổi được).
2. Đăng nhập bằng tài khoản quản trị.
3. Trong mục **Nạp phiên Google**: đăng nhập tài khoản Google cần cấp, nhập email đó, bấm **Nạp phiên**.
4. Trang quản trị › Tài khoản Google: gán tài khoản cho người dùng (một tài khoản gán được cho nhiều
   người).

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
