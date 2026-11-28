# Đề xuất: xử lý Excel bằng bộ công cụ văn phòng (eOffice) — bản để duyệt

> **Cập nhật 28/11/2026 — đổi hướng:** eOffice là sản phẩm **tự viết lại** của eHub, chỉ tham khảo cách làm của một bộ công cụ văn phòng mã mở (ghi công trong `apps/eoffice/NOTICE`), **không sao chép mã nguồn**. Các chỗ trước đây nhắc tên dự án tham khảo nay ghi "eOffice". Hiện lớp kết nối eOffice (`packages/eoffice/src/eofficeConnector.ts`) tạm dùng phần phụ trợ người dùng tự cài trên máy — xem `packages/eoffice/src/externalBackend.ts`.

> Trạng thái: **đã chốt dùng eOffice (28/11/2026)**. Trên nhánh `feat/egovai-office-tools`: giai đoạn 1 (công cụ `xlsx_*`) và giai đoạn 2 (trình bảng tính Univer, tô sáng ô AI sửa, Giữ/Hoàn tác) đã làm; giai đoạn 3: eGovAI tự dò eOffice (bản đóng kèm `resources/eoffice` hoặc bản cài ở `%LOCALAPPDATA%\Programs\eOffice`) và đăng ký máy chủ MCP `eoffice` (stdio) với agy; chỉ cho phép sẵn công cụ chạy cục bộ. Chưa: đưa eOffice vào bộ cài eGovAI, giao diện quản lý, tắt thống kê của eOffice tự động.

> **Ghi chú về phần phụ trợ tạm thời (bản tham khảo v0.13.886, người dùng tự cài — không phải eOffice):** CLI/MCP không phát hành riêng, chỉ có trong ứng dụng phụ trợ (~160 MB, Electron). Ứng dụng bật gửi thống kê sử dụng ẩn danh (GA4: mở app, mở tệp theo đuôi…, không gửi nội dung/tên tệp) — tắt trong eOffice → Settings → General → "Send anonymous usage statistics". Bản tự build từ mã nguồn không gửi thống kê. Mockup giao diện: [design/eoffice-studio-mockup.html](../design/eoffice-studio-mockup.html)
>
> **Quyết định của người dùng:** dùng toàn bộ bộ công cụ văn phòng của eOffice — **Docs (Word), Sheets (Excel), Slides (PowerPoint), PDF** — và **bỏ hẳn phần HTML và Markdown** của eOffice cho nhẹ. (Bản nháp nội bộ eGovAI vẫn dùng khối `egov-doc` để AI soạn rồi xuất Word; người dùng không thấy Markdown. Phần xuất Word sẽ chuyển sang `create_docx`/`docs_apply` của eOffice.)

## 1. Vì sao gửi file Excel thì lỗi, chạy lâu, không ra kết quả

Đã đối chiếu code và nhật ký phiên agy thật (`~/.gemini/antigravity-cli/brain/732ab4c5…/transcript.jsonl`, tệp `so-lieu-ho-ngheo-2026.xlsx`):

1. **AI chỉ nhận đường dẫn, không nhận nội dung.** `buildComposedPrompt` (`src/main/services/agent/agyAdapter.ts:121`) chỉ ghi `- Tệp: C:\…\x.xlsx`. Ứng dụng đã đọc được Excel bằng SheetJS (`documentService.ts`) nhưng chỉ để hiển thị, không đưa cho AI.
2. **AI không có công cụ đọc/ghi Excel.** Máy chủ MCP `egovai-desktop` chỉ có công cụ web và điều khiển máy tính. Máy không có Python, nên AI phải **tự viết PowerShell giải nén .xlsx, đọc `sharedStrings.xml`, ghép ô** — trong nhật ký: lệnh đầu lỗi do thoát ký tự `$`, lệnh thứ ba lỗi `Measure-Object`, phải cộng tay. Tệp 9 dòng mất ~35 giây và 3 lượt gọi lệnh.
3. **Với tệp thật (nhiều sheet, công thức, ô gộp, vài nghìn dòng)** cách này vỡ: công thức không được tính (chỉ thấy giá trị cache hoặc trống), kết quả in ra quá dài làm phình ngữ cảnh, mỗi lần lỗi là thêm một lượt gọi mô hình → chạy lâu, dễ gặp quá tải, cuối cùng không có kết quả.
4. **AI không ghi được Excel** — không có cách tạo/sửa .xlsx nên yêu cầu "lập bảng tổng hợp ra Excel" luôn thất bại hoặc chỉ ra bảng Markdown.

