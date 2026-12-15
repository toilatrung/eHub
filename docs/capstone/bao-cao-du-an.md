# Báo cáo dự án cuối khóa

**Đề tài:** Multi-Agent Event Planning & Operations Simulation: Tổ thẩm định đa tác nhân trong eGovAI
**Nhóm:** `[điền: tên nhóm]` · **Lớp/Khóa:** `[điền]` · **Giảng viên:** `[điền]` · **Ngày nộp:** `[điền]`

> Nội dung kỹ thuật tham chiếu ba tài liệu: [Thiết kế hệ thống](thiet-ke-he-thong.md) (TK), [Đánh giá thiết kế](danh-gia-thiet-ke.md) (ĐG), [Rủi ro và đạo đức AI](rui-ro-dao-duc-ai.md) (RR). Các ô `[điền: …]` còn lại chỉ là thông tin nhóm tự biết (tên, lớp, giảng viên, MSSV, phân công, ngày nộp). **Bản này đã đối chiếu với mã commit `c9a43e5` (15/12/2026), nay đã gộp vào `main`, và đã điền số đo thật ngày 15–16/12/2026 từ `ket-qua-do.md`.** Danh sách việc người dùng phải kiểm tra trước khi nộp: [kiem-tra-cuoi.md](kiem-tra-cuoi.md).

## Tóm tắt

eGovAI là phần mềm máy tính (Windows, Electron) trợ lý soạn văn bản hành chính theo Nghị định 30/2020/NĐ-CP, chạy trên lõi AI `agy` qua tài khoản eHub ID. Đề tài xây **Tổ thẩm định**: khi cán bộ bấm Thẩm định, nhiều tác nhân chuyên trách (thể thức, căn cứ pháp lý, nội dung và số liệu, văn phong, và cho bài toán sự kiện: ngân sách, rủi ro, mô phỏng sự cố) chạy song song, tối đa hai tiến trình cùng lúc, mỗi tác nhân một lượt `agy` có danh sách cấm quyền và thư mục tạm rỗng. Góp ý được gộp **bằng mã**: loại đoạn trích không có trong dự thảo, gộp trùng, đánh dấu xung đột, xếp mức độ. Ở chế độ Sự kiện và Đầy đủ, một Chủ tọa chỉ đọc danh sách đã gộp rồi lập biên bản (kết luận, lý do, thứ tự xử lý), có mã kiểm tra. Người duyệt luôn là người quyết định: chọn, áp dụng, hoàn tác. Tài liệu mật bị chặn trước khi gửi. Kết quả đã có: mã và 70 test riêng cho phần thẩm định (333 test đạt toàn kho, 15/12/2026); phép đo thật ngày 14/12 trên bản 4 tác nhân cho thấy bắt 16/16 lỗi cài sẵn trên bộ mẫu nhỏ, tự soạn. Phần sự kiện (ngân sách, rủi ro, Chủ tọa, mô phỏng sự cố) đã gộp vào `main` và đã đo bằng `agy` thật, **một lượt mỗi cấu hình**, trên 5 dự thảo tự soạn có 30 lỗi cài sẵn: chế độ Sự kiện và Đầy đủ cùng bắt 30/30, Đầy đủ tốn thêm khoảng 49% token và 29% thời gian mà không bắt thêm lỗi; tác nhân đơn bắt 24/24 ở 4 ca xong nhưng hết giờ 240 giây ở kb04; trên bản sạch chế độ Sự kiện không báo nhầm sai sự thật nhưng nhiễu cao và có 9 góp ý "phải sửa" ở kb05 (xem 5.2).

## 1. Bài toán

- Người soạn kế hoạch sự kiện và văn bản hành chính dễ bỏ sót vì mỗi người chỉ nhìn một góc: thể thức, căn cứ pháp lý, số liệu và ngân sách, rủi ro vận hành. (TK mục 1)
- Việc rà soát thủ công tốn thời gian và phụ thuộc người rà.
- Dùng một lượt hỏi AI duy nhất cho mọi việc khó kiểm soát: kết quả không có cấu trúc, đoạn trích có thể bịa, quyền của tác nhân rộng. (ĐG mục 3, 4; RR mục 2)
- Ví dụ minh họa lấy từ bộ kịch bản mô phỏng của dự án ([kich-ban/](kich-ban/README.md)): kế hoạch hội nghị có tổng dự toán cộng sai, hai cuộc họp trùng giờ trùng nơi, viện dẫn Luật Ngân sách ghi sai năm; mỗi lỗi nằm ở một góc nhìn khác nhau.

