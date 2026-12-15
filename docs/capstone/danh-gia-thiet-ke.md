# Đánh giá thiết kế: các phương án cho Tổ thẩm định đa tác nhân

Dự án cuối khóa · Soạn ngày 15/12/2026, đối chiếu với mã commit `c9a43e5` (nay đã gộp vào `main`), bổ sung số đo 15–16/12/2026 · Xem [Thiết kế hệ thống](thiet-ke-he-thong.md), [Rủi ro và đạo đức AI](rui-ro-dao-duc-ai.md), [Báo cáo dự án](bao-cao-du-an.md).

## 1. Cách đọc tài liệu này

Có bốn quyết định thiết kế. Với mỗi quyết định, tài liệu nêu các lựa chọn, chấm theo năm tiêu chí (chi phí, độ tin cậy, kiểm thử được, bảo mật, độ trễ), nêu đánh đổi và lý do chọn.

**Về số liệu.** Chỉ dùng số đã đo và ghi trong [thiết kế gốc](../thiet-ke-to-tham-dinh.md) (các phép thử ngày 14/12/2026). Các phép đo đều **nhỏ**: mỗi cấu hình chạy một đến hai lần, bộ mẫu 10 dự thảo tự soạn. Chúng cho thấy hướng, không đủ để kết luận thống kê. Chỗ nào chưa có số đo, bảng ghi "chưa đo" và việc chấm điểm là **nhận định định tính**, không phải kết quả đo. Phần ngân sách, rủi ro, Chủ tọa và mô phỏng sự cố nay **đã có mã, test với `spawn` giả và đã đo bằng `agy` thật một lượt mỗi cấu hình** (15–16/12/2026, [`ket-qua-do.md`](ket-qua-do.md)); phép đo mới này cũng **nhỏ**: 1 lượt, một người chấm, 5 dự thảo tự soạn. Nhãn **[chưa chạy thật]** còn lại chỉ nghĩa là chưa đo riêng (ví dụ Chủ tọa) hoặc chưa chạy qua giao diện.

### Số liệu đã đo (nguồn: thiết kế gốc mục 4 và 10)

| Phép đo | Kết quả |
|---|---|
| Một tác nhân, chế độ mặc định, cấm chạy lệnh, một câu hỏi tra cứu | 80 giây, khoảng 29 nghìn token, nhiều lượt `search_web` |
| Chạy thật chế độ Đầy đủ (**bản 4 tác nhân cũ**), dự thảo 3 dòng, một lần | 122 giây; không tác nhân lỗi; bắt đủ 4/4 lỗi cài sẵn; 2 góp ý bị bỏ vì đoạn trích không khớp |
| Bộ mẫu 10 dự thảo, 16 lỗi cài sẵn, chế độ Đầy đủ, mỗi lần một lượt | Bắt được 16/16 (cả đo nền lẫn sau chỉnh); sửa tự động được 9; góp ý ngoài lỗi cài sẵn 14 → 5; đoạn trích sai 0; tác nhân lỗi 0 |
| Tác nhân pháp lý trên bộ mẫu | Phát hiện đúng 3/3 lỗi viện dẫn nhưng không lần nào kèm nguồn dùng được, nên cả 3 bị hạ xuống "chưa kiểm chứng" |
| Rào quyền (mỗi trường hợp một lần) | Không có danh sách cấm: ghi được tệp trong thư mục làm việc và lệnh được chạy. Có danh sách cấm: ghi tệp, chạy lệnh, đọc tệp ngoài thư mục đều bị từ chối; `search_web` và `--json-schema` vẫn chạy |
| Cấu hình `--mode plan` | Lần không dặn gì: tác nhân gọi `curl` bị từ chối, `SUCCESS` nhưng `response` rỗng. Lần cấm lệnh: tác nhân tự lập kế hoạch và xin xác nhận; URL là link chuyển hướng |

