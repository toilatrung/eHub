# Kịch bản demo 5 phút

Dự án cuối khóa · Soạn ngày 15/12/2026 · Dữ liệu demo: [kb01-hoi-nghi-tong-ket.md](kich-ban/kb01-hoi-nghi-tong-ket.md) và [su-co-mau.json](kich-ban/su-co-mau.json) (**dữ liệu mô phỏng**).

Nhãn: **[Đã có]** có trong mã, đã đối chiếu; **[Chưa chạy thật]** đã đo bằng `agy` thật qua bộ đo (15–16/12/2026, xem [`ket-qua-do.md`](ket-qua-do.md)) nhưng **chưa chạy thử qua giao diện ứng dụng**, nên chỉ đưa vào demo sau khi nhóm chạy thử đủ ổn định; **[Cần làm]** nhóm chuẩn bị.

**Điều kiện về mã:** ngân sách, rủi ro, Chủ tọa, chế độ Sự kiện và mô phỏng sự cố (commit `c9a43e5`) **đã gộp vào `main`**. Bản cài đặt dùng để demo phải được build từ `main` hiện tại hoặc mới hơn; một bản cài cũ trước khi gộp chỉ có hai chế độ Nhanh/Đầy đủ 4 tác nhân và **không** có các phần trên. Kiểm tra bằng cách xem nút **Thẩm định** có các lựa chọn Nhanh, Sự kiện, Đầy đủ, "Mô phỏng sự cố…" hay không.

Chưa diễn tập, chưa chạy tác nhân AI thật qua giao diện ứng dụng (số đo thật chỉ từ bộ đo). Thời gian từng bước là kế hoạch, phải bấm giờ khi tập.

## 1. Thông điệp phải còn lại sau 5 phút

1. Nhiều tác nhân chuyên trách rà song song, nhìn được những lỗi mà một người soạn dễ bỏ sót (cộng sai, vượt định mức, trùng lịch, viện dẫn sai).
2. **AI chỉ góp ý, người duyệt quyết định**: tích chọn, áp dụng, hoàn tác.
3. An toàn làm bằng mã: chặn tài liệu mật trước khi gửi, danh sách cấm quyền, đoạn trích bịa bị loại.
4. Nói thật về giới hạn: bộ đo nhỏ, dữ liệu tự soạn.

## 2. Chuẩn bị (trước 1 ngày và trước 15 phút)

**[Cần làm] Trước 1 ngày**

- [ ] Máy demo cài sẵn eGovAI, đăng nhập eHub ID (phiên được cấp thì `agy` mới chạy; chưa có phiên thì ứng dụng không chạy `agy`, xem commit `2428bce`). Ghi lại số phiên bản hiển thị trong ứng dụng.
- [ ] Đưa nội dung `kb01` (bỏ dòng chú thích `<!-- ... -->` đầu tệp) vào một tài liệu ở tab Tài liệu. **Đã đọc mã:** thẩm định chạy trên **bản nháp tài liệu do hội thoại tạo ra** (`liveDraft` có `conversationId`, `messageId`; không chạy khi bản nháp còn đang sinh hoặc rỗng), không phải tệp bất kỳ. Nên nhờ trợ lý trong một hội thoại đưa nguyên văn `kb01` thành bản nháp rồi mở ở tab Tài liệu. [Cần xác nhận] cách nạp cụ thể trên máy demo; thử trước.
- [ ] Chạy thử **ít nhất 3 lần** đủ quy trình ở chế độ Đầy đủ. Ghi thời gian mỗi lần, số góp ý, góp ý nào lặp lại ổn định. Chọn 3 góp ý lần nào cũng thấy làm điểm nhấn (gợi ý: tổng cộng 17.050.000, họp Ban Tổ chức trùng giờ, Luật Ngân sách ghi năm 2016); **đừng hứa trước số lỗi bắt được**, vì mỗi lần chạy khác nhau.
- [ ] **Quay clip dự phòng** (mục 6) từ lần chạy tốt nhất; chụp ảnh màn hình từng bước.
- [ ] Chuẩn bị tài liệu có dòng `TỐI MẬT` đứng riêng (cho bước 6, chạy được cả khi mất mạng).
- [ ] Sao lưu: video, ảnh, slide dạng PDF trên USB và trên máy thứ hai.
- [ ] [Chưa chạy thật] Chạy thử sự cố `sc01-mua-lon` trên `kb05` bằng nút **Mô phỏng sự cố…** (chọn gợi ý "Mưa lớn đúng ngày tổ chức" hoặc nhập lại từ `su-co-mau.json`); chỉ đưa vào demo nếu chạy ổn định ít nhất 2 trên 3 lần. Lưu ý: chế độ này **không có biên bản của Chủ tọa** và kết quả **không lưu được**; biên bản chỉ có ở chế độ Sự kiện và Đầy đủ.
- [ ] [Chưa chạy thật] Chạy thử chế độ **Sự kiện** trên `kb01`/`kb05`: 4 tác nhân rồi Chủ tọa, thử nút **Xuất biên bản**; ghi thời gian. Chế độ Đầy đủ nay có 6 tác nhân + Chủ tọa nên **chờ lâu hơn** bản 4 tác nhân đã đo (122 giây); chưa đo thời gian mới.