`[điền: số liệu về thời gian rà soát thủ công hiện nay ở cơ quan, nếu nhóm có; không có thì xóa dòng này]`

## 2. Mục tiêu

1. Xây tổ tác nhân thẩm định chạy song song, mỗi tác nhân một vai, đầu ra theo khuôn JSON cố định. (TK mục 4) **Đạt ở mức mã và test**; 7 vai và Chủ tọa.
2. Gộp góp ý bằng mã để kiểm thử được và loại đoạn trích bịa. (TK 4.4) **Đạt**, có test; trên bộ mẫu 10 dự thảo, đoạn trích sai sau gộp là 0.
3. Bảo đảm người dùng là người duyệt cuối cùng: chọn thủ công, có hoàn tác. (RR mục 1) **Đạt**, có test `reviewStore.test.ts`.
4. Chặn dữ liệu mật trước khi gửi ra dịch vụ AI. (TK mục 7) **Đạt ở mức dấu mật ghi trong văn bản** (RR 3.1); gồm cả sự cố người dùng nhập ở chế độ mô phỏng.
5. Mở rộng bài toán sự kiện: tác nhân Ngân sách, Rủi ro; Chủ tọa ra biên bản; mô phỏng sự cố. (TK 4.2, 4.5, 4.6) **Đạt**: có mã, test, và đã đo bằng `agy` thật một lượt (5.2).

**Chỉ tiêu kỹ thuật có trong mã** (bảo đảm cơ học, không phụ thuộc mô hình): đoạn trích sai lọt vào danh sách góp ý = 0; `id` sai lọt vào biên bản = 0 (mã loại và đếm); tối đa 2 tiến trình `agy` cùng lúc; tối đa 240 giây mỗi tác nhân; một tác nhân lỗi không làm hỏng cả đợt. Về **tỷ lệ bắt lỗi**, nhóm không đặt ngưỡng phần trăm trước khi đo vì bộ đo nhỏ (30 lỗi, 5 dự thảo): chỉ báo cáo số đếm và khoảng nhỏ nhất-lớn nhất ([kế hoạch đánh giá mục 7](ke-hoach-danh-gia.md)).

## 3. Phạm vi

**Trong phạm vi**
- Thẩm định dự thảo văn bản ở tab Tài liệu của eGovAI với **bốn chế độ**: Nhanh (thể thức, văn phong), Sự kiện (thể thức, ngân sách, rủi ro, nội dung + Chủ tọa), Đầy đủ (thể thức, pháp lý, nội dung, văn phong, ngân sách, rủi ro + Chủ tọa), Mô phỏng sự cố (1 đến 3 sự cố). (TK 4.2)
- Chạy trên lõi `agy` qua eHub ID; Windows 10/11.
- Phần sự kiện đã làm: tác nhân Ngân sách (`budget`), Rủi ro (`risk`), Chủ tọa (`chair`) với biên bản có thể xuất ra Word, mô phỏng sự cố (`incident`) với 5 gợi ý hoặc tự nhập. Tất cả đã gộp vào `main`.

**Ngoài phạm vi** (theo thiết kế gốc): tệp `.xlsx`, thẩm định hàng loạt, vai trò tuỳ biến, chạy theo lịch; lưu kết quả theo hội thoại (riêng biên bản của Chủ tọa xuất thủ công được).

**Đối tượng dùng:** cán bộ, công chức soạn thảo. Trong các tài liệu hiện có, chưa ghi nhận người dùng thử bên ngoài nhóm; nếu nhóm đã có thì bổ sung `[điền: người dùng thử, nếu có]`.

## 4. Phương pháp

