# ethieutoan

Ứng dụng frontend cho **ethieutoan - Hệ thống xác thực người dùng dịch vụ công của UBND xã Thiệu Toán**. Tên kỹ thuật của dự án là `ethieutoan-oidc`.

Dự án cung cấp các màn hình dành cho người dùng và cán bộ quản trị: đăng nhập, đăng ký, xác thực email, đặt lại mật khẩu, quản lý hồ sơ tài khoản, quản trị người dùng, dịch vụ tích hợp, phiên truy cập, nhật ký và giám sát vận hành.

## Công Nghệ

- **React 19**
- **TypeScript**
- **Vite**
- **React Router**
- **Axios**
- **ESLint**

## Chức Năng Chính

- Luồng tài khoản:
  - Đăng nhập
  - Đăng ký
  - Xác thực email
  - Gửi lại email xác thực
  - Quên/đặt lại mật khẩu
  - Hiển thị lỗi tài khoản
- Trang hỗ trợ nội bộ:
  - `/support` (Hỗ trợ ethieutoan)
- Khu vực người dùng:
  - Trang thông tin tài khoản (`/`)
- Khu vực quản trị:
  - Tổng quan
  - Quản lý người dùng
  - Dịch vụ tích hợp
  - Phiên truy cập
  - Nhật ký hệ thống
  - Giám sát vận hành
  - Quản lý khóa ký

## Cấu Trúc Dự Án

```text
src/
  app/                 # Khung ứng dụng và router
  config/              # Cấu hình ứng dụng
  features/            # Module nghiệp vụ: auth, admin, user
  pages/               # Các trang theo route
  shared/              # API, component và layout dùng chung
  styles/              # CSS toàn cục và design tokens
public/                # Tài nguyên tĩnh, gồm logo UBND
```

## Yêu Cầu

- **Node.js 18+**
- **npm 9+**

## Biến Môi Trường

Tạo file `.env` tại thư mục gốc nếu cần cấu hình API:

```env
VITE_API_BASE_URL=http://localhost:3000
```

Nếu không khai báo, ứng dụng mặc định gọi `http://localhost:3000`.

## Cài Đặt Và Chạy

```bash
npm install
npm run dev
```

Dev server mặc định:

- `http://localhost:5173`

## Build Và Kiểm Tra

```bash
npm run build
npm run preview
npm run lint
```

## Ghi Chú

- Giao diện sử dụng logo UBND từ `public/UBND.png`.
- Cơ chế cấp quyền quản trị tạm thời nằm tại `src/config/admin.ts`; khi triển khai chính thức nên thay bằng role/scope từ hệ thống định danh.