**Trước 15 phút**

- [ ] Kiểm tra mạng; mở sẵn điểm phát sóng điện thoại làm dự phòng.
- [ ] Đăng nhập lại eHub ID nếu phiên sắp hết.
- [ ] Đóng các cửa sổ không liên quan; tắt thông báo; mở sẵn tab Tài liệu với `kb01`, video dự phòng ở cửa sổ thứ hai.
- [ ] Phóng to cỡ chữ để người cuối phòng đọc được.

## 3. Kịch bản từng bước

| Giờ | Bước | Thao tác | Lời nói chính | Nếu trục trặc |
|---|---|---|---|---|
| 0:00-0:30 | 1. Bài toán | Một slide: sơ đồ các tác nhân song song (thể thức, pháp lý, nội dung, văn phong, ngân sách, rủi ro), gộp bằng mã, Chủ tọa lập biên bản, người duyệt | "Một kế hoạch sự kiện sai số học hay trùng lịch thường bị bỏ sót vì mỗi người chỉ nhìn một góc. Chúng em cho sáu tác nhân chuyên trách rà song song, gộp thành một danh sách, rồi một Chủ tọa lập biên bản để người duyệt quyết định." | Bỏ qua slide, nói miệng |
| 0:30-1:00 | 2. Dự thảo | Mở `kb01` ở tab Tài liệu, kéo qua phần dự toán | "Đây là kế hoạch hội nghị giả của UBND xã Bình Minh, dữ liệu mô phỏng. Chúng em cài sẵn 6 lỗi nhưng chưa nói cho hệ thống." (Không đọc hết lỗi) | Có thể mở bản ảnh chụp |
| 1:00-1:25 | 3. Bắt đầu thẩm định | Bấm **Thẩm định**, chọn **Đầy đủ** (6 tác nhân + Chủ tọa), đọc dải xác nhận | "Dải xác nhận nói rõ nội dung sẽ gửi lên dịch vụ AI và không dùng cho tài liệu mật. Đây là quyết định của người dùng." (Dải này không nêu số tác nhân; số tác nhân hiện ở gợi ý khi rê chuột vào từng nút.) | Xem mục 4, tình huống T1-T3 |
| 1:25-2:40 | 4. Chờ và thuyết minh an toàn | Chỉ vào bảng tiến độ (chờ, đang rà, xong, lỗi; **Chủ tọa** nằm cuối và chỉ chạy sau cùng), nút **Dừng** | Nói trong lúc chờ: "Tối đa 2 tiến trình cùng lúc. Mỗi tác nhân chạy trong thư mục rỗng, bị cấm ghi tệp và chạy lệnh bằng danh sách cấm. Trước khi gửi, hệ thống đã quét dấu độ mật. Một tác nhân lỗi không làm hỏng cả đợt." | Quá 2 phút chưa xong (dự kiến, vì Đầy đủ trung vị 438 giây): mục 4, T4; dùng clip quay trước |
| 2:40-3:30 | 5. Đọc kết quả | Chỉ vào **khung Biên bản thẩm định** (kết luận, lý do, thứ tự xử lý) rồi danh sách theo mức độ. Mở 3 góp ý chọn trước: đoạn gốc, vấn đề, đề xuất. Nếu có, chỉ vào khung "Xung đột giữa các tác nhân" và dòng cảnh báo vàng khi Chủ tọa kết luận Thông qua mà còn lỗi Phải sửa | "Mỗi góp ý có đoạn gốc trích nguyên văn. Đoạn nào không có trong dự thảo bị bỏ và đếm. Góp ý pháp lý không có nguồn dùng được bị hạ xuống 'chưa kiểm chứng', không cho áp tự động." | Nếu một góp ý chọn trước không xuất hiện, nói thật rồi dùng góp ý khác |
| 3:30-4:00 | 6. Áp dụng và hoàn tác | Tích góp ý sửa được (ví dụ tổng cộng), bấm **Áp dụng**, chỉ chỗ văn bản đổi; bấm hoàn tác | "AI không tự sửa. Cán bộ chọn, áp dụng, và hoàn tác được." | Nếu áp lỗi: đọc thông báo, nói "đoạn không khớp được báo lại, không bỏ qua im lặng" |
| 4:00-4:25 | 7. Chặn tài liệu mật | Chèn dòng `TỐI MẬT` vào một tài liệu, bấm **Thẩm định** | "Có dấu mật thì chặn toàn bộ, không tác nhân nào được khởi chạy, và ghi vào nhật ký." (chạy được cả khi mất mạng) | Dùng ảnh/clip |
| 4:25-5:00 | 8. Số đo và hạn chế | Slide bảng kết quả ([số đo thật](ket-qua-do.md), [bảng trong kế hoạch đánh giá](ke-hoach-danh-gia.md)) | "Trên 5 dự thảo mô phỏng, 30 lỗi cài sẵn, một lượt mỗi cấu hình: chế độ Sự kiện và chế độ Đầy đủ đều bắt 30/30; tác nhân đơn bắt 24/24 ở 4 ca xong nhưng hết giờ 240 giây ở một ca. Chế độ Đầy đủ không bắt thêm lỗi nào mà tốn thêm khoảng 49% token và 29% thời gian. Trên bản đã sửa sạch, chế độ Sự kiện không nói sai sự thật nhưng có 9 góp ý 'phải sửa' ở một kịch bản. Giới hạn: một lượt, một người chấm, dữ liệu tự soạn, nên chưa kết luận được độ ổn định." | Nếu bị hỏi số khác: chỉ nói số có trong `ket-qua-do.md`; không có thì nói "chưa đo". Số cũ 14/12 (bản 4 tác nhân) chỉ dùng như tham khảo |