### 4.1. Kiến trúc
Electron main/preload/renderer, lõi `agy` chạy như tiến trình con, eHub ID cấp phiên. Sơ đồ kiến trúc, tuần tự, trạng thái: **TK mục 3, 4.5, 4.7, 6**.

### 4.2. Thiết kế multi-agent
Điều phối bằng mã, song song có hàng đợi tối đa 2 tiến trình, mỗi tác nhân một lượt `agy` có danh sách cấm quyền và thư mục tạm rỗng; gộp bằng mã; Chủ tọa chạy sau cùng, chỉ nhận danh sách đã gộp (không nhận toàn văn), trả biên bản theo khuôn riêng và bị mã kiểm tra (`parseMinutes`). Chi tiết: **TK mục 4**. Lý do và so sánh phương án: **ĐG mục 2–5**.

### 4.3. Bảo mật và đạo đức
Cổng độ mật, rào quyền, chống injection, kiểm toán, nguyên tắc người duyệt cuối cùng: **TK mục 7, 9; RR mục 1–3**.

### 4.4. Cách đánh giá
- Kiểm thử đơn vị cho gộp, hàng đợi, huỷ, hoàn tác, Chủ tọa, sự cố, xuất biên bản: `packages/shared/tests/review.test.ts` (31 test), `packages/core/tests/review.test.ts` (31), `packages/core/tests/reviewStore.test.ts` (8). **`pnpm test` chạy trên mã commit `c9a43e5` (nay đã gộp vào `main`) ngày 15/12/2026: 27 tệp test đạt, 1 tệp bỏ qua (`reviewEval`, chỉ chạy khi đặt `REVIEW_EVAL`); 333 test đạt, 1 bỏ qua trên tổng 334; thời gian chạy 20,66 giây.** Các test này dùng `spawn` giả hoặc hàm chạy giả, **không gọi AI thật**.
- Đo bằng `agy` thật, bộ cũ: `REVIEW_EVAL=<tệp.json> npx vitest run reviewEval` với bộ mẫu `packages/core/tests/fixtures/reviewEval` (đo 14/12, bản 4 tác nhân). Giới hạn: bộ nhỏ, do người viết lời nhắc soạn (ĐG mục 1); `reviewEval` chưa cập nhật cho các vai mới (chạy cả 7 vai kể cả `incident`) nên không dùng cho phần sự kiện ([kế hoạch đánh giá mục 6](ke-hoach-danh-gia.md)).
- Đo bằng `agy` thật, bộ mới (15–16/12/2026): bộ `capstoneRun` + `capstoneReport` trên 5 kịch bản `kb01`–`kb05` (30 lỗi cài sẵn), 3 sự cố, bản đối chứng sạch; cấu hình `single`, `event`, `full`, `incident`; **1 lượt mỗi cấu hình**, một người chấm, dữ liệu tự soạn. Kết quả: mục 5.2 và [`ket-qua-do.md`](ket-qua-do.md).
- Kiểm chứng rào quyền thật bằng `agy 1.5.30` ngày 15/12/2026: MCP bị từ chối, tác nhân phụ kế thừa danh sách cấm, `agy` không có công cụ trình duyệt hay `read_url_content` (TK mục 9).
- Thí nghiệm bổ sung: so tác nhân đơn với tổ nhiều vai và so `event` với `full` đã đo một lượt (5.2). **Chưa đo:** có/không Chủ tọa tách riêng, hạn mức song song 1/2/4, lặp nhiều lượt; xem [kế hoạch đánh giá](ke-hoach-danh-gia.md).
- Bộ kịch bản và tài liệu đi kèm: [kich-ban/](kich-ban/README.md) (5 dự thảo mô phỏng, 30 lỗi cài sẵn, 3 sự cố mẫu), [kịch bản demo](kich-ban-demo.md), [câu hỏi dự kiến](cau-hoi-du-kien.md), [kế hoạch đánh giá](ke-hoach-danh-gia.md).

## 5. Kết quả

### 5.1. Đã đo (số liệu từ thiết kế gốc, ngày 14/12/2026, bản 4 tác nhân)