→ Cần một **service công cụ (tool calling) cho văn phòng** để AI gọi thẳng, thay cho việc tự viết script.

## 2. Đánh giá hai bộ công cụ được đề xuất

| | **eOffice** (dự án tham khảo — xem apps/eoffice/NOTICE) | **ms-365-mcp-server** (softeria) |
|---|---|---|
| Giấy phép | Apache-2.0 (thư mục `ee/` có giấy phép riêng — phải tránh) | MIT |
| Là gì | Bộ ứng dụng văn phòng Electron (Docs, Sheets, Slides, PDF…), kèm CLI `eoffice` và **máy chủ MCP `eoffice mcp` (stdio, ~29 công cụ)** | Máy chủ MCP gọi Microsoft Graph |
| Làm trên tệp **trên máy** | Có — đọc/ghi gốc .xlsx/.docx/.pptx, công thức sống (IronCalc), chuyển PDF→Word cục bộ | **Không** — chỉ tệp trên OneDrive/SharePoint |
| Cần Internet / tài khoản | Không, với phần soạn/chuyển đổi (chỉ công cụ AI/tìm kiếm/ảnh của nó cần mạng — sẽ tắt) | Cần tài khoản Microsoft 365 và Internet |
| Windows | Có (x64, ARM64) | Có (Node ≥ 20) |
| Trình soạn thảo nhúng được | Không có SDK nhúng; nhưng các thành phần nó dùng đều mã mở: **Univer** (bảng tính), **Tiptap** (văn bản) | Không có giao diện |
| Độ trưởng thành | ~13k sao, phát triển rất nhanh, 85 issue mở | ~1,2k sao, ổn định |

**ms-365-mcp-server: không phù hợp** — cán bộ xã chủ yếu có tệp trên máy, đa số không có tenant M365, nhiều nơi hạn chế mạng.

**eOffice: đồng tình dùng, có điều kiện:**
- Dùng **tầng công cụ** (CLI + MCP sidecar, chạy cục bộ) — đúng thứ AI đang thiếu: đọc/ghi xlsx có công thức, docx có theo dõi thay đổi, pptx, chuyển PDF.
- **Không** nhúng nguyên ứng dụng eOffice (không có API nhúng, phải fork cả bộ). Trình soạn thảo trong eGovAI dùng **chính các thư viện eOffice dùng** (Univer cho bảng tính) để giao diện và tệp đầu ra tương thích; có nút "Mở trong eOffice" cho việc nặng.
- Tắt mọi công cụ cần mạng của eOffice (`search`, `image`, đăng nhập dịch vụ đám mây), khóa phiên bản, kiểm tra PRIVACY/telemetry và không dùng mã trong `ee/` trước khi đóng gói.
- Rủi ro: dự án còn trẻ, đổi nhanh; dung lượng bộ cài tăng (sidecar Rust). Vì vậy giữ **lớp công cụ nhẹ tự viết** (SheetJS, đã có sẵn) làm đường chính cho việc đọc/tổng hợp, eOffice làm đường nâng cao — eOffice hỏng thì AI vẫn đọc được Excel.

## 3. Thiết kế service tool calling `egovai-office`

Một máy chủ MCP mới trong tiến trình chính, đăng ký với agy giống `egovai-desktop`, cho phép sẵn (không hỏi) với thao tác đọc, hỏi duyệt với thao tác ghi đè tệp gốc.

```
src/main/services/office/
  officeMcpServer.ts      // khai báo công cụ, định tuyến
  xlsxTools.ts            // đường nhẹ: SheetJS (có sẵn), chạy trong worker_thread
  eofficeConnector.ts      // đường nâng cao: gọi `eoffice` CLI/MCP đóng gói kèm
  officeChangeLog.ts      // ghi lại ô/đoạn AI đã sửa → hiển thị, hoàn tác
```