[Chưa chạy thật] Nếu chạy thử ổn: thay một nửa bước 5 bằng **tác nhân Ngân sách và Rủi ro** (đưa lên vai nào bắt lỗi nào) và dùng 25 giây cuối bước 8 để chiếu **sự cố mẫu** `sc01-mua-lon` (chế độ **Mô phỏng sự cố…**; không có biên bản của Chủ tọa ở chế độ này). Nếu máy demo chưa có bản build mới hoặc chạy không ổn, **không** trình bày như đã có; nói đây là hướng phát triển.

Các con số trong bước 8 chỉ lấy từ [`ket-qua-do.md`](ket-qua-do.md) (đo 15–16/12/2026, một lượt mỗi cấu hình): single 24/24 ở 4 ca xong (kb04 hết giờ), event 30/30, full 30/30; token mỗi ca trung bình 58.215 / 140.748 / 210.002; thời gian một ca trung vị 220,8 (cận dưới) / 340,2 / 438,2 giây. **Hệ quả cho demo trực tiếp:** chế độ Đầy đủ mất trung vị 438 giây (7 phút 18 giây) một dự thảo, dài hơn cả buổi 5 phút; bước 4 không thể chờ thật, phải dùng clip quay trước hoặc tua nhanh có ghi chú. Không lấy số ước đoán. Số đã đo trước (tham khảo, 14/12/2026, **bản 4 tác nhân cũ**): 122 giây cho 4 tác nhân trên dự thảo 3 dòng; 16/16 lỗi trên bộ mẫu 10 dự thảo (bộ nhỏ, tự soạn).