| Phép đo | Kết quả |
|---|---|
| Chạy thật chế độ Đầy đủ (bản 4 tác nhân), dự thảo 3 dòng, một lần | 122 giây; 0 tác nhân lỗi; bắt 4/4 lỗi cài sẵn; 2 góp ý bị bỏ do đoạn trích không khớp |
| Bộ mẫu 10 dự thảo, 16 lỗi cài sẵn (đo nền → sau chỉnh) | Bắt 16/16 → 16/16; sửa tự động được 9 → 9; góp ý ngoài lỗi cài sẵn 14 → 5; đoạn trích sai 0 → 0; tác nhân lỗi 0 → 0 |
| Tác nhân pháp lý | Phát hiện 3/3 lỗi viện dẫn, 0/3 kèm nguồn dùng được nên hạ xuống "chưa kiểm chứng" |
| Rào quyền (14/12) | Không danh sách cấm: ghi tệp và chạy lệnh được; có danh sách cấm: bị từ chối |
| Rào quyền bổ sung (15/12, mỗi trường hợp một lần) | MCP bị từ chối; tác nhân phụ kế thừa danh sách cấm (không có danh sách thì ghi được tệp và chạy được lệnh); không có công cụ trình duyệt/`read_url_content`; quy tắc `allow` ở cấu hình người dùng **chưa thử** |
| Giao diện | Thẩm định, chọn, áp dụng, hoàn tác chạy được trên bản build (chế độ Nhanh) |
| Kiểm thử đơn vị (15/12, commit `c9a43e5`, nay trong `main`) | 333 test đạt, 1 bỏ qua; 70 test riêng cho thẩm định |

Cách đọc: số nhỏ, một lượt mỗi lần, mức giảm 14 → 5 không hoàn toàn do lời nhắc vì bộ mẫu cũng đổi. (ĐG mục 1; RR 3.3)

### 5.2. Phần mở rộng sự kiện: số đo thật (đo 15–16/12/2026, **một lượt mỗi cấu hình**)

Mã đã có (đối chiếu từng tệp) và đã gộp vào `main`: tác nhân Ngân sách và Rủi ro với lời nhắc riêng; Chủ tọa với khuôn `MINUTES_SCHEMA`, kiểm tra `findingId`, cảnh báo cơ học khi kết luận Thông qua mà còn lỗi Phải sửa hoặc có tác nhân lỗi, xuất biên bản ra Word; chế độ mô phỏng sự cố với làm sạch đầu vào và quét độ mật; giao diện chọn chế độ, bảng tiến độ có Chủ tọa, khung biên bản, khung xung đột. Kiểm chứng bằng test với `spawn` giả (TK 4.5, 4.6; 70 test thẩm định) **và nay bằng `agy` 1.5.30 thật** qua bộ đo `capstoneRun`, số chép nguyên từ [`ket-qua-do.md`](ket-qua-do.md) (tệp thô: [`ket-qua-tho/`](ket-qua-tho/)).

**Thiết lập.** 5 dự thảo `kb01`–`kb05` ([kich-ban/](kich-ban/README.md)), mỗi dự thảo cài 6 lỗi, tổng 30 lỗi thuộc 7 loại; 3 sự cố mẫu; mô hình mặc định của `agy`; mỗi tác nhân một lượt trong thư mục tạm rỗng, giới hạn 240 giây, đồng thời 2 ca. Ba cấu hình: `single` (một tác nhân làm cả 6 vai của chế độ Đầy đủ, 1 lượt `agy` mỗi dự thảo), `event` (4 tác nhân + Chủ tọa, 5 lượt), `full` (6 tác nhân + Chủ tọa, 7 lượt). Một lỗi "bắt được" khi một góp ý **sau gộp** có nội dung khớp biểu thức của lỗi và đoạn trích chồng lên đoạn neo của lỗi (khớp cơ học, chưa phải người đọc xác nhận ý nghĩa).

**Kết quả trên 5 dự thảo có lỗi cài sẵn:**

