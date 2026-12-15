# Kế hoạch đánh giá Tổ thẩm định

Dự án cuối khóa · Soạn ngày 15/12/2026 · Dữ liệu: [kich-ban/](kich-ban/README.md) · Xem thêm [Đánh giá thiết kế](danh-gia-thiet-ke.md), [Rủi ro và đạo đức AI](rui-ro-dao-duc-ai.md).

Nhãn: **[Đã có]** có trong mã (đã đối chiếu mã commit `c9a43e5`, nay đã gộp vào `main`); **[Chưa chạy thật]** có mã và test với `spawn` giả nhưng chưa chạy `agy` thật (nhãn này nay chỉ còn ở các chỗ chưa đo, phần còn lại đã có số đo 15–16/12/2026); **[Cần làm]** việc nhóm tự làm; **[Điền]** ô chờ số đo thật (nay đã điền từ `ket-qua-do.md`, chỗ nào chưa đo ghi "chưa đo").

**Nơi có số đo thật:** kết quả các lần chạy đo của dự án nằm ở [`ket-qua-do.md`](ket-qua-do.md) (do phiên chạy đo ghi). Mục 5 dưới đây chép số từ tệp đó.

**Đã có số đo một lượt cho phần sự kiện (mục 5); chưa có số đo lặp, chưa hai người chấm.** Số đã có từ trước (bộ mẫu 10 dự thảo, 16/16 lỗi) nằm ở [thiết kế gốc, mục 10](../thiet-ke-to-tham-dinh.md); số đó **không** thay thế các ô dưới đây vì khác bộ dữ liệu.

## 1. Câu hỏi cần trả lời

| Mã | Câu hỏi | Chỉ số chính |
|---|---|---|
| Q1 | Tổ thẩm định bắt được bao nhiêu lỗi cài sẵn, thuộc loại nào? | Tỷ lệ bắt đúng, theo loại lỗi |
| Q2 | Tổ nhiều tác nhân có hơn một tác nhân đơn làm cả việc không? | Hiệu số bắt đúng, báo nhầm, thời gian, token |
| Q3 | Báo nhầm và đoạn trích sai nhiều đến đâu, người duyệt phải đọc bao nhiêu góp ý thừa? | Báo nhầm trên mỗi dự thảo, tỷ lệ đoạn trích sai |
| Q4 | Chi phí: thời gian chờ và token của một đợt? | Giây, token |
| Q5 | Kết quả có ổn định giữa các lần chạy không? | Số lần bắt được trên số lần chạy |
| Q6 | [Đã đo một lượt] Phần sự kiện (ngân sách, rủi ro, Chủ tọa, mô phỏng sự cố) có thêm giá trị so với bản hiện có không? | So B với C; bảng sự cố |

## 2. Dữ liệu

| Bộ | Nội dung | Dùng cho |
|---|---|---|
| Kịch bản sự kiện | 5 dự thảo, 30 lỗi cài sẵn, 7 loại lỗi ([kich-ban/](kich-ban/README.md)) | Q1-Q5 |
| Bộ mẫu cũ | 10 dự thảo, 16 lỗi, gồm một dự thảo sạch `ban-sach` ([reviewEval.ts](../../packages/core/tests/fixtures/reviewEval.ts)) | Đối chiếu với số đã đo; kiểm tra báo nhầm trên văn bản sạch |
| Bản đối chứng sạch **[Cần làm]** | Mỗi kịch bản sự kiện sửa hết lỗi theo trường `correct`, giữ nguyên phần còn lại | Đo báo nhầm khi không có lỗi nào; mọi góp ý đều là báo nhầm hoặc lỗi bị bỏ sót khi soạn |
| Ba sự cố mẫu | [kich-ban/su-co-mau.json](kich-ban/su-co-mau.json) | Q6, mục 5.6 |

Hạn chế đã biết của dữ liệu: do chính nhóm soạn, lỗi rõ ràng, tiếng Việt và văn phong đồng nhất, viện dẫn pháp luật soạn từ trí nhớ (phải tra lại, xem [README mục 4](kich-ban/README.md)). **Không suy ra tỷ lệ bắt lỗi trên văn bản thật.** Khi báo cáo, ghi kèm câu này.