## 4. Phương án dự phòng

Nguyên tắc: **quyết định trước, không quyết định lúc đang đứng trên bục.** Mỗi tình huống có một hành động duy nhất.

| Mã | Tình huống | Dấu hiệu | Hành động | Lời nói |
|---|---|---|---|---|
| T1 | Mất mạng hoặc dịch vụ AI không phản hồi | Tác nhân đứng ở "chờ" hoặc "đang chạy" quá 30 giây không đổi; hoặc báo lỗi kết nối | Bấm **Dừng**. Mở clip dự phòng (đã quay từ lần chạy thật). Thử điểm phát sóng điện thoại **một lần** nếu còn trên 3 phút | "Mạng đang trục trặc, em chiếu lại lần chạy thật đã quay hôm [ngày]." Luôn nói rõ đó là bản quay |
| T2 | Phiên eHub ID hết hạn, ứng dụng không chạy `agy` | Thông báo yêu cầu tài khoản | Đăng nhập lại nếu mất dưới 30 giây; không thì clip dự phòng | Như T1 |
| T3 | Một vài tác nhân báo lỗi (hết giờ, quá tải) | Trạng thái "lỗi" ở một số vai; danh sách vẫn ra | **Biến thành điểm nhấn**: "Một tác nhân lỗi không làm hỏng cả đợt; kết quả ghi rõ phần nào chưa được thẩm định." Tiếp tục bước 5 với phần có | Giải thích, không xin lỗi |
| T4 | Chạy quá lâu (quá 2 phút 30 giây ở bước 4) | Chưa xong khi đồng hồ chỉ 2:40 | Chuyển sang clip dự phòng của bước 5; để lần chạy thật chạy nền và quay lại nếu xong. **Không** chuyển sang chế độ Nhanh: chế độ Nhanh chỉ có thể thức và văn phong, sẽ bỏ lỡ gần hết lỗi của `kb01` | "Mô hình đang chậm; em chuyển sang kết quả đã quay" |
| T5 | Lần chạy thật bắt thiếu hoặc nhầm | Không thấy góp ý điểm nhấn | Nói thật, dùng góp ý đang có. Không chỉnh tay kết quả | "Đây là lần chạy trực tiếp, mỗi lần một khác; số liệu đo lặp nhiều lần nằm ở bảng." |
| T6 | Áp dụng báo đoạn không khớp | Thông báo đoạn không khớp | Đọc thông báo, nói đó là bảo vệ có chủ ý | "Hệ thống không sửa bừa; đoạn không khớp được báo lại." |
| T7 | Ứng dụng treo hoặc sập | Cửa sổ không phản hồi | Mở lại; nếu quá 20 giây thì chuyển hẳn sang clip, xem tiếp từ bước đang dở | Bình tĩnh nói "em chuyển sang bản quay" |
| T8 | Máy hỏng, không chiếu được | | Máy thứ hai với video và slide PDF; nếu không có thì trình bày bằng ảnh chụp trong slide | |
| T9 | Hết giờ | Còn dưới 40 giây ở bước 6 | Bỏ bước 7 (chặn mật), nhưng giữ bước 8 (hạn chế) | |
| T10 | Giám khảo hỏi dữ liệu thật | | "Toàn bộ là dữ liệu mô phỏng; chúng em không đưa văn bản thật của cơ quan nào vào demo." | |

**Bộ không cần mạng** (giữ một mục luôn chạy được cả khi mất mạng):

1. Bước 7: chặn tài liệu mật chạy ở máy, trước khi gọi AI.
2. Chạy kiểm thử đơn vị liên quan: `npx vitest run review` ở thư mục gốc kho mã (gồm `packages/shared/tests/review.test.ts`, `packages/core/tests/review.test.ts`, `reviewStore.test.ts`; test `reviewEval` tự bỏ qua nếu không đặt `REVIEW_EVAL`). Đã chạy `pnpm test` ngày 15/12/2026 (commit `c9a43e5`, nay trong `main`): 333 test đạt, 1 bỏ qua (`reviewEval`); riêng ba tệp thẩm định có 31 + 31 + 8 = 70 test. **[Cần làm]** chạy lại trên máy demo và chụp kết quả trước khi nêu số.