| Chỉ số | single | event | full |
|---|---|---|---|
| Ca hoàn tất / 5 | 4 (kb04 hết giờ 240 giây 2 lần) | 5 | 5 |
| Lỗi bắt được | 24/24 lỗi của 4 ca hoàn tất (24/30 nếu tính cả kb04) | 30/30 | 30/30 |
| Lần đầu của `single` (trước khi chạy lại) | 12/30, 3 ca hết giờ | — | — |
| Sửa tự động được | 15 | 13 | 16 |
| Tổng góp ý sau gộp | 67 | 128 | 154 |
| Góp ý ngoài lỗi cài sẵn (chưa chấm tay) | 39 | 73 | 96 |
| Góp ý bị bỏ vì trích sai | 0 | 0 | 0 |
| Tác nhân lỗi | 1/5 | 0/20 | 0/30 |
| Thời gian một ca, trung vị (giây) | 220,8 (cận dưới, bị chặn bởi giới hạn 240 giây) | 340,2 | 438,2 |
| Thời gian một ca, nhỏ nhất–lớn nhất (giây) | 189,1–240,1 | 251,2–396,1 | 353,9–540,2 |
| Token cả đợt (vào + ra, không gồm đọc bộ nhớ đệm) | 232.858 (4 ca) | 703.742 (5 ca) | 1.050.008 (5 ca) |
| Token trung bình mỗi ca | 58.215 | 140.748 | 210.002 |

**Phát hiện (đọc kèm giới hạn ở cuối mục):**
1. **`full` không bắt thêm lỗi nào so với `event`** (cùng 30/30) nhưng tốn thêm khoảng 49% token và khoảng 29% thời gian một ca; chỉ thêm góp ý (154 so với 128).
2. **Tác nhân pháp lý của `full` không bắt được lỗi cài sẵn nào** (0 lỗi trúng vai dự kiến); 4 lỗi viện dẫn pháp luật do tác nhân nội dung bắt, và ở `event` (không có tác nhân pháp lý) cũng vẫn được bắt. Ở `full` có 3 góp ý pháp lý bị hạ thành "chưa kiểm chứng" vì thiếu nguồn https. Chỉ số khớp cơ học nên chưa chứng tỏ lập luận pháp lý đúng.
3. **`single` bắt hết ở các ca xong** (cả 4 lỗi viện dẫn, vì nó có công cụ tìm web) và rẻ nhất, nhưng **hết giờ 240 giây ở kb04** (lần đầu 3/5 ca hết giờ: kb04, kb05, kb01; chạy lại còn kb04). Nên không thể kết luận tổ nhiều tác nhân "bắt tốt hơn" tác nhân đơn; chênh lệch đo được là độ tin cậy hoàn tất, chi phí và độ chi tiết.

**Bản đối chứng sạch (mỗi dự thảo sửa tay hết 6 lỗi), `full` không chạy vì chi phí (ước thêm khoảng 1,05 triệu token):**

| Cấu hình | Ca hoàn tất | Góp ý | Góp ý "phải sửa" | Token |
|---|---|---|---|---|
| single | 4/5 (kb05 hết giờ) | 0 | 0 | 155.067 (4 ca) |
| event | 5/5 | 24 (kb01 0, kb02 4, kb03 0, kb04 2, kb05 18) | **9, cả 9 ở kb05** | 566.766 |
| full | không chạy | — | — | — |

Một người chấm tay 24 góp ý của `event` trên bản sạch: 2 lỗi thật người soạn bỏ sót (thiếu "TM. ỦY BAN NHÂN DÂN" trước "KT. CHỦ TỊCH" ở kb02 và kb04, **mới là phỏng đoán theo Nghị định 30/2020, chưa đối chiếu bản gốc**), 0 nói sai sự thật, 21 chủ quan "nên sửa", 1 trùng ý. Nghĩa là không có báo nhầm theo nghĩa sai sự thật, nhưng **nhiễu cao** (21/24) và **mức độ bị thổi phồng**: 9 góp ý "phải sửa" trên văn bản không còn lỗi cài sẵn nào (rủi ro báo nhầm mức nghiêm trọng, ở kb05).

**Mô phỏng sự cố (`incident`, 1 lượt mỗi sự cố, áp lên dự thảo gốc có lỗi):**

