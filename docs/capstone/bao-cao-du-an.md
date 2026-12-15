# Báo cáo dự án cuối khóa

**Đề tài:** Multi-Agent Event Planning & Operations Simulation: Tổ thẩm định đa tác nhân trong eGovAI
**Nhóm:** `[điền: tên nhóm]` · **Lớp/Khóa:** `[điền]` · **Giảng viên:** `[điền]` · **Ngày nộp:** `[điền]`

> Nội dung kỹ thuật tham chiếu ba tài liệu: [Thiết kế hệ thống](thiet-ke-he-thong.md) (TK), [Đánh giá thiết kế](danh-gia-thiet-ke.md) (ĐG), [Rủi ro và đạo đức AI](rui-ro-dao-duc-ai.md) (RR). Các ô `[điền: …]` còn lại chỉ là thông tin nhóm tự biết (tên, lớp, giảng viên, MSSV, phân công, ngày nộp) hoặc số đo chưa chạy. **Bản này đã đối chiếu với mã nhánh `claude/quizzical-galileo-8a599a` (commit `c9a43e5`, ngày 15/12/2026), mã đó chưa gộp vào `main`.** Danh sách việc người dùng phải kiểm tra trước khi nộp: [kiem-tra-cuoi.md](kiem-tra-cuoi.md).

## Tóm tắt

eGovAI là phần mềm máy tính (Windows, Electron) trợ lý soạn văn bản hành chính theo Nghị định 30/2020/NĐ-CP, chạy trên lõi AI `agy` qua tài khoản eHub ID. Đề tài xây **Tổ thẩm định**: khi cán bộ bấm Thẩm định, nhiều tác nhân chuyên trách (thể thức, căn cứ pháp lý, nội dung và số liệu, văn phong, và cho bài toán sự kiện: ngân sách, rủi ro, mô phỏng sự cố) chạy song song, tối đa hai tiến trình cùng lúc, mỗi tác nhân một lượt `agy` có danh sách cấm quyền và thư mục tạm rỗng. Góp ý được gộp **bằng mã**: loại đoạn trích không có trong dự thảo, gộp trùng, đánh dấu xung đột, xếp mức độ. Ở chế độ Sự kiện và Đầy đủ, một Chủ tọa chỉ đọc danh sách đã gộp rồi lập biên bản (kết luận, lý do, thứ tự xử lý), có mã kiểm tra. Người duyệt luôn là người quyết định: chọn, áp dụng, hoàn tác. Tài liệu mật bị chặn trước khi gửi. Kết quả đã có: mã và 70 test riêng cho phần thẩm định (333 test đạt toàn kho, 15/12/2026); phép đo thật ngày 14/12 trên bản 4 tác nhân cho thấy bắt 16/16 lỗi cài sẵn trên bộ mẫu nhỏ, tự soạn. Phần sự kiện (ngân sách, rủi ro, Chủ tọa, mô phỏng sự cố) đã có mã nhưng **chưa chạy `agy` thật qua bộ điều phối**; số đo chờ kết quả từ phiên chạy đo, xem [`ket-qua-do.md`](ket-qua-do.md).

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
5. Mở rộng bài toán sự kiện: tác nhân Ngân sách, Rủi ro; Chủ tọa ra biên bản; mô phỏng sự cố. (TK 4.2, 4.5, 4.6) **Đã có mã và test với `spawn` giả, chưa chạy thật.**

**Chỉ tiêu kỹ thuật có trong mã** (bảo đảm cơ học, không phụ thuộc mô hình): đoạn trích sai lọt vào danh sách góp ý = 0; `id` sai lọt vào biên bản = 0 (mã loại và đếm); tối đa 2 tiến trình `agy` cùng lúc; tối đa 240 giây mỗi tác nhân; một tác nhân lỗi không làm hỏng cả đợt. Về **tỷ lệ bắt lỗi**, nhóm không đặt ngưỡng phần trăm trước khi đo vì bộ đo nhỏ (30 lỗi, 5 dự thảo): chỉ báo cáo số đếm và khoảng nhỏ nhất-lớn nhất ([kế hoạch đánh giá mục 7](ke-hoach-danh-gia.md)).

## 3. Phạm vi