## 3. Các phương án so sánh

Cùng mô hình, cùng khuôn kết quả `REVIEW_SCHEMA`, cùng danh sách cấm quyền, cùng hạn 240 giây mỗi lượt, cùng "hôm nay" (14/12/2026), cùng dữ liệu.

| Ký hiệu | Phương án | Trạng thái |
|---|---|---|
| **A** | **Một tác nhân đơn**: một lượt `agy`, lời nhắc gộp nhiệm vụ của cả bốn vai (thể thức, pháp lý, nội dung, văn phong), được dùng `search_web` | **[Cần làm]** chưa có trong mã (xem mục 3.1) |
| **B** | Tổ 4 vai (`format`, `legal`, `content`, `style`), gộp bằng `mergeFindings`; đây là chế độ Đầy đủ **trước 15/12/2026** | **[Đã có]** các vai, nhưng **không còn là một chế độ của ứng dụng**: chế độ Đầy đủ nay là 6 vai + Chủ tọa. Muốn chạy B phải lọc 4 id trong bộ đo |
| **B-nhanh** | Tổ 2 vai, chế độ Nhanh (thể thức, văn phong) | **[Đã có]**, chỉ để tham khảo; không có vai pháp lý và nội dung nên thiệt thòi có chủ ý |
| **C** | B cộng tác nhân Ngân sách (`budget`) và Rủi ro (`risk`): 6 vai, chưa Chủ tọa | **[Đã có, chưa chạy thật]**; cũng là danh sách vai của chế độ Đầy đủ trừ Chủ tọa |
| **D** | C cộng Chủ tọa viết biên bản = **chế độ Đầy đủ hiện nay** (`full`) | **[Đã có, chưa chạy thật]**; Chủ tọa không tìm lỗi mới nên đo riêng ở 3.2 |
| **E** | Chế độ Sự kiện (`event`): `format`, `budget`, `risk`, `content` + Chủ tọa | **[Đã có, chưa chạy thật]**; không có `legal` và `style` nên chỉ so sánh trên loại lỗi tương ứng |

### 3.1. Dựng tác nhân đơn (phương án A)

Không sửa `reviewerPrompts.ts`. Viết một hàm trong tệp kiểm thử riêng, gọi `runReviewer` với một lời nhắc tự soạn. Lời nhắc nên giống `buildReviewerPrompt` (cùng khối `<<<...>>>`, cùng quy tắc `quote`), khác ở chỗ phần nhiệm vụ là phần nối bốn nhiệm vụ trong `ROLES`:

```ts
// Ý tưởng, chưa chạy. Đặt trong tệp kiểm thử của nhóm, không trong mã sản phẩm.
const SINGLE_TASK =
  'Rà TẤT CẢ: (1) THỂ THỨC theo Nghị định 30/2020/NĐ-CP, (2) CĂN CỨ PHÁP LÝ, kèm sourceUrl https nếu có, ' +
  '(3) NỘI DUNG và SỐ LIỆU, (4) CHÍNH TẢ và VĂN PHONG. ' +
  'Công cụ: chỉ dùng search_web, chỉ tìm theo số hiệu và tên văn bản pháp luật.'
// prompt = buildReviewerPrompt('content', material) với phần "Nhiệm vụ:" thay bằng SINGLE_TASK.
```

Hai điều phải quyết định và ghi vào báo cáo:

1. **Chấm công bằng.** `mergeFindings` hạ góp ý của vai `legal` thiếu nguồn xuống `note`/`unverified`. Với A, nếu gán toàn bộ cho một vai, quy tắc đó không áp; nếu không gộp, thiếu bước lọc đoạn trích sai. Đề xuất: **cả A và B đều chấm trên góp ý thô đã lọc đoạn trích không có trong dự thảo**, rồi báo thêm riêng số góp ý pháp lý không kèm nguồn. Ghi rõ cách chọn.
2. **Số lượt.** A tốn một lượt `agy` mỗi dự thảo, B tốn bốn. So sánh phải nêu cả chi phí (mục 4.5), không chỉ độ chính xác.

