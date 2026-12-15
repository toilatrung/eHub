# Kiểm tra cuối trước khi nộp

Soạn 15/12/2026, cập nhật 16/12/2026. Bộ tài liệu `docs/capstone/` đã được đối chiếu với mã commit `c9a43e5` (**nay đã gộp vào `main`**) và đã điền số đo thật từ [ket-qua-do.md](ket-qua-do.md) (đo 15–16/12/2026, một lượt mỗi cấu hình). Danh sách dưới đây là phần **chỉ người dùng làm hoặc biết** được.

## A. Kết quả đối chiếu đã làm (để biết khi kiểm tra)

| Việc | Kết quả |
|---|---|
| Nhãn **[Kế hoạch]** | Không còn. Phần có mã gắn **[Đã có]** hoặc **[Đã có, chưa chạy thật]**; phần chưa làm gắn **[Chưa làm]** |
| `pnpm test` ở commit `c9a43e5` (15/12/2026) | 333 test đạt, 1 bỏ qua (`reviewEval`), 27 tệp đạt + 1 bỏ qua, 20,66 giây; riêng thẩm định: 31 + 31 + 8 = 70 test |
| `--print-timeout` | **Không truyền**; mã tự đặt bộ đếm giờ 240 giây rồi kill tiến trình (lệch thiết kế gốc) |
| Giao diện hiện `failed`, `skippedAttachments`, `dropped`, dòng "Góp ý do AI đề xuất…" | **Có cả bốn** (`ReviewPanel.tsx`); hai dòng `skippedAttachments`, `dropped` là chữ nhạt |
| `sourceUrl` | Giao diện hiện **tên miền** (chỉ `https`); bấm thì `shell.openExternal`, **không qua `openPathGuard`**, không dùng trình duyệt tích hợp (lệch thiết kế gốc) |
| Chủ tọa nhận gì | Chỉ **danh sách đã gộp** + cặp xung đột + tên tác nhân lỗi; **không** toàn văn, không kèm đoạn sửa |
| Lưu biên bản | **Không tự lưu**; chỉ khi bấm "Xuất biên bản" (Word, thư mục `Van-ban`). Kết quả mô phỏng sự cố không lưu được |
| Rào quyền thử thật bằng `agy 1.5.30` (một lần mỗi trường hợp) | MCP bị từ chối; **tác nhân phụ kế thừa** danh sách cấm; không có công cụ trình duyệt/`read_url_content`; `allow` ở cấu hình người dùng **chưa thử** (xem C) |
| Phát hiện phụ | `unsandboxed(*)` trong `REVIEWER_DENY` bị `agy` báo không hợp lệ và bỏ qua (không hại vì `command(*)` đã cấm); `agy` trả `usage` (token) trong dòng `result`, bộ đo mới `capstoneRun` đã giữ lại |
| Số đo thật (16/12/2026) | Đã chép vào `bao-cao-du-an.md` mục 4.4, 5.2, 6, 8; `ke-hoach-danh-gia.md` mục 5; `kich-ban-demo.md` bước 8; `cau-hoi-du-kien.md` câu 1, 3, 4, 9, 11, 12; `danh-gia-thiet-ke.md` mục 9. Số chép nguyên, kèm giới hạn: một lượt, một người chấm, dữ liệu tự soạn. Những điểm chính: `event` và `full` cùng 30/30, `full` thêm khoảng 49% token và 29% thời gian mà không bắt thêm lỗi; tác nhân pháp lý của `full` bắt 0 lỗi cài sẵn; bản sạch `event` có 9 góp ý "phải sửa" ở kb05; `single` hết giờ 240 giây ở kb04; `full` không chạy bản sạch vì chi phí |
| Sơ đồ mermaid | 5 sơ đồ đều ở `thiet-ke-he-thong.md`. **Chưa dựng thử bằng công cụ**: lệnh `npx @mermaid-js/mermaid-cli` bị bộ phân loại quyền của phiên chặn, không có công cụ mermaid sẵn trên máy. Đã rà cú pháp bằng mắt và sửa một chỗ có thể lỗi (dấu `:` thứ hai trong nhãn sơ đồ trạng thái). **Cần bạn dựng thử một lần** (mục B1) |

## B. Việc bạn kiểm tra (đánh dấu khi xong)