Hạn chế các số này (từ chính thiết kế gốc): bộ mẫu do người viết lời nhắc soạn, lỗi rõ ràng, chưa có văn bản thật; mức giảm 14 → 5 không hoàn toàn do chỉnh lời nhắc vì bộ mẫu cũng đổi; chưa đo chi phí token cho văn bản dài nhiều viện dẫn.

## 2. Quyết định 1: tuần tự hay song song

| Lựa chọn | Mô tả |
|---|---|
| A. Tuần tự | Mỗi tác nhân chạy xong mới đến tác nhân sau; tác nhân sau có thể đọc góp ý của tác nhân trước |
| B. Song song không giới hạn | Mở cùng lúc mọi tiến trình `agy` (4 ở bản cũ, 6 ở chế độ Đầy đủ hiện nay) |
| C. **Song song có hàng đợi, tối đa 2** (đã chọn) | `acquire/release` dùng chung cho mọi đợt thẩm định; Chủ tọa (nếu có) chạy **sau** mọi tác nhân thành viên, cũng qua hàng đợi này |

| Tiêu chí | A | B | C |
|---|---|---|---|
| Chi phí token | Tương đương nhau nếu mỗi vai vẫn nhận toàn văn; A có thể tăng nếu truyền thêm ngữ cảnh | Tương đương | Tương đương |
| Độ trễ | Tệ nhất: cộng dồn thời gian các vai | Tốt nhất về lý thuyết | Trung gian |
| Độ tin cậy | Lỗi một vai có thể kéo theo vai sau nếu phụ thuộc kết quả | Dễ chạm giới hạn máy chủ (quá tải 429/503) và tranh CPU/bộ nhớ trên máy cán bộ | Giảm áp lực lên máy chủ và máy |
| Kiểm thử được | Dễ (xác định thứ tự) | Khó hơn (cạnh tranh) | Có test riêng: không quá 2 cùng lúc, kể cả giữa hai đợt |
| Bảo mật | Không khác biệt | Không khác biệt | Không khác biệt |

**Đo được:** 4 tác nhân song song (hạn mức 2) mất 122 giây trên dự thảo 3 dòng; một tác nhân có tra cứu riêng đã mất 80 giây. Tức là 4 vai trong 122 giây, **ít hơn nhiều** so với bốn lần 80 giây nối tiếp. Số đo 122 giây là của bản 4 tác nhân cũ; chế độ Đầy đủ hiện nay (6 tác nhân + Chủ tọa chạy sau cùng) với hạn mức 2 sẽ cần ít nhất bốn "đợt" nối tiếp nên dự kiến chậm hơn, **chưa đo**. Lưu ý hai số đo khác điều kiện (câu hỏi khác nhau, mỗi bên một lần) nên chỉ dùng để thấy hướng, không tính được hệ số tăng tốc chính xác. Chưa đo cấu hình tuần tự, chưa đo hạn mức khác 2.

**Đánh đổi:** hạn mức 2 là con số thận trọng, chọn theo giới hạn máy và máy chủ, **chưa tối ưu bằng thực nghiệm**. Các vai không đọc kết quả của nhau, nên không có "tranh luận"; đổi lại không có lỗi lan truyền và kiểm thử đơn giản. Bộ điều phối dùng bộ đếm riêng, không tranh 3 phiên của chat.

**Lý do chọn C.** Các vai độc lập về dữ liệu (đều chỉ đọc cùng một dự thảo), nên song song không mất gì; hạn mức giữ cho máy và dịch vụ không quá tải, và có cơ chế thử mô hình khác một lần khi quá tải (`runWithFallback`).

## 3. Quyết định 2: có hay không tác nhân tổng hợp

| Lựa chọn | Mô tả |
|---|---|
| A. **Không có tác nhân tổng hợp** (giữ cho chế độ Nhanh và Mô phỏng sự cố) | Gộp, xếp mức độ, phát hiện xung đột bằng `mergeFindings` |
| B. Có tác nhân tổng hợp (LLM) đọc mọi góp ý rồi viết kết quả cuối | |
| C. Lai: gộp bằng mã trước, rồi một Chủ tọa chỉ viết biên bản (**đã chọn cho chế độ Sự kiện và Đầy đủ**, [chưa chạy thật]) | |

