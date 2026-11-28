# eOffice

eOffice là phần mềm thứ ba của eHub: bộ ứng dụng và công cụ văn phòng (Word, Excel, PowerPoint, PDF)
cho AI, phát triển từ mã nguồn mở [GenOffice](https://github.com/genspark-ai/genoffice). eGovAI và
eEduAI dùng eOffice qua máy chủ MCP chạy cục bộ trên máy.

> **Trạng thái:** mới có khung. Mã nguồn GenOffice **chưa** được nhập vào đây.

## Giấy phép (đã kiểm tra ngày 28/11/2026)

| Phần | Giấy phép | Được fork & phân phối lại? |
|---|---|---|
| Toàn bộ kho, trừ `ee/` | Apache-2.0 | **Được**, kể cả bản sửa đổi và dùng thương mại |
| `ee/` (module doanh nghiệp) | GenOffice Enterprise License | **Không**: chỉ được dùng để phát triển và thử nghiệm. Phân phối cần hợp đồng với Mainfunc, Inc. |
| Tên và logo "GenOffice", "Genspark" | Nhãn hiệu của Mainfunc, Inc. | **Không**: Apache-2.0 không cấp quyền dùng nhãn hiệu. Bản fork phải dùng thương hiệu riêng (eOffice). |

Khi phân phối eOffice phải:

- giữ nguyên `LICENSE` (Apache-2.0) và `NOTICE` của GenOffice, rồi thêm dòng ghi công của eHub vào `NOTICE`;
- ghi rõ trong các tệp đã sửa là "đã được sửa đổi";
- bỏ hẳn thư mục `ee/`;
- đổi tên, biểu tượng và chuỗi hiển thị "GenOffice" sang "eOffice";
- đóng kèm `THIRD-PARTY-NOTICES.txt`, sinh bằng `node tools/gen-third-party-notices.mjs`.

## Nhập mã nguồn (bước kế tiếp, chưa làm)

```powershell
# Nhập GenOffice vào apps/eoffice/upstream, giữ khả năng kéo bản mới từ upstream về sau
git subtree add --prefix apps/eoffice/upstream https://github.com/genspark-ai/genoffice main --squash
git rm -r apps/eoffice/upstream/ee
```

- GenOffice là một monorepo riêng dùng **npm** (`apps/`, `packages/`, `native/`) và nặng khoảng 110 MB.
  Vì vậy để nó trong `apps/eoffice/upstream`, ngoài pnpm workspace của eHub; mẫu `apps/*` không khớp
  thư mục con này.
- Đổi thương hiệu trên chính các tệp của upstream, mỗi lần đổi là một commit riêng, để sau này
  `git subtree pull` dễ gộp.

## eGovAI và eEduAI dùng eOffice như thế nào

Phần tích hợp nằm trong gói dùng chung [`@ehub/office`](../../packages/office):

1. **Đường nhẹ, luôn có:** các công cụ `xlsx_*` (SheetJS) chạy ngay trong máy chủ MCP desktop
   của từng app (`egovai-desktop`, `eeduai-desktop`). Không cần cài eOffice.
2. **Đường nâng cao, khi máy có eOffice/GenOffice:** `genofficeBridge.ts` tìm bản cài theo thứ tự
   sau, rồi đăng ký máy chủ MCP `genoffice` (stdio) với agy:
   - bản đóng kèm trong `resources/genoffice` của app;
   - biến môi trường `EGOVAI_GENOFFICE_DIR`;
   - `~/.genoffice/launcher`;
   - `%LOCALAPPDATA%\Programs\GenOffice`;
   - `%ProgramFiles%\GenOffice`.

   Các công cụ nâng cao gồm: sửa Word có theo dõi thay đổi, Excel có tính công thức, PowerPoint
   và PDF. Chỉ các công cụ chạy cục bộ được bật sẵn (`GENOFFICE_LOCAL_TOOLS`).
3. **Khi eOffice có bản dựng riêng**, cần sửa `@ehub/office`:
   - dò thêm `eOffice.exe` và `resources/cli/eoffice.cjs`, cùng thư mục cài `eOffice`;
   - đổi tên máy chủ MCP sang `eoffice`;
   - đóng kèm eOffice vào bộ cài eGovAI/eEduAI (`resources/genoffice` → `resources/eoffice`).

   Khi đó cả hai app tự dùng eOffice mà không phải sửa gì trong `packages/core`.