1. - [ ] Dựng thử 5 sơ đồ mermaid: dán từng khối trong `thiet-ke-he-thong.md` vào <https://mermaid.live> hoặc xem tệp bằng trình xem Markdown hỗ trợ mermaid; sơ đồ nào lỗi thì báo lại.
2. - [ ] **Mã đã vào `main`:** build bản cài từ `main` hiện tại cho máy demo; máy demo phải thấy nút Thẩm định có đủ: Nhanh, Sự kiện, Đầy đủ, "Mô phỏng sự cố…".
3. - [ ] Điền các ô `[điền: …]` còn lại trong [bao-cao-du-an.md](bao-cao-du-an.md): tên nhóm, lớp/khóa, giảng viên, ngày nộp, bảng phân công (họ tên, MSSV, nhiệm vụ, tỷ lệ), số liệu thời gian rà soát thủ công (nếu có, không thì xóa dòng), người dùng thử (nếu có), đường dẫn video và ảnh chụp giao diện.
4. - [ ] **Đối chiếu bản gốc hai lỗi "thiếu TM. ỦY BAN NHÂN DÂN" ở kb02 và kb04** (chấm tay trên bản sạch `event` đếm là 2 lỗi thật người soạn bỏ sót): đây **mới là phỏng đoán theo Nghị định 30/2020/NĐ-CP, chưa được đối chiếu bản gốc** (mục thể thức chữ ký thay mặt/ký thay). Đối chiếu văn bản gốc; nếu hóa ra không phải lỗi thì số nhãn T giảm từ 2 xuống 0 và S tăng lên, cần sửa ở [ket-qua-do.md](ket-qua-do.md) (phiên chạy đo giữ tệp này), rồi ở `bao-cao-du-an.md` 5.2, `ke-hoach-danh-gia.md` 5.7, `cau-hoi-du-kien.md` câu 4, `danh-gia-thiet-ke.md` mục 9.
4b. - [ ] Soát số trên slide và lời thuyết trình cho khớp [ket-qua-do.md](ket-qua-do.md); đừng làm tròn lên và luôn nêu "một lượt, một người chấm, dữ liệu tự soạn". Tài liệu này không điền số ở đó.
5. - [ ] Kiểm tra tệp được liên kết có tồn tại: `ket-qua-do.md`, `tai-lieu-tham-khao.md` (do phiên tra cứu quản lý), `loi-thuyet-trinh.md`, `slide-trinh-bay.pptx` (do phiên slide quản lý). Các tệp này **không được sửa trong lượt này**; cần kiểm tra chúng có còn nói "4 tác nhân", "Chủ tọa chưa có", hay "mở qua `openPathGuard`" không, vì mã nay khác.
6. - [ ] Chạy thật `agy` ít nhất một lần cho từng chế độ mới (Sự kiện, Đầy đủ, Mô phỏng sự cố) trên dữ liệu mô phỏng ở [kich-ban/](kich-ban/README.md); xem nút **Xuất biên bản** có tạo được tệp Word. Số đo bằng bộ đo: chế độ Đầy đủ trung vị 438,2 giây và Sự kiện 340,2 giây một dự thảo; **bước 4 của [kich-ban-demo.md](kich-ban-demo.md) chỉ dành 75 giây nên không thể chờ thật**, cần clip quay trước hoặc tua nhanh có ghi chú. Chưa chạy qua giao diện ứng dụng.
7. - [ ] Xác nhận cách nạp `kb01` vào tab Tài liệu (thẩm định chỉ chạy trên bản nháp do hội thoại tạo ra, không phải tệp mở tùy ý): [kich-ban-demo.md](kich-ban-demo.md) mục 2.
8. - [ ] Tra lại các viện dẫn pháp luật trong 5 dự thảo mô phỏng (do soạn từ trí nhớ) theo [kich-ban/README.md](kich-ban/README.md) mục 4, trước khi dùng làm đáp án.
9. - [ ] Nếu đưa vào báo cáo: quyết định có sửa mã nhỏ trước khi nộp không (không làm trong lượt này): bỏ/đổi `unsandboxed(*)`; thống nhất kiểm `https` giữa giao diện và main cho `openExternalUrl`; thêm dòng "kiểm tra suy luận, không phải dự báo" và chữ "gợi ý của AI" vào khung biên bản; cập nhật `reviewEval` cho các vai mới. Nếu không sửa, các điểm này đã được ghi như hạn chế ở báo cáo mục 6, 7.
10. - [ ] Đọc lại một lượt [bao-cao-du-an.md](bao-cao-du-an.md) (Tóm tắt, Kết luận) bằng giọng của nhóm; sửa cho đúng việc từng người đã làm.

## C. Điều chưa thử được và lý do

- **Quy tắc `allow` ở tệp cấu hình của người dùng** (`~/.gemini/antigravity-cli/settings.json`): muốn thử phải sửa cấu hình thật của `agy` trên máy này (nơi đang có các máy chủ MCP `eoffice`, `egovai-desktop` dùng hằng ngày), nên không làm. Cách thử an toàn: máy sạch hoặc hồ sơ `agy` riêng, thêm `allow` cho `write_file(*)` rồi chạy với `--settings` chứa danh sách cấm, xem quy tắc cấm có thắng không. Bằng chứng hiện có: `allow` đặt trong cùng `--settings` không thắng quy tắc cấm (14/12).
- **Công cụ trình duyệt và `read_url_content`**: không tồn tại trong `agy 1.5.30` nên không có gì để chặn; cần thử lại khi nâng phiên bản `agy`.
- **Các công cụ MCP khác ngoài `eoffice/info`**: chỉ thử một công cụ, một lần.
- **Dựng sơ đồ mermaid bằng công cụ**: bị chặn quyền (xem A).
- **Chạy thật các chế độ mới**: đã đo bằng bộ đo (16/12/2026, một lượt); **chưa chạy thử qua giao diện ứng dụng**, chưa lặp nhiều lượt, chưa hai người chấm, chưa chấm tay 208 góp ý "ngoài lỗi cài sẵn", chưa chạy bản sạch cho `full`, chưa đo riêng Chủ tọa.