## 5. Phân vai (nhóm điền)

| Vai | Người | Việc |
|---|---|---|
| Thuyết trình | [Điền] | Lời nói |
| Thao tác | [Điền] | Chuột bàn phím, không nói |
| Dự phòng | [Điền] | Giữ clip, ảnh, máy thứ hai; ra hiệu theo mã T1-T10 |
| Bấm giờ | [Điền] | Báo mốc 2:40 và 4:00 |

## 6. Ghi chú quay video

**Mục đích:** (a) bản dự phòng khi demo trực tiếp lỗi; (b) bản nộp kèm báo cáo. Hai bản có thể dùng chung cảnh quay.

**Kỹ thuật**

- Độ phân giải 1920x1080, 30 hình/giây; quay màn hình bằng công cụ có sẵn của Windows hoặc OBS; âm thanh thu bằng micro rời, tắt quạt, quay ở phòng yên tĩnh.
- Quay **từng cảnh riêng** theo bảng ở mục 3 (cảnh 1-8), để thay riêng được cảnh hỏng. Mỗi cảnh quay dư vài giây đầu và cuối.
- Cảnh chờ tác nhân: giữ đồng hồ thời gian thật hiện trên màn hình; được tua nhanh nhưng **phải ghi chú "tua nhanh x[điền]" trên hình** và không giấu thời gian thực. Ghi lại thời gian chờ thật để nói trong lời bình.
- Phụ đề tiếng Việt cho mọi lời nói; chữ đủ lớn.
- Thêm nhãn cố định góc màn hình: "Dữ liệu mô phỏng".
- Ghi tên video kèm ngày, phiên bản ứng dụng, mô hình nếu hiển thị.

**Riêng tư và an toàn khi quay (bắt buộc)**

- Trước khi quay: đóng thư điện tử, tin nhắn, thông báo hệ thống; ẩn thanh tác vụ có thông tin cá nhân.
- **Không để lộ**: địa chỉ thư của tài khoản eHub ID, tên người dùng Windows và đường dẫn có thư mục cá nhân, mã phiên, khóa API, địa chỉ máy chủ nội bộ. Nếu có hiện, che hoặc cắt trước khi công bố.
- Chỉ dùng dữ liệu mô phỏng trong kho này; không mở văn bản thật.
- Xem lại video **hai lần** (hình rồi tiếng) trước khi tải lên hoặc nộp.

**Dựng**

- Độ dài mục tiêu 4:30 đến 5:00 cho bản trình bày; có thể có bản dài hơn cho báo cáo với phần giải thích.
- Mở đầu 5 giây tên đề tài, nhóm; kết thúc là slide hạn chế và cách chạy lại.
- Giữ lần chạy **không đẹp** nếu nó là lần thật: nếu chỉ có lần chạy bắt được 6/6, ghi trên hình đó là một lần chạy cụ thể, số đo lặp nằm ở [kế hoạch đánh giá](ke-hoach-danh-gia.md).
- Lưu tệp gốc chưa dựng, tệp đã dựng, và tệp kết quả thô của lần chạy dùng để quay.

## 7. Việc nhóm phải tự làm hoặc điền

| Việc | Ghi chú |
|---|---|
| Diễn tập và bấm giờ ít nhất 2 lần | Điều chỉnh mốc thời gian ở mục 3 |
| Quay clip dự phòng, chụp ảnh từng bước | Mục 6 |
| Xác nhận cách nạp `kb01` vào tab Tài liệu | Mục 2 |
| Số đo bước 8 đã điền từ [`ket-qua-do.md`](ket-qua-do.md) | Kiểm lại số trên slide cho khớp; không dùng số ước đoán |
| [Chưa chạy thật] Quyết định có đưa tác nhân Ngân sách, Rủi ro, Chủ tọa, sự cố vào demo không | Chỉ khi máy demo có bản build từ `main` (đã gồm `c9a43e5`) và chạy ổn; nhớ rằng chế độ Đầy đủ chờ trung vị 438 giây |
| Phân vai ở mục 5 | |