### 3.2. Đo riêng Chủ tọa **[Chưa đo riêng]** (Chủ tọa đã chạy trong `event` và `full` nhưng `ket-qua-do.md` chưa tách số liệu `droppedPriorities`, `warning`, `chairError` của nó)

Chủ tọa nhận danh sách đã gộp (không nhận toàn văn) và ra biên bản (`ReviewMinutes`). Đo: (a) số mục ưu tiên bị mã bỏ vì trỏ `id` không có thật hoặc trùng (`droppedPriorities`; biên bản cuối **luôn** không còn `id` bịa vì mã lọc, nên đo số bị lọc mới có ý nghĩa, kỳ vọng 0); số lần có `warning` (kết luận Thông qua mà còn Phải sửa hoặc còn tác nhân lỗi); số lần `chairError`; (b) kết luận có mâu thuẫn danh sách không; (c) người đọc có hiểu thứ tự ưu tiên không (hỏi 3-5 người). Không tính vào tỷ lệ bắt lỗi.

## 4. Cách đo

### 4.1. Tỷ lệ bắt đúng (recall)

Hai mức:

- **Mức tự động.** Dùng đúng `hits()` trong [reviewEval.test.ts](../../packages/core/tests/reviewEval.test.ts): một lỗi coi là bắt được khi có góp ý (sau gộp) mà `problem + replacement` khớp biểu thức của lỗi, và nếu lỗi có `anchor` thì đoạn trích của góp ý chồng lên `anchor`. Tỷ lệ = số lỗi bắt được / số lỗi cài sẵn (tổng, theo kịch bản, theo loại lỗi).
- **Mức duyệt tay (bắt buộc trước khi báo cáo).** Biểu thức lỏng nên có thể tính nhầm. Hai người cùng đọc từng cặp (lỗi, góp ý khớp) và ghi: *đúng ý* / *trúng đoạn nhưng nói sai* / *khớp chữ ngẫu nhiên*. Số báo cáo chính là mức duyệt tay; mức tự động đặt cạnh để thấy chênh lệch. Với lỗi `SÓT`, cũng xem lại xem có góp ý nào đúng ý nhưng nằm ngoài biểu thức (nếu có, sửa biểu thức trong JSON và ghi lại, không sửa số liệu sau khi đã thấy kết quả mà không ghi).
- **Sửa tự động đúng.** Trong số lỗi bắt được, bao nhiêu lỗi có góp ý `applicable` và đề xuất `replacement` đúng theo trường `correct` (người chấm).

### 4.2. Báo nhầm

Mọi góp ý **không khớp** lỗi cài sẵn nào (báo cáo của bộ đo gọi là "ngoài lỗi cài sẵn") được hai người phân loại tay:

| Nhãn | Nghĩa | Tính vào báo nhầm? |
|---|---|---|
| T | Lỗi thật mà người soạn bỏ sót (ghi lại, đưa vào đáp án) | Không |
| N | Nói sai sự thật hoặc không có trong dự thảo | **Có** |
| S | Ý kiến chủ quan, nên-sửa hợp lý nhưng không phải lỗi | Tính riêng ("nhiễu") |
| Đ | Trùng ý với một góp ý đã đếm | Tính riêng |