| Tiêu chí | A | B | C |
|---|---|---|---|
| Chi phí | Thấp nhất: không thêm lượt gọi (thiết kế gốc: "rẻ hơn một lượt gọi") | Thêm một lượt, đầu vào gồm toàn bộ góp ý (và thường cả dự thảo) | Thêm một lượt nhưng đầu vào gọn hơn B |
| Độ tin cậy | Kết quả ổn định giữa các lần chạy phần gộp | Có thể tạo góp ý mới, sai đoạn trích, hoặc làm rơi góp ý | Phần góp ý vẫn do mã; rủi ro dồn vào biên bản |
| Kiểm thử | Có test cho: bỏ đoạn bịa, gộp trùng, xung đột, không áp đoạn lặp, sắp thứ tự | Khó: kết quả không xác định | Phần gộp kiểm thử được; biên bản chỉ kiểm tra được cấu trúc (mọi `id` nhắc đến phải có thật) |
| Bảo mật | Không thêm bề mặt | Thêm một lượt chứa toàn văn + góp ý gửi ra ngoài | Có thể giữ đầu vào chỉ là danh sách đã gộp |
| Độ trễ | Không thêm | Cộng thêm một lượt nối tiếp | Cộng thêm một lượt nối tiếp |

**Đo được:** chưa tách riêng chi phí hay độ trễ của Chủ tọa; chỉ có tổng từng ca, trong đó `event` (4 tác nhân + Chủ tọa) trung vị 340,2 giây và 140.748 token một ca, `full` (6 + Chủ tọa) 438,2 giây và 210.002 token ([ket-qua-do.md](ket-qua-do.md), một lượt). Căn cứ chọn là lập luận cấu trúc và kết quả đo của phần gộp bằng mã: trên bộ mẫu 10 dự thảo, đoạn trích sai sau gộp là 0.

**Điều kiện thiết kế gốc đặt ra để thêm tác nhân tổng hợp:** "nếu thực tế có nhiều góp ý trùng ý nhưng khác đoạn". Phần gộp bằng mã chỉ gộp được khi **cùng vị trí và cùng đề xuất**; hai góp ý cùng ý nhưng khác đoạn thì vẫn là hai góp ý. Chưa có số liệu đo tần suất hiện tượng này.

**Đánh đổi với phương án C (Chủ tọa).** Đề tài cần một sản phẩm đọc được ở cấp quản lý (biên bản), thứ danh sách góp ý rời không cho. C giữ phần có kiểm chứng được ở mã và dồn phần "văn xuôi" vào Chủ tọa, chấp nhận một lượt gọi thêm. Điều kiện để C không phá bảo đảm hiện có **đã được mã thực hiện** (đối chiếu `review.ts`, `reviewerPrompts.ts`): (1) Chủ tọa chỉ nhận danh sách góp ý đã gộp (không nhận toàn văn, không kèm đoạn sửa); (2) khuôn `MINUTES_SCHEMA` không có trường để tạo góp ý, `parseMinutes` bỏ mọi trường lạ; (3) `findingId` không có thật bị bỏ và đếm (`droppedPriorities`); (4) kết luận Thông qua mà còn lỗi Phải sửa, hoặc còn tác nhân lỗi, thì mã gắn `warning`; (5) Chủ tọa lỗi không làm mất danh sách góp ý (`chairError`). Phần này có test với hàm chạy giả (`review.test.ts`: Chủ tọa tạo góp ý thì bị bỏ; Chủ tọa sai khuôn; mọi tác nhân lỗi thì không gọi Chủ tọa; Chủ tọa nằm trong hạn mức 2). **Chưa đo** độ trễ, token, và tỷ lệ Chủ tọa trích sai `id` khi chạy thật. Lệch nhỏ so với dự kiến: biên bản có thể lưu ra Word nhưng chỉ khi người dùng bấm "Xuất biên bản".