| Sự cố | Mục expect khớp | Góp ý | Giây | Token |
|---|---|---|---|---|
| sc01 mưa lớn (kb05) | 2/2 | 4 (đều must_fix) | 86,3 | 24.338 |
| sc02 giảng viên ốm (kb04) | 1/2 | 1 | 28,2 | 16.181 |
| sc03 cắt kinh phí, thêm đoàn (kb01) | 2/2 | 3 | 66,3 | 21.892 |

Tổng 5/6 mục khớp; mục không khớp là sức chứa phòng 50 chỗ so với 92 học viên ở sc02. Cả ba xong trong ≤ 86 giây và ≤ 24 nghìn token. Chỉ 3 sự cố nên chỉ đọc là "chạy được và nói đúng hướng", chưa phải độ chính xác.

**Giới hạn của phép đo** ([ket-qua-do.md mục 6](ket-qua-do.md)): (1) **một lượt mỗi cấu hình**, không có độ ổn định, không khoảng tin cậy, chênh nhỏ không đủ kết luận; (2) **một người chấm** nhãn góp ý, chưa có độ đồng thuận; (3) **dữ liệu tự soạn**, lỗi có chủ đích dễ lộ hơn lỗi thật, 30/30 có thể do độ khó thấp; (4) chấm cơ học bằng biểu thức; (5) bản sạch viết tay, `full` không đo trên bản sạch, góp ý ngoài lỗi cài sẵn chưa chấm tay; (6) `single` làm 6 vai nên không so ngang với `event` (4 vai); (7) giới hạn 240 giây làm hỏng `single`, bộ đo không dùng mô hình dự phòng như `ReviewOrchestrator`; (8) thời gian là thời gian thực với 2 ca song song, token không gồm đọc bộ nhớ đệm; (9) `incident` chỉ 3 mẫu, không Chủ tọa; (11) mô hình mặc định, không ghim phiên bản.

**Chưa đo:** tần suất Chủ tọa trích sai `id` ngoài việc mã bảo đảm 0 trong biên bản cuối (loại và đếm vào `droppedPriorities`); chất lượng nội dung biên bản của Chủ tọa so với người thật.

**Chỗ mã lệch thiết kế gốc hoặc thiết kế dự kiến ban đầu của nhóm** (đã đọc mã, ghi để khỏi bị hỏi bất ngờ):

| Điều thiết kế nói | Điều mã làm |
|---|---|
| Cờ `--print-timeout` | Không truyền; mã tự đặt bộ đếm giờ 240 giây rồi `child.kill()` |
| `sourceUrl` mở qua `openPathGuard` hoặc trình duyệt tích hợp | Giao diện chỉ hiện tên miền của địa chỉ `https`; bấm thì `shell.openExternal` (trình duyệt mặc định), **không qua `openPathGuard`**; phía main còn nhận cả `http` |
| Chủ tọa "có thể nhận toàn văn" (câu hỏi mở) | Chủ tọa chỉ nhận danh sách đã gộp, **không** toàn văn, không kèm đoạn sửa |
| Các tác nhân Rủi ro, Ngân sách rà lại dưới tình huống sự cố | Một tác nhân `incident` riêng, không chạy lại các vai khác; chế độ này không có Chủ tọa |
| Lưu biên bản và kết quả | Chỉ lưu khi bấm "Xuất biên bản" (Word, thư mục `Van-ban` của dự án); kết quả thẩm định và mô phỏng sự cố không lưu |
| Hộp xác nhận nêu số tác nhân | Dải xác nhận nêu việc gửi lên dịch vụ AI và "không dùng cho tài liệu mật"; số tác nhân chỉ ở gợi ý từng nút |
| Danh sách cấm có `unsandboxed(*)` | `agy 1.5.30` báo quy tắc này không hợp lệ và bỏ qua (không hại vì `command(*)` đã cấm) |

### 5.3. Demo
Kịch bản demo 5 phút và phương án dự phòng: [kich-ban-demo.md](kich-ban-demo.md). Slide: [slide-trinh-bay.pptx](slide-trinh-bay.pptx); lời thuyết trình: [loi-thuyet-trinh.md](loi-thuyet-trinh.md). `[điền: đường dẫn video quay demo và ảnh chụp màn hình, nếu đã quay]`