Chỉ số: **báo nhầm trên mỗi dự thảo** = N / số dự thảo; **độ chính xác** = góp ý đúng (khớp lỗi cài sẵn hoặc nhãn T) / tổng góp ý sau gộp. Ghi độ đồng thuận giữa hai người chấm (tỷ lệ trùng nhãn; nếu đủ mẫu, Cohen's kappa). Trên bản đối chứng sạch (mục 2), mọi góp ý N hoặc S là báo nhầm hoặc nhiễu thuần.

### 4.3. Đoạn trích sai

Tỷ lệ = góp ý bị bỏ vì `quote` không có trong dự thảo / tổng góp ý thô. Bộ đo đã tính `dropped` sau `mergeFindings` **[Đã có]**; số tổng góp ý thô cộng thêm lấy từ `saved[...].findings.length`. Với phương án A không qua `mergeFindings`, đếm bằng `findEditRanges` từng `quote`. Đoạn trích sai cũng là chỉ báo chất lượng của lời nhắc, không chỉ của mô hình.

### 4.4. Thời gian

- **Theo tác nhân**: `seconds` trong tệp kết quả của bộ đo **[Đã có]**, ghi cả khi lỗi.
- **Theo đợt (thời gian chờ thật của người dùng)**: bộ đo chạy 2 luồng cho cả bộ mẫu nên **không cho sẵn thời gian đợt cho từng dự thảo**. Hai cách: đo tổng thời gian chạy cả bộ (`Measure-Command`) và chia ước lượng; hoặc chạy từng dự thảo riêng với hạn mức 2 giống ứng dụng và ghi giờ bắt đầu, kết thúc từ tệp kết quả (cần thêm dấu thời gian: **[Cần làm]**, bộ đo hiện chỉ ghi số giây từng tác nhân).
- Báo cáo trung vị và khoảng nhỏ nhất-lớn nhất; không chỉ trung bình. Ghi số tác nhân hết giờ (240 giây).

Mốc đã đo trước để so: 122 giây cho 4 tác nhân trên dự thảo 3 dòng; 80 giây cho một tác nhân có tra cứu một câu hỏi.

### 4.5. Token

**Bộ đo hiện không ghi token.** `runReviewer` chỉ giữ `structured_output`, bỏ phần còn lại của dòng `result`; `saved` chỉ có `findings`, `error`, `seconds`. **Đã kiểm 15/12/2026 (`agy 1.5.30`):** dòng `result` của `agy` (cả `--output-format json` lẫn dòng `event: result` ở `stream-json`) **có** trường `usage` gồm `input_tokens`, `output_tokens`, `thinking_tokens`, `cache_read_tokens`, `total_tokens` (ví dụ một lượt trả lời một chữ: `total_tokens` 10850), nên cách 1 dưới đây khả thi: chỉ cần giữ `usage` trong bộ đo thay vì bỏ đi. Ba cách, theo thứ tự nên thử:

1. Nếu dòng `result` có số liệu sử dụng: ghi nó vào tệp kết quả (cần sửa mã đo; việc của nhóm, ngoài phạm vi tài liệu này).
2. Đọc thống kê sử dụng của tài khoản/dịch vụ **trước và sau** một lần chạy riêng không chạy việc khác; trừ nhau. Ghi rõ cách lấy.
3. Ước lượng theo độ dài chữ vào và ra (số ký tự lời nhắc, số ký tự `structured_output`), **ghi là ước lượng**, không ghi như số đo. Không cộng suy 29 nghìn token/tác nhân đã đo ở một câu hỏi tra cứu cho văn bản dài (đã nêu ở [RR 3.4](rui-ro-dao-duc-ai.md)).

Nếu không đo được cách nào, ghi "không đo được" trong bảng; không điền số ước đoán.

### 4.6. Tác nhân lỗi và ổn định

- **Tác nhân lỗi** = số lượt có `error` / tổng lượt (hết giờ, sai khuôn, quá tải). Ghi nguyên nhân.
- **Ổn định**: chạy mỗi cấu hình **tối thiểu 3 lần** trên cùng dữ liệu (mô hình không tất định). Báo cáo từng lỗi cài sẵn: bắt 3/3, 2/3, 1/3 hay 0/3. Lỗi bắt 1/3 hoặc 2/3 là chỗ kết quả không đáng tin dù trung bình đẹp.

### 4.7. Phần mô phỏng sự cố **[Đã đo một lượt, mục 5.6]**

Với mỗi sự cố mẫu, người chấm (hai người) tích từng mục `expect` trong [su-co-mau.json](kich-ban/su-co-mau.json) là *có / một phần / không*, và kiểm số tiền tham chiếu (`reference`) với đầu ra. Ghi thêm: có nêu ai quyết định không; có tự bịa số liệu ngoài dự thảo không; thời gian. Đây là **đánh giá định tính theo danh mục kiểm**, không phải đo xác suất; không so sánh bằng phần trăm khi chỉ có 3 sự cố.

## 5. Bảng kết quả (số đo thật 15–16/12/2026, chép từ [`ket-qua-do.md`](ket-qua-do.md))

**Đọc trước:** mỗi cấu hình chỉ **1 lượt**; một người chấm; dữ liệu tự soạn. Chưa có số đo độ ổn định (mục 5.5), chưa có người chấm thứ hai, chưa kiểm nguồn pháp lý bằng người (5.4). Các ô chưa đo ghi "chưa đo".

**Cấu hình đã đo khác bảng mẫu A/B/C của kế hoạch.** Phép đo thật dùng ba cấu hình: **single** (một tác nhân làm cả 6 vai của chế độ Đầy đủ, tương ứng A nhưng phạm vi 6 vai), **event** (format, budget, risk, content + Chủ tọa, tương ứng chế độ Sự kiện), **full** (6 vai + Chủ tọa, chế độ Đầy đủ). Không có cấu hình B 4 vai cũ (format, legal, content, style) nên không so được với bản 4 tác nhân. Các cột dưới đây dùng tên đã đo.

| Mục | Giá trị |
|---|---|
| Ngày chạy | 15–16/12/2026 (event 28 phút, full 36 phút) |
| Mô hình | Mặc định của `agy` 1.5.30, không ghim phiên bản |
| Mã | Commit `c9a43e5` (nay trong `main`), bộ đo `capstoneRun`/`capstoneReport`; ngày đối chiếu cố định 14/12/2026 |
| Cấu hình đo | single, event, full (bản có lỗi); single, event (bản sạch); incident |
| Số lần lặp mỗi cấu hình | 1 (riêng single có chạy lại các ca hết giờ, không phải lần lặp độc lập) |
| Người chạy, chấm | Một người chấm; không có người chấm thứ hai |
| Tệp kết quả thô | [`ket-qua-tho/`](ket-qua-tho/) |

### 5.1. Tổng quan

| Chỉ số | single | event | full | Ghi chú |
|---|---|---|---|---|
| Ca hoàn tất / 5 | 4 | 5 | 5 | single: kb04 hết giờ 240 giây 2 lần |
| Lỗi bắt được, mức tự động / 30 | 24/24 lỗi của 4 ca xong (24/30 tính cả kb04) | 30/30 | 30/30 | Khớp cơ học theo biểu thức và đoạn neo; lần đầu của single: 12/30, 3 ca hết giờ |
| Lỗi bắt được, mức duyệt tay / 30 | chưa đo | chưa đo | chưa đo | Chưa có người đọc xác nhận từng lỗi |
| Sửa tự động được | 15 | 13 | 16 | |
| Tổng góp ý sau gộp | 67 | 128 | 154 | |
| Góp ý ngoài lỗi cài sẵn | 39 | 73 | 96 | Chưa chấm tay |
| Báo nhầm (N), nhiễu (S, Đ) | chưa chấm trên bản có lỗi | chưa chấm | chưa chấm | Bản sạch: xem 5.7 |
| Tỷ lệ đoạn trích sai (bị bỏ vì trích sai) | 0 | 0 | 0 | |
| Tác nhân lỗi / tổng lượt | 1/5 | 0/20 | 0/30 | |
| Thời gian một ca, trung vị (giây) | 220,8 (cận dưới, bị chặn bởi giới hạn) | 340,2 | 438,2 | |
| Thời gian một ca, nhỏ nhất–lớn nhất (giây) | 189,1–240,1 | 251,2–396,1 | 353,9–540,2 | |
| Token cả đợt (vào + ra, không gồm đọc bộ nhớ đệm) | 232.858 (4 ca) | 703.742 (5 ca) | 1.050.008 (5 ca) | Lấy từ `usage` trong dòng `result` của `agy` |
| Token trung bình mỗi ca | 58.215 | 140.748 | 210.002 | |
| Số lượt `agy` mỗi dự thảo | 1 | 5 | 7 | theo `REVIEWERS_BY_DEPTH`, `CHAIR_DEPTHS` |

Đọc: `full` không bắt thêm lỗi nào so với `event` nhưng tốn thêm khoảng 49% token và khoảng 29% thời gian một ca. `single` rẻ nhất nhưng không bảo đảm xong trong 240 giây.

### 5.2. Theo loại lỗi (bắt được / số lỗi, mức tự động)

| Loại lỗi | Số lỗi | single (kb04 tính sót vì hết giờ) | event | full |
|---|---|---|---|---|
| Sai số học dự toán | 5 | 4/5 | 5/5 | 5/5 |
| Vượt định mức | 5 | 4/5 | 5/5 | 5/5 |
| Lịch trùng | 5 | 4/5 | 5/5 | 5/5 |
| Thiếu nhân sự, địa điểm | 4 | 3/4 | 4/4 | 4/4 |
| Viện dẫn pháp luật sai | 4 | 3/4 | 4/4 | 4/4 |
| Lỗi thể thức | 4 | 4/4 | 4/4 | 4/4 |
| Thiếu phương án dự phòng | 3 | 2/3 | 3/3 | 3/3 |

Mọi chỗ `single` thiếu đều thuộc kb04 (hết giờ), không phải bỏ sót của mô hình; ở 4 ca xong `single` bắt đủ 24/24. Dự đoán cũ "vượt định mức và thiếu phương án dự phòng thiệt cho tổ không có vai ngân sách, rủi ro" **không đúng** trên dữ liệu này: `event` có hai vai đó và bắt đủ, nhưng chưa có cấu hình 4 vai cũ để so.

### 5.3. Theo kịch bản và theo tác nhân

Số lỗi bắt theo từng kịch bản: **chưa dựng bảng** (bộ đo có số theo từng ca trong [`ket-qua-tho/tong-hop.md`](ket-qua-tho/tong-hop.md)); tổng `event` và `full` đều 30/30.

| Cấu hình | Tác nhân | Lỗi trúng vai dự kiến | Ngoài vai dự kiến | Góp ý ngoài lỗi cài sẵn | Giây (trung vị) | Token TB/lượt |
|---|---|---|---|---|---|---|
| event | format | 4 | 0 | 10 | 117,2 | 32.867 |
| event | budget | 10 | 0 | 22 | 73,4 | 24.124 |
| event | risk | 12 | 0 | 19 | 96,5 | 25.918 |
| event | content | 14 | 6 | 22 | 120,9 | 29.614 |
| full | format | 4 | 0 | 11 | 128,1 | 37.414 |
| full | legal | **0** | 0 | 3 | 91,4 | 35.873 |
| full | content | 19 | 6 | 23 | 107,2 | 28.849 |
| full | style | 0 | 3 | 20 | 102,3 | 27.349 |
| full | budget | 6 | 0 | 22 | 77,6 | 24.511 |
| full | risk | 12 | 0 | 17 | 75,5 | 24.760 |

Tác nhân pháp lý của `full` **không bắt lỗi cài sẵn nào**; các lỗi viện dẫn do tác nhân nội dung bắt.

### 5.4. Pháp lý và nguồn

| | event | full |
|---|---|---|
| Lỗi viện dẫn bắt được / 4 | 4/4 (do content/risk, không có tác nhân pháp lý) | 4/4 (do content, không do legal) |
| Trong đó có `sourceUrl` dùng được | chưa đo | chưa đo |
| Góp ý pháp lý bị hạ "chưa kiểm chứng" | không áp dụng (không có tác nhân pháp lý) | 3 |
| Người chấm kiểm nguồn có nói đúng điều góp ý | chưa đo | chưa đo |

### 5.5. Ổn định qua các lần chạy

**Chưa đo.** Mỗi cấu hình chỉ chạy 1 lượt (quy tắc chi phí: một vòng event hoặc full đã khoảng 0,7–1,05 triệu token). Bộ đo đã sẵn bảng ổn định khi có từ 2 lượt; cách chạy lượt 2, 3 ở [ket-qua-do.md mục 5](ket-qua-do.md).

### 5.6. Mô phỏng sự cố

| Sự cố | Mục `expect` đạt / tổng | Số tiền tham chiếu đúng? | Có bịa số liệu? | Có nêu người quyết định? | Giây | Token |
|---|---|---|---|---|---|---|
| sc01 mưa lớn (kb05) | 2/2 | Không đưa ra tổng 18.200.000 | không thấy | chưa chấm riêng | 86,3 | 24.338 |
| sc02 giảng viên ốm (kb04) | 1/2 (sức chứa phòng 50 so với 92 học viên) | Không nêu thù lao 8.000.000 | không thấy | nhắc Đặng Quốc Huy | 28,2 | 16.181 |
| sc03 cắt kinh phí, thêm đoàn (kb01) | 2/2 | Tính theo dự thảo gốc (ghi 16.750.000, thực 17.050.000), khác số tham chiếu | không thấy | chưa chấm riêng | 66,3 | 21.892 |

Tổng 5/6 mục khớp cơ học. Một người đọc nội dung; 3 sự cố nên chỉ đọc là "chạy được và nói đúng hướng", không phải độ chính xác.

### 5.7. Bản đối chứng sạch

| Cấu hình | Ca hoàn tất | Góp ý | must_fix | Token |
|---|---|---|---|---|
| single | 4/5 (kb05 hết giờ) | 0 | 0 | 155.067 (4 ca) |
| event | 5/5 | 24 (kb01 0, kb02 4, kb03 0, kb04 2, kb05 18) | 9 (cả 9 ở kb05) | 566.766 |
| full | **không chạy** (ước thêm khoảng 1,05 triệu token, vượt quy tắc chi phí) | — | — | — |

Chấm tay 24 góp ý của `event` (một người chấm): T 2, N 0, S 21, Đ 1.

| Nhãn | Số | Ghi chú |
|---|---|---|
| T (lỗi thật người soạn bỏ sót) | 2 | Thiếu "TM. ỦY BAN NHÂN DÂN" ở kb02 và kb04; **mới là phỏng đoán theo Nghị định 30/2020, chưa đối chiếu bản gốc** |
| N (nói sai sự thật) | 0 | |
| S (chủ quan, nên sửa) | 21 | |
| Đ (trùng ý) | 1 | kb05, lặp giữa budget và risk |

Nhận xét: không có báo nhầm sai sự thật, nhưng **nhiễu cao** và có **9 góp ý "phải sửa" ở kb05 dù văn bản đã sạch** (rủi ro báo nhầm mức nghiêm trọng).

## 6. Cách chạy lại

Điều kiện: Windows, đã có `agy` tại `%LOCALAPPDATA%\agy\bin\agy.exe` (đường dẫn bộ đo dùng), đã đăng nhập eHub ID để `agy` có phiên, đã `pnpm install`. Không chạy trên máy dùng chung quá tải: hạn mức 2 tiến trình, mỗi lượt tối đa 4 phút, cả bộ tối đa 1 giờ (`3_600_000` ms trong bài test).

**Lệnh có sẵn [Đã có]** (chạy ở thư mục gốc kho mã, nơi có `vitest.config.ts`):

```powershell
$env:REVIEW_EVAL = "C:\ketqua\to-tham-dinh\B-lan1.json"; npx vitest run reviewEval
```

Quy tắc của bộ đo: tệp `.json` lưu kết quả từng tác nhân; **chạy lại chỉ gọi những phần còn thiếu** (tác nhân đã có `findings` thì bỏ qua), và ghi báo cáo vào `<tệp>.json.txt` (số bắt được, số góp ý ngoài đáp án, số bị bỏ, tác nhân lỗi, các lỗi `SÓT`). Hệ quả cho nhóm:

- **Mỗi lần lặp phải dùng một tệp kết quả khác** (`B-lan1.json`, `B-lan2.json`, `B-lan3.json`), nếu không lần sau chỉ đọc lại kết quả cũ.
- Muốn chạy lại riêng tác nhân bị lỗi: dùng lại đúng tệp cũ; chỉ các mục có `error` được gọi lại.
- Đổi mô hình, đổi lời nhắc, đổi dữ liệu: **dùng tệp mới**, đặt tên có ngày và mô hình.
- **Cập nhật 16/12/2026:** phần sự kiện nay đã đo bằng bộ đo mới `capstoneRun`/`capstoneReport` (xem [ket-qua-do.md mục 5](ket-qua-do.md)), không còn cần sửa `reviewEval`. Đoạn sau chỉ còn đúng cho bộ `reviewEval` cũ. Bộ đo cũ chạy `EVAL_CASES` của bộ mẫu cũ. **Lưu ý đã đối chiếu mã:** bộ đo `reviewEval.test.ts` ở nhánh **chưa được cập nhật** cho các tác nhân mới: nó chạy mọi id trong `REVIEWER_IDS`, nay gồm **7 vai kể cả `incident`** (mà bộ đo không truyền sự cố nên lời nhắc `incident` có khối sự cố rỗng), gộp tất cả bằng `mergeFindings`, và kiểm số kết quả bằng `EVAL_CASES.length * REVIEWER_IDS.length`. Nên chạy nguyên bộ đo hiện có sẽ không còn tương đương "B" cũ (4 vai): kết quả lẫn góp ý của `budget`, `risk`, `incident`, và chưa có Chủ tọa. Muốn so sánh công bằng, lọc danh sách vai (4 vai cho B, 6 cho C) trong tệp kiểm thử của nhóm, không sửa mã sản phẩm.
- Ước lượng thời gian thô (chưa đo, nhóm xác nhận): 5 dự thảo x 4 tác nhân = 20 lượt mỗi lần lặp (với 6 vai: 30 lượt; thêm Chủ tọa: 35); với hạn mức 2 và mỗi lượt khoảng 1-2 phút thì mỗi lần lặp cỡ 10-20 phút; 3 lần lặp và hai phương án thì cỡ một đến hai giờ chạy máy.

**Quy trình đề xuất:**

1. Tra lại các viện dẫn pháp luật trong 5 dự thảo (README mục 4); chốt đáp án; **đóng băng** dự thảo và JSON (ghi mã commit).
2. Dựng bản đối chứng sạch và hàm tác nhân đơn.
3. Chạy B ba lần, A ba lần (và C khi đã gộp mã), mỗi lần một tệp kết quả.
4. Chấm tay theo mục 4.1-4.2, hai người độc lập, rồi thống nhất.
5. Điền mục 5; báo cáo cả số tự động lẫn duyệt tay.
6. Chạy mô phỏng sự cố sau cùng, chấm theo 4.7.
7. Lưu tệp kết quả thô và bảng chấm vào thư mục nộp kèm.

## 7. Mối đe dọa đối với tính đúng của kết quả

- **Người soạn lỗi cũng là người chỉnh lời nhắc** (như bộ mẫu cũ): dễ khớp lời nhắc với lỗi. Giảm thiểu: **đóng băng lời nhắc trước khi chạy kịch bản này**, không chỉnh lời nhắc theo kết quả rồi báo như kết quả cuối; nếu chỉnh, tách thành "trước" và "sau" như đã làm với bộ mẫu cũ và nói rõ.
- **Biểu thức khớp lỏng** tính nhầm hoặc bỏ sót: bù bằng chấm tay.
- **Mô hình không tất định và đổi theo thời gian**: lặp 3 lần, ghi mô hình và ngày.
- **n nhỏ** (30 lỗi, 5 dự thảo, 3 lần): chỉ báo cáo số đếm và khoảng nhỏ nhất-lớn nhất; không kết luận "tốt hơn" nếu chênh lệch nằm trong biến thiên giữa các lần lặp.
- **Tác nhân pháp lý phụ thuộc mạng và kết quả tìm kiếm**; kết quả có thể đổi theo ngày. Ghi giờ chạy.
- **A và B khác số lượt gọi**: so sánh theo chi phí trên mỗi lỗi bắt đúng, không chỉ theo số lỗi.
- **Dữ liệu mô phỏng**: không đại diện văn bản thật của cơ quan; nói rõ trong báo cáo.