| Công cụ | Việc | Đường |
|---|---|---|
| `xlsx_inspect {path}` | Danh sách sheet, vùng dữ liệu, hàng tiêu đề, số dòng, ô gộp, có công thức không | nhẹ |
| `xlsx_read_range {path, sheet, range?, maxRows≤200}` | Đọc một vùng dạng bảng (có phân trang, không đổ cả tệp vào ngữ cảnh) | nhẹ |
| `xlsx_query {path, sheet, groupBy?, sum?/count?/avg?, filter?}` | Tổng hợp, lọc, nhóm — tính trong ứng dụng, AI không phải tự cộng | nhẹ |
| `xlsx_recalc {path}` | Tính lại công thức, trả giá trị thật | eOffice (IronCalc) |
| `xlsx_write_cells {path, sheet, cells[]}` | Ghi giá trị/công thức vào ô; lưu bản sao `…-AI.xlsx` trừ khi người dùng duyệt ghi đè | nhẹ / eOffice |
| `xlsx_create {path, sheets:[{name, rows, styles?}]}` | Tạo bảng tổng hợp mới (tiêu đề đậm, kẻ khung, độ rộng cột) | eOffice `create_xlsx` |
| `docx_read`, `docx_apply` (theo dõi thay đổi), `docx_compare`, `docx_create` | Đọc/sửa/so sánh/tạo văn bản Word giữ định dạng | eOffice |
| `pptx_create`, `slides_check`, `slides_replace`, `slides_render` | Tạo và sửa bài trình chiếu | eOffice |
| `pdf_to_docx`, `pdf_to_xlsx`, `office_to_pdf`, `office_render {path,page}` | Chuyển đổi PDF, xem trước ảnh trang | eOffice |

**Bỏ khỏi gói đóng kèm:** ứng dụng/ công cụ HTML và Markdown của eOffice, công cụ cần mạng (`search`, `image`, `media`), đăng nhập dịch vụ đám mây, thư mục `ee/`.

Thay đổi đi kèm:
- `buildComposedPrompt`: với tệp Excel đính kèm, gửi kèm **tóm tắt cấu trúc** (kết quả `xlsx_inspect`, vài dòng đầu) và quy tắc "dùng công cụ `xlsx_*`, không tự viết PowerShell/Python giải nén tệp".
- Đọc tệp chạy trong `worker_thread`, giới hạn 200 dòng/lượt, giới hạn thời gian 15 giây/công cụ, báo lỗi rõ tiếng Việt (tệp đang mở trong Excel, có mật khẩu…).
- Mỗi lần AI ghi, `officeChangeLog` đẩy sự kiện để tab Tài liệu tô sáng ô vừa đổi, có nút **Giữ / Hoàn tác**.

## 4. Giao diện (xem mockup)

Tab **Tài liệu** (bảng phụ bên phải) có trình bảng tính Univer: thanh công cụ, thanh công thức, lưới ô, tab sheet; ô AI vừa sửa tô vàng kim; dải "Thay đổi do AI" với Giữ tất cả / Hoàn tác; nút **Mở trong eOffice**. Trong khung chat, mỗi lần gọi công cụ hiện thẻ gọn (`Đọc cấu trúc bảng tính`, `Tổng hợp theo Thôn`…) thay vì khối PowerShell dài.

## 5. Liên quan phiên "Ứng dụng cho giáo viên"

Nếu duyệt: bản giáo viên dùng **cùng service `egovai-office` và cùng trình soạn thảo** (Univer cho bảng điểm, Tiptap/Word cho giáo án; thêm `pptx` qua eOffice cho bài giảng). Nên tách service thành gói dùng chung cho cả hai ứng dụng.

## 6. Thứ tự triển khai đề xuất (sau khi duyệt)

1. Đường nhẹ `xlsx_inspect/read_range/query/write_cells/create` + sửa prompt — giải quyết ngay lỗi Excel (không phụ thuộc eOffice).
2. Tab Tài liệu: thay `ExcelEditor` bằng Univer, tô sáng thay đổi AI, Giữ/Hoàn tác.
3. Đóng gói eOffice CLI/MCP (khóa phiên bản, tắt công cụ cần mạng), thêm `xlsx_recalc`, `docx_apply`, `pdf_to_docx`, nút "Mở trong eOffice".