## 4. Quyết định 3: `define_subagent` của agy hay điều phối bằng mã

`agy` có sẵn `define_subagent` và `invoke_subagent`. Phương án đó là giao cho **một lượt chat** tự chia vai.

| Tiêu chí | A. `define_subagent` / `invoke_subagent` | B. **Điều phối bằng mã** (đã chọn) |
|---|---|---|
| Lượng mã | Ít hơn (thiết kế gốc) | Nhiều hơn: bộ điều phối, hàng đợi, runner |
| Chi phí | Chưa đo. Có thêm chi phí của tác nhân cha điều phối | 4 tiến trình độc lập, mỗi tiến trình nhận toàn văn |
| Độ tin cậy | Phụ thuộc mô hình cha có gọi đủ vai không và truyền đúng không | Mã quyết định gọi vai nào; một vai lỗi được biết và báo rõ (`failed`) |
| Kiểm thử được | Khó: hành vi nằm trong mô hình | Có test với `spawn` giả: quá giờ, huỷ, giới hạn song song, tệp kèm, quá tải |
| Bảo mật | Tác nhân phụ **có kế thừa** danh sách cấm (thử 15/12/2026, một lần, `agy 1.5.30`; xem [Thiết kế hệ thống, mục 9](thiet-ke-he-thong.md)), nhưng khi không có danh sách cấm thì tác nhân phụ ghi được tệp và chạy được lệnh, nên A vẫn cần danh sách cấm riêng; không có cách ép khuôn và quyền riêng từng vai | Danh sách cấm áp riêng cho từng tiến trình; đã kiểm chứng bằng phép thử |
| Độ trễ | Chưa đo | 122 giây (4 vai, một lần đo) |
| Ép giới hạn song song, khuôn kết quả, quyền riêng từng vai | Khó (thiết kế gốc) | Làm được: `--json-schema`, `--settings` theo từng lượt |
| Hiện tiến độ chính xác | Khó | Có: sự kiện theo từng vai |

**Đo được:** phương án A **chưa được thử như một phương án hoàn chỉnh** (ghi rõ ở thiết kế gốc mục 11), nên không có số liệu so sánh trực tiếp về chi phí, độ trễ, chất lượng. Phần kết luận dựa vào hai điều đã kiểm chứng ở B (rào quyền; test điều phối) và một điều mới kiểm chứng ở A: **tác nhân phụ có kế thừa danh sách cấm** (mục 9 của Thiết kế hệ thống). Tức là mối lo bảo mật đã nêu ở A được giải; lý do chọn B còn lại là ép khuôn, hạn mức song song, tiến độ và kiểm thử.

**Đánh đổi:** B tốn công viết mã và phải tự bảo trì; đổi lại, mọi bảo đảm (quyền, khuôn, giới hạn, tiến độ, huỷ) nằm trong mã kiểm thử được. Với phần mềm xử lý văn bản hành chính, ưu tiên là kiểm soát được hơn là ít mã.

**Lý do chọn B.** Rào quyền là điều kiện bắt buộc: ở chế độ mặc định không người duyệt, tác nhân đã được thấy là ghi được tệp và chạy được lệnh nếu không có danh sách cấm. Với A, cần phép thử kế thừa trước mới dám dùng, và vẫn khó ép khuôn và tiến độ.

## 5. Quyết định 4: gộp bằng mã hay bằng LLM

| Tiêu chí | A. **Bằng mã** (đã chọn) | B. Bằng LLM |
|---|---|---|
| Phát hiện đoạn trích bịa | Chắc chắn: `findEditRanges` không thấy thì bỏ và đếm | Phải nhờ mô hình tự kiểm; không bảo đảm |
| Gộp trùng | Chỉ cùng vị trí và cùng đề xuất | Hiểu được trùng ý khác đoạn |
| Xung đột | Phát hiện bằng chồng lấn khoảng; chỉ cho chọn một | Có thể diễn giải nhưng không ép được việc chỉ chọn một |
| Áp tự động an toàn | `applicable` chỉ khi có đề xuất, đoạn xuất hiện đúng một lần, đã kiểm chứng | Không có bảo đảm cơ học |
| Chi phí, độ trễ | Gần như bằng 0 | Thêm một lượt gọi |
| Ổn định, kiểm thử | Xác định; có test | Không xác định |

