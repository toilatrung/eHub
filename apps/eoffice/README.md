# eOffice

eOffice là phần mềm thứ ba của eHub: bộ ứng dụng và công cụ văn phòng cho AI (Word, Excel,
PowerPoint, PDF). eOffice do eHub **tự viết lại**: chỉ tham khảo cách làm của các dự án mã mở,
**không sao chép mã nguồn** của dự án nào. Ghi công cho các nguồn tham khảo nằm ở [`NOTICE`](NOTICE).

> **Trạng thái:** ứng dụng eOffice mới có khung. Phần đã chạy được là gói dùng chung
> [`@ehub/eoffice`](../../packages/eoffice), được eGovAI và eEduAI dùng sẵn.

## Thành phần

| Thành phần | Ở đâu | Trạng thái |
|---|---|---|
| Công cụ bảng tính cho AI: `xlsx_inspect`, `xlsx_read_range`, `xlsx_query`, `xlsx_write_cells`, `xlsx_create` (SheetJS) | `packages/eoffice/src/xlsxTools.ts`, `officeMcpTools.ts` | Chạy được, nằm trên máy chủ MCP desktop của từng app |
| Mô hình bảng tính và tính công thức cơ bản | `packages/eoffice/src/workbookModel.ts`, `formulaEval.ts` | Chạy được |
| Lớp kết nối máy chủ MCP `eoffice` (đăng ký với agy) | `packages/eoffice/src/eofficeConnector.ts` | Chạy được; hiện dùng phần phụ trợ tạm thời (xem dưới) |
| Máy chủ MCP eOffice tự viết: Word có theo dõi thay đổi, Excel tính lại công thức, PowerPoint, PDF | `apps/eoffice` | Chưa làm |
| Ứng dụng eOffice (trình soạn thảo độc lập) | `apps/eoffice` | Chưa làm |

## Phần còn phụ thuộc bộ công cụ bên ngoài (tạm thời)

Khi chưa có máy chủ MCP eOffice tự viết, lớp kết nối tìm một bộ công cụ văn phòng mã mở mà **người
dùng tự cài trên máy**, rồi đăng ký nó với agy dưới tên `eoffice`. Bộ cài eGovAI/eEduAI **không
đóng kèm** bộ công cụ này.

- Mọi đường dẫn và tên tệp riêng của bộ công cụ đó chỉ nằm trong một tệp:
  [`packages/eoffice/src/externalBackend.ts`](../../packages/eoffice/src/externalBackend.ts).
- Khi máy chủ eOffice tự viết có bản dựng, thay các hằng số trong tệp đó bằng `eOffice.exe` và
  `resources/cli/eoffice.cjs`, rồi xoá phần còn lại. eGovAI và eEduAI không phải sửa gì thêm.
- Thứ tự tìm: bản đóng kèm `resources/eoffice` của app → biến môi trường `EOFFICE_DIR` → phần
  phụ trợ đang cài trên máy.
- Không tìm thấy gì thì AI chỉ dùng các công cụ `xlsx_*`, và việc xuất Word vẫn chạy bình thường.

## Phân phối và ký số

Bộ cài phải ký được bằng chứng thư miễn phí (SignPath Foundation) hoặc phát hành qua Microsoft Store.
SignPath không cho đóng gói kèm thành phần mã đóng. Vì vậy:

- không đóng kèm phần phụ trợ bên ngoài hay bất kỳ thành phần mã đóng nào vào bộ cài;
- thành phần nào chưa phải mã mở của eHub phải tách được khỏi bộ cài: người dùng tự cài, hoặc app
  tải về khi chạy.

Xem thêm mục "Thành phần mã đóng" trong [docs/code-signing.md](../../docs/code-signing.md).