## 6. Hạn chế

Tổng hợp từ RR mục 5; nhóm bổ sung:
- Bộ đo nhỏ, tự soạn; chưa có văn bản thật, chưa có người thẩm định thật phân loại góp ý.
- Pháp lý hầu như không kèm nguồn dùng được; ứng dụng không tự đối chiếu nguồn.
- Độ mật chỉ phát hiện theo dấu ghi trong văn bản.
- Rào quyền: chưa thử quy tắc `allow` ở cấu hình người dùng và các công cụ MCP khác ngoài `eoffice/info`; danh sách cấm không ẩn công cụ, chỉ từ chối lúc gọi.
- Kết quả không lưu theo hội thoại (trừ biên bản xuất thủ công); chưa đưa chuỗi giao diện vào i18n.
- Phụ thuộc `agy`, tài khoản eHub ID và mô hình bên ngoài.
- **Riêng phần sự kiện:** số đo chỉ **một lượt mỗi cấu hình**, một người chấm, dữ liệu tự soạn (30/30 có thể do độ khó thấp); chưa có độ ổn định giữa các lần; bản sạch của `full` không chạy vì chi phí; chế độ Đầy đủ mất trung vị 438,2 giây một ca (cao nhất 540,2) và khoảng 210 nghìn token, nhiều hơn `event` khoảng 49% token và 29% thời gian mà không bắt thêm lỗi trên bộ này; tác nhân pháp lý của `full` không bắt lỗi cài sẵn nào; bản sạch `event` có 9 góp ý "phải sửa" ở kb05 dù văn bản đã sạch (rủi ro báo nhầm mức nghiêm trọng, nhiễu cao: 21/24 góp ý chủ quan); tác nhân đơn hết giờ 240 giây ở kb04 (và ở kb05 bản sạch); hai lỗi "thiếu TM. ỦY BAN NHÂN DÂN" ở kb02, kb04 mới là phỏng đoán theo Nghị định 30/2020; Chủ tọa chỉ thấy đoạn trích và vấn đề, không thấy toàn văn; tác nhân Ngân sách không có cờ "chưa kiểm chứng" riêng; kết quả mô phỏng sự cố không lưu được và giao diện chưa ghi rõ "kiểm tra suy luận, không phải dự báo"; nhãn kết luận của Chủ tọa chưa kèm chữ "gợi ý của AI" ngay trong khung; mô phỏng sự cố chỉ có 3 sự cố mẫu, đánh giá theo danh mục kiểm chứ không đo xác suất.
- Bộ đo cũ `reviewEval` chưa cập nhật cho các vai mới (đã có bộ đo mới `capstoneRun` thay thế cho phần sự kiện).

## 7. Hướng phát triển

1. Thử nốt rào quyền còn lại (quy tắc `allow` ở cấu hình người dùng, thêm công cụ MCP) trước khi phát hành; thêm test injection và test độ mật; bỏ hoặc đổi `unsandboxed(*)`.
2. Đối chiếu nguồn pháp lý bằng nguồn chính thống (cơ sở dữ liệu văn bản pháp luật) thay vì chỉ `search_web`.
3. Thí nghiệm đối chứng còn thiếu: lặp nhiều lượt để có độ ổn định; hạn mức song song 1/2/4; có/không Chủ tọa; chạy bản sạch cho `full`; chấm tay 208 góp ý "ngoài lỗi cài sẵn"; hai người chấm; cập nhật `reviewEval` cho các vai mới.
4. Bộ đo lớn hơn, văn bản thật đã ẩn danh, người thẩm định thật chấm.
5. Lưu kết quả thẩm định theo hội thoại (kể cả kết quả mô phỏng sự cố); đưa dòng "gợi ý của AI" vào ngay khung biên bản.
6. Danh mục kiểm tra thể thức thành kỹ năng (SOP) để cơ quan tự sửa; dùng chung bộ vai cho eEduAI. (câu hỏi mở 2, 3 của thiết kế gốc)
7. Mô phỏng sự cố có danh mục tình huống lớn hơn và đánh giá độ phủ phương án dự phòng; cho phép chạy lại các vai Rủi ro, Ngân sách dưới tình huống thay vì một tác nhân riêng.
8. Thống nhất kiểm địa chỉ nguồn giữa giao diện và main, mở qua cơ chế bảo vệ chung; thêm danh sách tên miền tin cậy.