**Đo được:** sau chỉnh lời nhắc và tách tiêu đề khỏi khối dự thảo, một lần đo lại cho 0 góp ý không khớp; trên bộ mẫu 10 dự thảo đoạn trích sai bằng 0. Trong lần chạy thật đầu, 2 góp ý đã bị bỏ vì đoạn trích không khớp, tức cơ chế lọc **đã có tác dụng thật**. Số này nhỏ (một lần đo), nên không đủ nói về tần suất chung.

**Đánh đổi:** gộp bằng mã thô hơn: không nhận ra hai góp ý cùng ý nhưng khác đoạn, và `unverified` hiện chỉ áp cho vai pháp lý. Chấp nhận, vì lỗi của hướng này là "dư một góp ý" (người duyệt tự bỏ qua), còn lỗi của hướng B có thể là "thêm một sửa đổi sai mà trông hợp lý".

## 6. Các quyết định nhỏ hơn đã đo

| Quyết định | Lựa chọn | Căn cứ đo |
|---|---|---|
| Chế độ gọi `agy` | Chế độ mặc định + danh sách cấm, **không** `--mode plan` | `--mode plan` làm tác nhân tự lập kế hoạch và xin xác nhận, hoặc `response` rỗng dù `SUCCESS`; chế độ mặc định trả `structured_output` đúng khuôn và URL trang gốc |
| Điều kiện thành công | `structured_output` đúng khuôn, không dựa `status` hay `response` | Có lần `SUCCESS` mà `response` rỗng hoặc là văn xuôi |
| Chứng cứ pháp lý | Hạ góp ý thiếu nguồn xuống "chưa kiểm chứng" | 3/3 lỗi viện dẫn được phát hiện nhưng 0/3 kèm nguồn dùng được; link nhận được là chuyển hướng |
| Lời nhắc thể thức | Cấm nhận xét đậm, nghiêng, căn lề | Đo nền cho 14 góp ý ngoài lỗi cài sẵn, sau chỉnh 5 (nhớ: bộ mẫu cũng đổi) |
| Thư mục làm việc | Thư mục tạm rỗng | Không phải hàng rào; hàng rào là danh sách cấm (thiết kế gốc mục 4.2) |

## 7. Tổng hợp

| Quyết định | Chọn | Lý do chính | Còn chưa biết |
|---|---|---|---|
| Thứ tự chạy | Song song, hàng đợi 2 | Các vai độc lập; giữ máy và máy chủ không quá tải | Hạn mức tối ưu; so với tuần tự |
| Tác nhân tổng hợp | Không gộp bằng LLM; Chủ tọa chỉ viết biên bản từ danh sách đã gộp (chế độ Sự kiện, Đầy đủ) [chưa chạy thật] | Gộp bằng mã ổn định, kiểm thử được; biên bản bị ràng buộc bằng mã | Chi phí, độ trễ và độ chính xác của Chủ tọa khi chạy thật |
| Điều phối | Bằng mã | Kiểm soát quyền, khuôn, tiến độ | So sánh chi phí, độ trễ với `invoke_subagent` (chỉ thử rào quyền: tác nhân phụ có kế thừa danh sách cấm) |
| Gộp | Bằng mã | Đoạn trích bịa bị loại cơ học | Tần suất góp ý trùng ý khác đoạn |

## 8. Ý kiến cho báo cáo