**Trong phạm vi**
- Thẩm định dự thảo văn bản ở tab Tài liệu của eGovAI với **bốn chế độ**: Nhanh (thể thức, văn phong), Sự kiện (thể thức, ngân sách, rủi ro, nội dung + Chủ tọa), Đầy đủ (thể thức, pháp lý, nội dung, văn phong, ngân sách, rủi ro + Chủ tọa), Mô phỏng sự cố (1 đến 3 sự cố). (TK 4.2)
- Chạy trên lõi `agy` qua eHub ID; Windows 10/11.
- Phần sự kiện đã làm: tác nhân Ngân sách (`budget`), Rủi ro (`risk`), Chủ tọa (`chair`) với biên bản có thể xuất ra Word, mô phỏng sự cố (`incident`) với 5 gợi ý hoặc tự nhập. Tất cả ở nhánh `claude/quizzical-galileo-8a599a`, chưa gộp vào `main`.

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
- Kiểm thử đơn vị cho gộp, hàng đợi, huỷ, hoàn tác, Chủ tọa, sự cố, xuất biên bản: `packages/shared/tests/review.test.ts` (31 test), `packages/core/tests/review.test.ts` (31), `packages/core/tests/reviewStore.test.ts` (8). **`pnpm test` chạy ở nhánh `claude/quizzical-galileo-8a599a` (commit `c9a43e5`) ngày 15/12/2026: 27 tệp test đạt, 1 tệp bỏ qua (`reviewEval`, chỉ chạy khi đặt `REVIEW_EVAL`); 333 test đạt, 1 bỏ qua trên tổng 334; thời gian chạy 20,66 giây.** Các test này dùng `spawn` giả hoặc hàm chạy giả, **không gọi AI thật**.
- Đo bằng `agy` thật: `REVIEW_EVAL=<tệp.json> npx vitest run reviewEval` với bộ mẫu `packages/core/tests/fixtures/reviewEval`. Giới hạn: bộ nhỏ, do người viết lời nhắc soạn (ĐG mục 1); và bộ đo ở nhánh chưa cập nhật cho các vai mới (chạy cả 7 vai kể cả `incident`), nên không tương đương bản 4 tác nhân cũ ([kế hoạch đánh giá mục 6](ke-hoach-danh-gia.md)).
- Kiểm chứng rào quyền thật bằng `agy 1.5.30` ngày 15/12/2026: MCP bị từ chối, tác nhân phụ kế thừa danh sách cấm, `agy` không có công cụ trình duyệt hay `read_url_content` (TK mục 9).
- Thí nghiệm bổ sung (so tác nhân đơn với tổ nhiều vai, có/không Chủ tọa, hạn mức song song, kịch bản sự kiện): theo [kế hoạch đánh giá](ke-hoach-danh-gia.md); kết quả: chờ kết quả từ phiên chạy đo, xem [`ket-qua-do.md`](ket-qua-do.md).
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
| Kiểm thử đơn vị (15/12, nhánh `c9a43e5`) | 333 test đạt, 1 bỏ qua; 70 test riêng cho thẩm định |

Cách đọc: số nhỏ, một lượt mỗi lần, mức giảm 14 → 5 không hoàn toàn do lời nhắc vì bộ mẫu cũng đổi. (ĐG mục 1; RR 3.3)

### 5.2. Phần mở rộng sự kiện [có mã, chưa chạy thật]

Đã có trong mã (đối chiếu từng tệp): tác nhân Ngân sách và Rủi ro với lời nhắc riêng; Chủ tọa với khuôn `MINUTES_SCHEMA`, kiểm tra `findingId`, cảnh báo cơ học khi kết luận Thông qua mà còn lỗi Phải sửa hoặc có tác nhân lỗi, xuất biên bản ra Word; chế độ mô phỏng sự cố với làm sạch đầu vào và quét độ mật; giao diện chọn chế độ, bảng tiến độ có Chủ tọa, khung biên bản, khung xung đột giữa các tác nhân. Kiểm chứng bằng test với `spawn` giả (TK 4.5, 4.6; 70 test thẩm định).

**Chưa có số đo thật** vì chưa chạy `agy` thật qua bộ điều phối cho các chế độ này:

| Chỉ số | Giá trị |
|---|---|
| Số kịch bản sự kiện thử | chờ kết quả từ phiên chạy đo, xem [`ket-qua-do.md`](ket-qua-do.md) |
| Thời gian một đợt đầy đủ (kể cả Chủ tọa) | chờ kết quả từ phiên chạy đo, xem [`ket-qua-do.md`](ket-qua-do.md) |
| Số token / chi phí một đợt | chờ kết quả từ phiên chạy đo (`agy` trả `usage` trong dòng `result`; bộ đo chưa giữ lại) |
| Biên bản trích sai `id` | mã bảo đảm 0 trong biên bản cuối (loại và đếm vào `droppedPriorities`); tần suất Chủ tọa trích sai: chờ kết quả từ phiên chạy đo |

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
- **Riêng phần sự kiện:** chưa chạy `agy` thật qua bộ điều phối cho Ngân sách, Rủi ro, Chủ tọa, mô phỏng sự cố nên chưa có số đo chất lượng, thời gian, token; chế độ Đầy đủ nay có 6 tác nhân + Chủ tọa nên chờ lâu hơn bản 4 tác nhân đã đo (chưa đo); Chủ tọa chỉ thấy đoạn trích và vấn đề, không thấy toàn văn; tác nhân Ngân sách không có cờ "chưa kiểm chứng" riêng; kết quả mô phỏng sự cố không lưu được và giao diện chưa ghi rõ "kiểm tra suy luận, không phải dự báo"; nhãn kết luận của Chủ tọa chưa kèm chữ "gợi ý của AI" ngay trong khung; mô phỏng sự cố chỉ có 3 sự cố mẫu, đánh giá theo danh mục kiểm chứ không đo xác suất.
- **Mã phần sự kiện chưa gộp vào `main`** (nằm ở nhánh `claude/quizzical-galileo-8a599a`); bộ đo `reviewEval` chưa cập nhật cho các vai mới.

## 7. Hướng phát triển

1. Thử nốt rào quyền còn lại (quy tắc `allow` ở cấu hình người dùng, thêm công cụ MCP) trước khi phát hành; thêm test injection và test độ mật; bỏ hoặc đổi `unsandboxed(*)`.
2. Đối chiếu nguồn pháp lý bằng nguồn chính thống (cơ sở dữ liệu văn bản pháp luật) thay vì chỉ `search_web`.
3. Thí nghiệm đối chứng: hạn mức song song 1/2/4; có/không Chủ tọa; đo thời gian, token (giữ lại `usage` mà `agy` đã trả), đúng/sai; cập nhật bộ đo `reviewEval` cho các vai mới.
4. Bộ đo lớn hơn, văn bản thật đã ẩn danh, người thẩm định thật chấm.
5. Lưu kết quả thẩm định theo hội thoại (kể cả kết quả mô phỏng sự cố); đưa dòng "gợi ý của AI" vào ngay khung biên bản.
6. Danh mục kiểm tra thể thức thành kỹ năng (SOP) để cơ quan tự sửa; dùng chung bộ vai cho eEduAI. (câu hỏi mở 2, 3 của thiết kế gốc)
7. Mô phỏng sự cố có danh mục tình huống lớn hơn và đánh giá độ phủ phương án dự phòng; cho phép chạy lại các vai Rủi ro, Ngân sách dưới tình huống thay vì một tác nhân riêng.
8. Thống nhất kiểm địa chỉ nguồn giữa giao diện và main, mở qua cơ chế bảo vệ chung; thêm danh sách tên miền tin cậy.

## 8. Kết luận

Đề tài giải bài toán rà soát kế hoạch sự kiện và văn bản hành chính từ nhiều góc nhìn bằng một tổ tác nhân chuyên trách, có kiểm soát bằng mã. Phần đạt được: kiến trúc điều phối và gộp bằng mã kiểm thử được (333 test đạt), rào quyền được kiểm chứng bằng `agy` thật (kể cả việc tác nhân phụ kế thừa danh sách cấm), cổng chặn tài liệu mật, người duyệt luôn quyết định, và phần mở rộng sự kiện gồm hai tác nhân mới, Chủ tọa lập biên bản có mã kiểm tra, mô phỏng sự cố. Phần chưa đạt: các chế độ mới chưa chạy `agy` thật nên chưa có số đo; bộ đo nhỏ, tự soạn, chưa có văn bản thật hay người dùng thật; pháp lý chưa có nguồn đối chiếu chính thống; mã chưa gộp vào nhánh chính. Bài học: bảo đảm nên đặt ở mã (đoạn trích có thật, `id` có thật, quyền công cụ) chứ không ở lời nhắc, và phải nói rõ phạm vi của mỗi phép đo.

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
- Mã nguồn chính (nhánh `claude/quizzical-galileo-8a599a`): `packages/shared/src/review.ts`; `packages/core/src/main/services/review/` (`reviewOrchestrator.ts`, `runReviewer.ts`, `reviewerPrompts.ts`, `reviewIpc.ts`); `packages/core/src/renderer/stores/useReviewStore.ts`; `packages/core/src/renderer/components/auxiliary/ReviewPanel.tsx`, `ReviewModePicker.tsx`
- Phụ lục: bộ dự thảo mẫu và sự cố mẫu: [kich-ban/](kich-ban/README.md); kết quả chạy thô và bảng số đo: [`ket-qua-do.md`](ket-qua-do.md) (chờ kết quả từ phiên chạy đo); `[điền: ảnh chụp giao diện, nếu có]`