## 8. Kết luận

Đề tài giải bài toán rà soát kế hoạch sự kiện và văn bản hành chính từ nhiều góc nhìn bằng một tổ tác nhân chuyên trách, có kiểm soát bằng mã. Phần đạt được: kiến trúc điều phối và gộp bằng mã kiểm thử được (333 test đạt), rào quyền được kiểm chứng bằng `agy` thật (kể cả việc tác nhân phụ kế thừa danh sách cấm), cổng chặn tài liệu mật, người duyệt luôn quyết định, và phần mở rộng sự kiện gồm hai tác nhân mới, Chủ tọa lập biên bản có mã kiểm tra, mô phỏng sự cố. Phần chưa đạt: số đo mới chỉ một lượt mỗi cấu hình, một người chấm, trên bộ nhỏ tự soạn, chưa có văn bản thật hay người dùng thật; tác nhân pháp lý chưa bắt được lỗi nào trên bộ này và chưa có nguồn đối chiếu chính thống; bản sạch có nhiễu cao và 9 góp ý "phải sửa" ở kb05 (rủi ro báo nhầm); tác nhân đơn hết giờ ở một ca. Bài học: bảo đảm nên đặt ở mã (đoạn trích có thật, `id` có thật, quyền công cụ) chứ không ở lời nhắc, và phải nói rõ phạm vi của mỗi phép đo.

## 9. Phân công

| Thành viên | MSSV | Nhiệm vụ | Sản phẩm / tệp | Tỷ lệ đóng góp |
|---|---|---|---|---|
| `[điền]` | `[điền]` | `[điền]` | `[điền]` | `[điền]` |
| `[điền]` | `[điền]` | `[điền]` | `[điền]` | `[điền]` |
| `[điền]` | `[điền]` | `[điền]` | `[điền]` | `[điền]` |
| `[điền]` | `[điền]` | `[điền]` | `[điền]` | `[điền]` |

## 10. Tài liệu tham khảo và phụ lục

- Danh sách tài liệu tham khảo (học thuật, kỹ thuật, pháp lý) do phiên tra cứu quản lý: [tai-lieu-tham-khao.md](tai-lieu-tham-khao.md).
- [Thiết kế gốc Tổ thẩm định](../thiet-ke-to-tham-dinh.md) (14/12/2026, bổ sung 15/12/2026)
- [Thiết kế hệ thống](thiet-ke-he-thong.md) · [Đánh giá thiết kế](danh-gia-thiet-ke.md) · [Rủi ro và đạo đức AI](rui-ro-dao-duc-ai.md) · [Kế hoạch đánh giá](ke-hoach-danh-gia.md) · [Kịch bản demo](kich-ban-demo.md) · [Câu hỏi dự kiến](cau-hoi-du-kien.md)
- Nghị định 30/2020/NĐ-CP về công tác văn thư (căn cứ thể thức)
- Mã nguồn chính (trong `main`): `packages/shared/src/review.ts`; `packages/core/src/main/services/review/` (`reviewOrchestrator.ts`, `runReviewer.ts`, `reviewerPrompts.ts`, `reviewIpc.ts`); `packages/core/src/renderer/stores/useReviewStore.ts`; `packages/core/src/renderer/components/auxiliary/ReviewPanel.tsx`, `ReviewModePicker.tsx`
- Phụ lục: bộ dự thảo mẫu và sự cố mẫu: [kich-ban/](kich-ban/README.md); kết quả chạy thô và bảng số đo: [`ket-qua-do.md`](ket-qua-do.md), [`ket-qua-tho/`](ket-qua-tho/); `[điền: ảnh chụp giao diện, nếu có]`