- Nên nói thẳng: các quyết định 1 và 3 dựa trên phép thử nhỏ và lập luận cấu trúc, **chưa có thí nghiệm đối chứng** cùng một bộ dữ liệu. Nếu còn thời gian, thí nghiệm đối chứng đáng làm nhất: (a) hạn mức 1, 2, 4; (b) có/không Chủ tọa; đo thời gian, token, số góp ý đúng/sai trên cùng bộ mẫu.
- Mọi mức "Thấp/Cao" trong tài liệu này là nhận định, trừ chỗ có số đo ghi rõ ở mục 1.
- Phần Chủ tọa và tác nhân mới đã đối chiếu với mã (mục 3) và có số đo một lượt ở mục 9 dưới đây. Hạn mức 2 nay phải chia cho 6 tác nhân + Chủ tọa; chưa đo hạn mức 1/2/4.

## 9. Số đo thật của phần sự kiện và điều chúng nói về các quyết định (15–16/12/2026)

Nguồn: [ket-qua-do.md](ket-qua-do.md). **Một lượt mỗi cấu hình, một người chấm, 5 dự thảo tự soạn với 30 lỗi cài sẵn.** Chênh lệch nhỏ không đủ để kết luận.

| Phát hiện | Số | Điều nó nói về thiết kế |
|---|---|---|
| `event` và `full` cùng bắt 30/30 | `full` thêm khoảng 49% token (210.002 so với 140.748 mỗi ca) và khoảng 29% thời gian (trung vị 438,2 so với 340,2 giây), 154 so với 128 góp ý | Trên dữ liệu này, hai tác nhân thêm của `full` (pháp lý, văn phong) không thêm lỗi nào bắt được; chỉ thêm góp ý. Với một lượt đo thì chưa đủ để đổi thiết kế, nhưng đủ để nêu thẳng rằng chế độ Đầy đủ đắt hơn mà chưa thấy lợi ích bắt lỗi trên bộ này |
| Tác nhân pháp lý của `full` | 0 lỗi cài sẵn trúng vai; 3 góp ý bị hạ "chưa kiểm chứng" vì thiếu nguồn https | 4 lỗi viện dẫn do tác nhân nội dung bắt (và `event` cũng bắt đủ 4 mà không có tác nhân pháp lý). Giá trị của vai pháp lý nằm ở nguồn dẫn, mà nguồn vẫn thiếu; không nên coi nó là nơi bắt lỗi viện dẫn |
| Tác nhân đơn làm cả 6 vai | 24/24 ở 4 ca xong; **hết giờ 240 giây ở kb04** (lần đầu 3/5 ca hết giờ, 12/30); 58.215 token mỗi ca | Hỗ trợ lập luận "một lỗi/hết giờ làm hỏng tất cả": ở đây hỏng cả ca, không có kết quả một phần. Nhưng **không** chứng tỏ tổ bắt tốt hơn; chênh lệch là độ tin cậy hoàn tất và chi phí |
| Bản sạch, `event` | 24 góp ý, **9 "phải sửa" đều ở kb05**; chấm tay: 2 đúng thật (thiếu "TM. ỦY BAN NHÂN DÂN"; phỏng đoán theo Nghị định 30/2020, chưa đối chiếu bản gốc), 0 sai sự thật, 21 chủ quan, 1 trùng | Gộp bằng mã loại được đoạn trích bịa (0 bị bỏ trên mọi cấu hình) nhưng **không giảm nhiễu hay mức độ thổi phồng**: đây là rủi ro báo nhầm mức nghiêm trọng, nên người duyệt vẫn là người quyết |
| Bản sạch, `full` | **Không chạy** vì chi phí (ước thêm khoảng 1,05 triệu token) | Chưa biết `full` báo nhầm hơn hay ít hơn `event` |
| Mô phỏng sự cố | 5/6 mục khớp; 28,2–86,3 giây; 16.181–24.338 token | Rẻ hơn thẩm định đầy đủ rõ rệt; sức chứa phòng (sc02) bị sót |

**Cái chưa trả lời được:** độ ổn định giữa các lần (chỉ 1 lượt); chất lượng riêng của Chủ tọa; hạn mức song song 1/2/4; so với bản 4 tác nhân cũ (không có cấu hình tương ứng); kết quả trên văn bản thật. **Hạn chế phép đo**: mục 6 của [ket-qua-do.md](ket-qua-do.md).
