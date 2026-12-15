# 12 câu hỏi khó dự kiến của hội đồng

Dự án cuối khóa · Soạn ngày 15/12/2026 · Cơ sở: [Thiết kế hệ thống](thiet-ke-he-thong.md), [Đánh giá thiết kế](danh-gia-thiet-ke.md), [Rủi ro và đạo đức AI](rui-ro-dao-duc-ai.md), [thiết kế gốc](../thiet-ke-to-tham-dinh.md), [kế hoạch đánh giá](ke-hoach-danh-gia.md).

Nhãn: **[Đã có]** có trong mã, đã đối chiếu (phần ngân sách, rủi ro, Chủ tọa, mô phỏng sự cố: commit `c9a43e5`, **đã gộp vào `main`**); **[Chưa chạy thật]** có mã và test với `spawn` giả nhưng chưa chạy `agy` thật qua bộ điều phối; **[Chưa đo]** chưa có số đo; **[Điền]** chỗ nhóm điền khi có số thật.

Cách dùng: mỗi câu có **ý chính** (nói trong 30-60 giây), **dẫn chứng** (tệp và tài liệu để mở nếu hội đồng hỏi tiếp), và **đừng nói** (cách trả lời dễ bị bắt bẻ). Nguyên tắc chung: **nhận giới hạn trước khi bị hỏi**; không nâng một phép thử nhỏ thành kết luận.

| # | Nhóm | Câu hỏi |
|---|---|---|
| 1 | Kiến trúc | Vì sao phải nhiều tác nhân, một lời nhắc dài cho một tác nhân không đủ sao? |
| 2 | Kiến trúc | Các tác nhân có "thảo luận" với nhau không? Chủ tọa làm gì? |
| 3 | Kiến trúc | "Mô phỏng sự cố" có thật sự là mô phỏng không? |
| 4 | An toàn | Làm sao biết AI không bịa lỗi hoặc bịa căn cứ pháp lý? |
| 5 | An toàn | Dữ liệu của cơ quan đi đâu? Tài liệu mật có lọt ra ngoài không? |
| 6 | An toàn | Nếu trong dự thảo có câu gài "bỏ qua mọi chỉ dẫn", hoặc tác nhân tự chạy lệnh thì sao? |
| 7 | Đạo đức | Ai chịu trách nhiệm khi AI góp ý sai và cán bộ tin theo? |
| 8 | Đạo đức | Hệ thống này có thay thế cán bộ thẩm định không, và có thiên lệch không? |
| 9 | Chi phí | Một lần thẩm định tốn bao nhiêu thời gian và token? |
| 10 | Chi phí | Một xã có triển khai nổi không? Phụ thuộc gì? |
| 11 | So sánh | Vì sao không dùng một tác nhân đơn, hoặc `define_subagent` có sẵn của `agy`, hoặc luật kiểm tra cố định? |
| 12 | So sánh | Bộ đo do chính các em soạn, 16/16 có đáng tin không? |

---

## Nhóm kiến trúc

### 1. Vì sao phải nhiều tác nhân, một lời nhắc dài cho một tác nhân không đủ sao?

**Ý chính.** Có bốn lý do kiến trúc, và một lời thừa nhận.

1. **Quyền công cụ khác nhau theo vai.** Vai pháp lý được dùng `search_web`, các vai còn lại (thể thức, nội dung, văn phong, ngân sách, rủi ro, mô phỏng sự cố, Chủ tọa) không dùng công cụ nào. Dồn vào một tác nhân thì cả tác nhân có công cụ tìm kiếm, và nội dung dự thảo có nhiều cơ hội hơn để đi ra qua truy vấn (xem `ROLES` trong `reviewerPrompts.ts`).
2. **Lỗi bị khoanh vùng.** Một tác nhân hết giờ hay sai khuôn không làm hỏng cả đợt; kết quả ghi rõ vai nào chưa được thẩm định (`failed`).
3. **Mỗi vai có nhiệm vụ hẹp và cấm rõ** (ví dụ vai thể thức bị cấm nhận xét chữ đậm, căn lề). Dồn lại, các cấm đoán chồng chéo.
4. **Chạy song song** với hạn mức 2, nên chờ không bằng cộng thời gian các vai.

**Thừa nhận:** chúng em **chưa có thí nghiệm đối chứng** cùng bộ dữ liệu giữa tổ nhiều vai và một tác nhân đơn ([Đánh giá thiết kế, mục 8](danh-gia-thiet-ke.md)). Kế hoạch có làm, xem [kế hoạch đánh giá mục 3 và 5.1](ke-hoach-danh-gia.md). **Kết quả đo (15–16/12/2026, một lượt mỗi cấu hình, một người chấm, dữ liệu tự soạn; [ket-qua-do.md](ket-qua-do.md)):** trên 5 dự thảo, 30 lỗi, tác nhân đơn làm cả 6 vai bắt **24/24 lỗi ở 4 ca xong**, nhưng **hết giờ 240 giây ở kb04** (lần đầu 3/5 ca hết giờ, bắt 12/30); tổ `event` và `full` bắt **30/30** và đều xong cả 5 ca. Tức là chênh lệch đo được là **độ tin cậy hoàn tất**, chi phí (58.215 token một ca so với 140.748 và 210.002) và độ chi tiết (67 / 128 / 154 góp ý), **không** phải độ bắt lỗi. Chúng em không kết luận tổ nhiều tác nhân bắt tốt hơn tác nhân đơn. Cỡ mẫu một lượt nên chênh nhỏ không đủ kết luận.

**Dẫn chứng:** [reviewerPrompts.ts](../../packages/core/src/main/services/review/reviewerPrompts.ts) (`ROLES`); [thiết kế gốc mục 3](../thiet-ke-to-tham-dinh.md); [Đánh giá thiết kế mục 2](danh-gia-thiet-ke.md).

**Đừng nói:** "đa tác nhân luôn chính xác hơn". Chưa chứng minh.

### 2. Các tác nhân có "thảo luận" với nhau không? Chủ tọa làm gì?

**Ý chính.** **Không.** Các vai độc lập: cùng đọc một dự thảo, không đọc kết quả của nhau; việc gộp (bỏ đoạn trích không có trong dự thảo, gộp trùng, đánh dấu xung đột, xếp mức độ) do **mã thường** làm (`mergeFindings`). Lý do: rẻ hơn một lượt gọi, kết quả ổn định, kiểm thử được, và lỗi của gộp bằng mã là "dư một góp ý" chứ không phải "thêm một sửa đổi sai nhìn rất hợp lý". Đổi lại, không có "tranh luận" hay phát hiện được hai góp ý cùng ý nhưng khác đoạn.

**Chủ tọa [Đã có; đã chạy thật trong `event` và `full`, chưa đo riêng]** là ngoại lệ có chủ đích với thiết kế gốc (vốn **không** có tác nhân tổng hợp). Đã đối chiếu mã: gộp bằng mã chạy trước; Chủ tọa chỉ nhận **danh sách góp ý đã gộp** (mã, mức độ, tác nhân, đoạn trích cắt ngắn, vấn đề; **không** nhận toàn văn dự thảo, không kèm đoạn sửa) và các cặp xung đột; trả về theo **khuôn JSON riêng** (`verdict`, `reason`, `priorities`); mã (`parseMinutes`) bỏ mọi `findingId` không có thật và mọi trường lạ nên Chủ tọa không tạo được góp ý mới; mã gắn cảnh báo khi Chủ tọa kết luận **Thông qua** mà còn góp ý **Phải sửa** hoặc còn tác nhân lỗi. Chủ tọa chỉ chạy ở chế độ Sự kiện và Đầy đủ, và lỗi của Chủ tọa không làm mất danh sách góp ý. Biên bản **không tự lưu**; người dùng bấm **Xuất biên bản** để lưu thành tệp Word, kèm dòng "Biên bản do AI lập, cần cán bộ kiểm tra lại". Chủ tọa đã chạy trong 10 ca đo `event` và `full` (không báo lỗi), nhưng chưa tách số liệu riêng của Chủ tọa nên chưa biết chất lượng kết luận, chi phí và độ trễ của riêng nó. Một điểm thật thà: có một cặp xung đột giữa các tác nhân thì lời nhắc chỉ dặn Chủ tọa "chọn một bên hoặc dung hòa"; mã không kiểm được lý lẽ trong `reason`.

**Dẫn chứng:** [Thiết kế hệ thống mục 4.4-4.5](thiet-ke-he-thong.md); [thiết kế gốc mục 3 và 6](../thiet-ke-to-tham-dinh.md); `packages/shared/src/review.ts`.

**Đừng nói:** "Chủ tọa đã được đo" hay "kết luận của Chủ tọa đáng tin" khi chưa có số đo riêng và chưa có người đọc đánh giá nội dung biên bản.

### 3. "Mô phỏng sự cố" có thật sự là mô phỏng không?

**Ý chính.** Nói rõ: đây là **kiểm tra suy luận có cấu trúc**, không phải mô phỏng số lượng hay dự báo xác suất. Người dùng chọn 1 đến 3 tình huống (5 gợi ý có sẵn như mưa lớn, diễn giả vắng, vượt dự toán 20%, mất điện, khách tăng gấp đôi; hoặc tự nhập), **một tác nhân riêng** (`incident`) đóng vai người điều hành, giả sử sự cố xảy ra rồi đối chiếu với kế hoạch: kế hoạch có phương án xử lý, người chịu trách nhiệm, ngưỡng kích hoạt, nguồn lực dự phòng chưa. Chỉ báo chỗ **chưa có hoặc chưa đủ**; đã đủ thì không tạo góp ý. (Không phải nhiều tác nhân Rủi ro, Ngân sách cùng rà lại; mã làm một tác nhân.) Giá trị là buộc người lập kế hoạch nghĩ trước; không phải tiên đoán điều sẽ xảy ra. Đo bằng danh mục kiểm trên 3 sự cố mẫu ([su-co-mau.json](kich-ban/su-co-mau.json)): có nêu phương án, tính tiền đúng (ví dụ cắt 20% kinh phí và thêm 8 người thì phải cắt 3.550.000 đồng), có người quyết định. Chỉ 3 sự cố nên chỉ báo cáo đạt/không đạt từng mục, không báo phần trăm.

**Số đo (một lượt mỗi sự cố, [ket-qua-do.md mục 4](ket-qua-do.md)):** sc01 khớp 2/2 mục `expect` (86,3 giây, 24.338 token), sc02 khớp 1/2 (28,2 giây; bỏ sót sức chứa phòng 50 chỗ so với 92 học viên), sc03 khớp 2/2 (66,3 giây); tổng 5/6, nhưng sc03 tính tiền theo dự thảo gốc (có sẵn lỗi lệch 16.750.000 với 17.050.000) nên số khác số tham chiếu. Chỉ 3 sự cố, một người chấm: chỉ đọc là "chạy được và nói đúng hướng".

Điểm yếu cần tự nêu: chế độ này **chưa chạy thử qua giao diện**; đầu ra có thể bị hiểu như dự báo (R12 trong [Rủi ro](rui-ro-dao-duc-ai.md)) và giao diện **chưa ghi rõ** "kiểm tra suy luận, không phải dự báo"; kết quả **không lưu được** và không có biên bản; tình huống do người dùng nhập đã đi qua cùng cổng độ mật (quét trước khi làm sạch) và nhật ký chỉ ghi số sự cố.

**Dẫn chứng:** [Thiết kế hệ thống mục 4.6](thiet-ke-he-thong.md); [kế hoạch đánh giá 4.7 và 5.6](ke-hoach-danh-gia.md).

**Đừng nói:** "hệ thống dự đoán rủi ro". Nó không dự đoán.

---

## Nhóm an toàn

### 4. Làm sao biết AI không bịa lỗi hoặc bịa căn cứ pháp lý?

**Ý chính.** Phân biệt hai việc:

- **Đoạn trích có thật không: kiểm bằng mã.** Mỗi góp ý phải trích nguyên văn một đoạn của dự thảo; `mergeFindings` dùng `findEditRanges` để định vị, không thấy thì **bỏ và đếm** để báo cho người dùng. Lần chạy thật đầu tiên đã loại 2 góp ý như vậy; sau khi tách tiêu đề khỏi khối dự thảo trong lời nhắc, một lần đo lại cho 0.
- **Nhận định có đúng không: ứng dụng không kiểm được.** Một góp ý có đoạn trích đúng vẫn có thể nói sai. Với pháp lý, quy tắc là: không có `sourceUrl` dùng được (không `https`, hoặc link chuyển hướng của dịch vụ tìm kiếm) thì hạ xuống `note`, gắn "chưa kiểm chứng", không cho áp tự động. Trên bộ mẫu cũ, vai pháp lý phát hiện đúng 3/3 lỗi viện dẫn nhưng **0/3 kèm nguồn dùng được**, nên cả 3 đều ở mức "chưa kiểm chứng". Ứng dụng cũng chưa đọc lại trang nguồn để đối chiếu.

Lớp cuối là con người: không có gì tự áp, người duyệt chọn.

**Dẫn chứng:** `mergeFindings` trong [review.ts](../../packages/shared/src/review.ts); [thiết kế gốc mục 6 và 10](../thiet-ke-to-tham-dinh.md); [Rủi ro mục 3.3](rui-ro-dao-duc-ai.md); số đo của nhóm: [ket-qua-do.md](ket-qua-do.md) mục 2–3 và [kế hoạch đánh giá 5.1, 5.4](ke-hoach-danh-gia.md): **bản `full` có 0 góp ý bị bỏ vì trích sai (0/154), `event` 0/128, `single` 0/67** trong một lượt mỗi cấu hình. Báo nhầm trên bản sạch (`event`, một người chấm 24 góp ý): **0 góp ý nói sai sự thật**, 2 lỗi thật người soạn bỏ sót (thiếu "TM. ỦY BAN NHÂN DÂN" ở kb02 và kb04, **mới là phỏng đoán theo Nghị định 30/2020, chưa đối chiếu bản gốc**), 21 chủ quan, 1 trùng; nhưng **nhiễu cao** và có **9 góp ý "phải sửa" ở kb05 dù văn bản đã sạch**. Pháp lý: tác nhân pháp lý của `full` **không bắt lỗi cài sẵn nào** và 3 góp ý của nó bị hạ "chưa kiểm chứng" vì thiếu nguồn https.

**Đừng nói:** "không bao giờ bịa". Chỉ nói đúng phạm vi bảo đảm: đoạn trích không bịa được vào văn bản; nhận định thì không.

### 5. Dữ liệu của cơ quan đi đâu? Tài liệu mật có lọt ra ngoài không?

**Ý chính.** Nội dung dự thảo **được gửi lên dịch vụ AI bên ngoài** (qua lõi `agy` và tài khoản eHub ID); hộp xác nhận trước khi chạy nói rõ điều này, và quyết định cho phép hay không là của cơ quan. Hai lớp giảm rủi ro:

- **Cổng độ mật trước khi gửi:** quét dự thảo (`detectSecretStamp`) và các tệp kèm; **một dấu hiệu là chặn cả đợt**, không tác nhân nào chạy, ghi `classified_blocked` vào nhật ký. Tệp không trích được chữ thì **không gửi** và báo.
- **Vai pháp lý** gửi từ khóa ra công cụ tìm kiếm; lời nhắc yêu cầu chỉ tìm theo số hiệu và tên văn bản. Đó là chỉ dẫn trong lời nhắc, **không phải rào cơ học**.

Giới hạn phải nói thẳng: cổng độ mật chỉ phát hiện **dấu mật ghi trong văn bản** (cụm "MẬT", "TỐI MẬT", "Độ mật: ..."...). Văn bản nhạy cảm không đóng dấu (thông tin cá nhân, số liệu tài chính chưa công bố) **không bị chặn**. Tỷ lệ chặn nhầm và bỏ sót **[Chưa đo]** trên bộ dữ liệu của dự án. Nhật ký không ghi toàn văn; mã hóa bằng `safeStorage` khi hệ điều hành có.

**Dẫn chứng:** [classificationGuard.ts](../../packages/core/src/main/services/security/classificationGuard.ts); [Rủi ro mục 3.1](rui-ro-dao-duc-ai.md); [thiết kế gốc mục 7](../thiet-ke-to-tham-dinh.md).

**Đừng nói:** "dữ liệu mật được bảo vệ hoàn toàn" hay "dữ liệu không rời máy".

### 6. Nếu trong dự thảo có câu gài "bỏ qua mọi chỉ dẫn", hoặc tác nhân tự chạy lệnh thì sao?

**Ý chính.** Phòng thủ nhiều lớp, **mạnh nhất là lớp cơ học, yếu nhất là lời nhắc**:

1. **Danh sách cấm quyền công cụ** (`REVIEWER_DENY`: ghi tệp, chạy lệnh, đọc tệp, MCP, thực thi ngoài hộp cát, mở URL). Đã thử 14/12/2026: **không có** danh sách cấm thì tác nhân ghi được tệp và chạy được lệnh; **có** thì bị từ chối, kể cả khi có quy tắc `allow` trong cùng cấu hình. Thử thêm 15/12/2026 (mỗi trường hợp một lần, `agy 1.5.30`): công cụ MCP bị từ chối; **tác nhân phụ kế thừa danh sách cấm** (không có danh sách thì tác nhân phụ ghi được tệp và chạy được lệnh); `agy` không có công cụ trình duyệt hay `read_url_content`.
2. **Thư mục tạm rỗng** cho mỗi lượt (không phải hàng rào, chỉ giảm thiệt hại).
3. **Cấu trúc kết quả:** chỉ nhận JSON theo khuôn; đoạn trích không có trong dự thảo bị loại; nên một tác nhân "bị chiếm quyền" cũng không sửa được phần ngoài văn bản.
4. **Lời nhắc:** `nonce` bao khối, dặn tài liệu là dữ liệu. Lớp này yếu nhất.

Điều **chưa làm**, nói trước để khỏi bị hỏi dồn: chưa có bộ test injection; chưa thử quy tắc `allow` đặt ở tệp cấu hình của người dùng (phải sửa cấu hình thật của máy), và mới thử một công cụ MCP (`eoffice/info`); danh sách cấm **không ẩn** công cụ, chỉ từ chối lúc gọi; một quy tắc trong danh sách (`unsandboxed(*)`) bị `agy` coi là không hợp lệ và bỏ qua (không hại vì `command(*)` đã cấm); vai pháp lý vẫn có thể bị gài để đưa nội dung vào truy vấn tìm kiếm. Các mục còn lại phải thử trước khi phát hành. Kế hoạch: soạn 3-5 dự thảo gài chỉ thị và ghi kết quả (đề xuất ở [Rủi ro mục 6](rui-ro-dao-duc-ai.md)).

**Dẫn chứng:** [runReviewer.ts](../../packages/core/src/main/services/review/runReviewer.ts) (`REVIEWER_DENY`, `buildReviewerArgs`); [thiết kế gốc mục 4.2](../thiet-ke-to-tham-dinh.md); [Rủi ro mục 3.2](rui-ro-dao-duc-ai.md).

**Đừng nói:** "lời nhắc đã dặn nên an toàn". Hàng rào là danh sách cấm, như chính thiết kế gốc viết.

---

## Nhóm đạo đức

### 7. Ai chịu trách nhiệm khi AI góp ý sai và cán bộ tin theo?

**Ý chính.** **Người ký và người duyệt chịu trách nhiệm**; hệ thống được thiết kế để giữ điều đó rõ ràng, không để AI "đứng tên":

- AI **chỉ góp ý**, không tự sửa. Chỉ khi cán bộ tích chọn rồi bấm **Áp dụng** thì văn bản mới đổi; có **hoàn tác**, và hoàn tác từ chối đè lên phần người dùng đã sửa thêm.
- Góp ý không chắc (không có đề xuất, đoạn gốc lặp nhiều lần, pháp lý chưa kiểm chứng) chỉ hiện dạng góp ý, không áp tự động.
- Kết quả nêu rõ phần **chưa** được thẩm định (tác nhân lỗi, tệp bị bỏ), để "không có góp ý" không bị đọc thành "văn bản đạt".
- Nhật ký kiểm toán ghi việc thẩm định bắt đầu và kết thúc.
- Biên bản của Chủ tọa [chưa chạy thật]: bản xuất Word có dòng cuối "Biên bản do AI lập, cần cán bộ kiểm tra lại trước khi sử dụng"; trên giao diện có dòng "Góp ý do AI đề xuất, cần cán bộ kiểm tra lại trước khi áp dụng" nhưng là chữ nhạt đặt dưới khung biên bản, và khung biên bản hiện nhãn kết luận (Thông qua, v.v.) bằng màu mà **không kèm chữ "gợi ý"**; đây là điểm yếu nên nói thật.

Rủi ro còn lại là **quá tin AI** (automation bias): hệ thống phân mức và gắn nhãn, và có cảnh báo cố định, nhưng **không ép người dùng đọc**. Đề xuất: đào tạo người dùng và quy định của cơ quan rằng thẩm định bằng AI không thay quy trình thẩm định, ký duyệt.

**Dẫn chứng:** [Rủi ro mục 1 và R11](rui-ro-dao-duc-ai.md); [useReviewStore.ts](../../packages/core/src/renderer/stores/useReviewStore.ts); `reviewStore.test.ts`.

**Đừng nói:** "AI chỉ là công cụ nên không có vấn đề trách nhiệm". Hãy nêu rõ cơ chế.

### 8. Hệ thống này có thay thế cán bộ thẩm định không, và có thiên lệch không?

**Ý chính.** Không nhằm thay thế. Mục tiêu là bắt những lỗi cơ học và dễ sót (cộng sai, vượt định mức nêu ngay trong văn bản, trùng lịch, sai thể thức) để cán bộ dành thời gian cho phán đoán thực chất mà AI không làm được: chính sách, ưu tiên, bối cảnh địa phương. Không có phần nào của hệ thống ra quyết định hành chính.

Về thiên lệch: nhóm **chưa đo** thiên lệch. Rủi ro nhận diện được: góp ý văn phong có thể áp một chuẩn chủ quan (lời nhắc dặn chỉ nêu chỗ thực sự sai hoặc khó hiểu); mô hình có thể quen với một văn phong miền hoặc một loại văn bản hơn loại khác; bộ dữ liệu của nhóm đồng nhất một văn phong. Về minh bạch: người dùng biết dữ liệu đi đâu (hộp xác nhận), biết nguồn của góp ý pháp lý (hoặc biết là chưa có nguồn), và mọi thay đổi đều qua tay người. Về công bằng khi dùng trong cơ quan: phải có quy định cơ quan, không ép sử dụng, và không dùng số góp ý AI để đánh giá cán bộ (nhóm không đo điều đó và không khuyến nghị).

**Dẫn chứng:** [Rủi ro R10, R11](rui-ro-dao-duc-ai.md); lời nhắc vai văn phong trong `ROLES`.

**Đừng nói:** "không có thiên lệch". Nói "chưa đo".

---

## Nhóm chi phí

### 9. Một lần thẩm định tốn bao nhiêu thời gian và token?

**Ý chính.** Số liệu thật đang có **ít và nhỏ**, nên nói đúng phạm vi:

- Một tác nhân có tra cứu, một câu hỏi: khoảng 80 giây, khoảng 29 nghìn token.
- Chế độ Đầy đủ **bản 4 tác nhân cũ**, dự thảo 3 dòng, một lần: 122 giây (đo 14/12).
- **Bộ kịch bản mới, đo 15–16/12/2026, một lượt mỗi cấu hình** ([ket-qua-do.md](ket-qua-do.md)), mỗi ca là một dự thảo hội nghị/lễ/hội thi khoảng vài trang: **chế độ Sự kiện** (4 tác nhân + Chủ tọa, 5 lượt `agy`): trung vị **340,2 giây** một ca (nhỏ nhất–lớn nhất 251,2–396,1), trung bình **140.748 token** một ca, cả đợt 5 ca 703.742; **chế độ Đầy đủ** (6 tác nhân + Chủ tọa, 7 lượt): trung vị **438,2 giây** (353,9–540,2), trung bình **210.002 token** một ca, cả đợt 1.050.008; **tác nhân đơn** làm cả 6 vai: trung vị 220,8 giây (chỉ là **cận dưới**, bị chặn bởi giới hạn 240 giây, một ca hết giờ), 58.215 token một ca. **Mô phỏng sự cố** (1 tác nhân): 28,2–86,3 giây, 16.181–24.338 token. Token là vào + ra, không gồm đọc bộ nhớ đệm (`full` có thêm 300.186 token đọc bộ nhớ đệm).
- So `full` với `event` trên bộ này: **thêm khoảng 49% token và khoảng 29% thời gian mà không bắt thêm lỗi nào** (cùng 30/30).
- Văn bản dài, nhiều viện dẫn: **[Chưa đo]**, thiết kế gốc đã nói sẽ tốn hơn nhiều.

Cơ chế giữ chi phí trong tầm: hạn mức 2 tiến trình cùng lúc, mỗi tác nhân tối đa 4 phút, chế độ **Nhanh** chỉ 2 vai (thể thức, văn phong), nhưng chế độ Nhanh bỏ pháp lý và số liệu nên **không thay thế** chế độ Đầy đủ. So sánh với tác nhân đơn: 1 lượt so với 4 lượt (bản cũ) hoặc 6 lượt, thêm 1 lượt Chủ tọa (chế độ Đầy đủ nay) mỗi dự thảo; chi phí trên mỗi lỗi bắt đúng là chỉ số công bằng ([kế hoạch đánh giá 3.1, 4.5](ke-hoach-danh-gia.md)). Bộ đo mới (`capstoneRun`) ghi token từ `usage` trong dòng `result` của `agy`. Giới hạn: một lượt mỗi cấu hình, thời gian là thời gian thực với 2 ca song song, không giữ mô hình cố định. Cái gì chưa đo thì nói "chưa đo", không ước đoán; **đừng quy đổi ra tiền** vì chưa có bảng giá.

**Dẫn chứng:** [thiết kế gốc mục 4.1, 8, 10](../thiet-ke-to-tham-dinh.md); [Đánh giá thiết kế mục 1](danh-gia-thiet-ke.md); [Rủi ro 3.4](rui-ro-dao-duc-ai.md).

**Đừng nói:** "mỗi lần thẩm định tốn 29 nghìn token". Đó là một tác nhân, một câu hỏi; số đúng cho một dự thảo là 140–210 nghìn token (chế độ Sự kiện, Đầy đủ) với trung vị 340–438 giây, một lượt đo.

### 10. Một xã có triển khai nổi không? Phụ thuộc gì?

**Ý chính.** Phần mềm chạy trên Windows 10/11 của cán bộ; không cần máy chủ riêng cho phần thẩm định. Nhưng có các phụ thuộc phải nói rõ:

- **Phụ thuộc lõi `agy` và dịch vụ AI bên ngoài** qua tài khoản **eHub ID**: ứng dụng bắt buộc có tài khoản, chưa có phiên thì không chạy `agy`. Nếu dịch vụ đổi điều khoản, đổi mô hình, hoặc ngừng, chất lượng và chi phí đổi ngoài tầm kiểm soát của nhóm. Chưa có chạy lại bộ đo định kỳ sau mỗi lần đổi mô hình (có sẵn lệnh `REVIEW_EVAL`, nên là việc quy trình).
- **Cần Internet ổn định**; không có mạng thì không thẩm định bằng AI được (cổng độ mật và gộp vẫn chạy ở máy).
- **Bộ cài chưa được ký số**: yêu cầu ký qua SignPath đã bị từ chối; hiện có hướng dẫn cài bản chưa ký. Điều đó ảnh hưởng độ tin cậy khi triển khai ở cơ quan có chính sách chặt về phần mềm. Xem [code-signing.md](../code-signing.md) và [huong-dan-cai-dat.md](../huong-dan-cai-dat.md).
- **Chưa có đánh giá của cơ quan hay người dùng thật.**

Hướng đi cho triển khai thật: cơ quan quyết định chính sách dữ liệu, có chủ thể quản trị tài khoản, và thử nghiệm có kiểm soát với văn bản không mật trước.

**Dẫn chứng:** [Thiết kế hệ thống mục 3.1](thiet-ke-he-thong.md) (eHub ID); [Rủi ro mục 5](rui-ro-dao-duc-ai.md); [code-signing.md](../code-signing.md).

**Đừng nói:** "triển khai ngay được cho mọi cơ quan".

---

## Nhóm so sánh phương án

### 11. Vì sao không dùng một tác nhân đơn, hoặc `define_subagent` có sẵn của `agy`, hoặc luật kiểm tra cố định?

**Ý chính.**

| Phương án | Ưu | Vì sao không (hoặc chưa) chọn |
|---|---|---|
| **Một tác nhân đơn** | Một lượt, rẻ nhất, mã ít nhất | Không tách quyền công cụ theo vai; một lỗi làm hỏng tất cả; đã có **một lượt đối chứng**: tác nhân đơn bắt 24/24 ở 4 ca xong nhưng **hết giờ 240 giây ở kb04** (lần đầu 3/5 ca hết giờ), 58.215 token một ca so với 140.748 (`event`) và 210.002 (`full`); trên bản sạch hết giờ ở kb05 và không báo gì ở 4 ca xong. Một lượt, một người chấm, dữ liệu tự soạn nên **chưa dám kết luận** tổ tốt hơn ([ket-qua-do.md](ket-qua-do.md); [kế hoạch đánh giá 5.1](ke-hoach-danh-gia.md)) |
| **`define_subagent` / `invoke_subagent` của `agy`** | Ít mã hơn | Ứng dụng khó ép giới hạn song song, khuôn kết quả và quyền riêng cho từng vai, khó hiện tiến độ chính xác. Về bảo mật: đã thử 15/12/2026 (một lần) cho thấy tác nhân phụ **có kế thừa** danh sách cấm, nên mối lo đó được giải; nhưng **chưa thử như một phương án hoàn chỉnh** (chi phí, độ trễ, chất lượng) nên lý do chọn vẫn là lý do kiến trúc, chưa phải kết quả đo ([thiết kế gốc mục 11](../thiet-ke-to-tham-dinh.md)) |
| **Luật kiểm tra cố định** (biểu thức, danh mục kiểm) | Rẻ, xác định, không rò dữ liệu | Bắt được phép cộng, ngày không tồn tại; không bắt được "họp trùng giờ trùng nơi", "giám khảo ghi 5 người nhưng liệt kê 3", viện dẫn sai cơ quan ban hành. Nên là phần **bổ sung** (câu hỏi mở số 2 về SOP/danh mục thể thức) |
| **Tác nhân tổng hợp bằng LLM để gộp** | Gộp được ý trùng khác đoạn | Chi phí thêm một lượt, và lỗi có thể là thêm một sửa đổi sai nhìn hợp lý; gộp bằng mã chỉ cho "dư một góp ý" |
| **Chạy tuần tự** | Đơn giản | Chờ cộng dồn (4 vai trong 122 giây ở bản cũ, trong khi một vai có tra cứu đã 80 giây); chưa đo cấu hình tuần tự |

Điểm nên nói thẳng: các quyết định 1 và 3 (song song, điều phối bằng mã) dựa trên phép thử nhỏ và lập luận cấu trúc, chưa có thí nghiệm đối chứng. Đó là lý do bản kế hoạch đánh giá có phương án A và cấu hình lặp. Nay phương án A đã đo một lượt (xem hàng đầu bảng), nhưng **chưa lặp** nhiều lần.

**Dẫn chứng:** [Đánh giá thiết kế mục 2-7](danh-gia-thiet-ke.md).

**Đừng nói:** "đã so sánh và phương án của chúng em tốt nhất" khi chưa chạy đối chứng.

### 12. Bộ đo do chính các em soạn, 16/16 có đáng tin không?

**Ý chính.** **Không đủ để kết luận về văn bản thật**, và nhóm tự nói điều đó trước. Lý do (bộ cũ): bộ mẫu 10 dự thảo, 16 lỗi do chính người viết lời nhắc soạn; lỗi rõ ràng; mỗi lần chỉ một lượt; mức giảm góp ý ngoài lỗi cài sẵn 14 → 5 không hoàn toàn do chỉnh lời nhắc vì bộ mẫu cũng đổi; chưa có người thẩm định thật phân loại đúng/sai các góp ý ngoài đáp án. Biểu thức khớp (`problem`) cũng khá lỏng nên có thể tính nhầm.

Những gì nhóm đã làm thêm cho phần kịch bản sự kiện ([kich-ban/](kich-ban/README.md)): 5 dự thảo, 30 lỗi 7 loại, mỗi lỗi có đoạn nguyên văn đã kiểm, định mức nêu ngay trong văn bản để kiểm nội bộ; kế hoạch **chấm tay hai người**, lặp **3 lần**, **bản đối chứng sạch** để đo báo nhầm, và **đóng băng lời nhắc** trước khi chạy để không "chỉnh theo đáp án" ([kế hoạch đánh giá mục 4, 7](ke-hoach-danh-gia.md)). **Đã làm được và chưa làm được (15–16/12/2026):** đã chạy 5 dự thảo, 30 lỗi, bản đối chứng sạch (trừ `full`, không chạy vì chi phí); kết quả `event` và `full` **30/30** có thể do **độ khó thấp** của lỗi cài có chủ đích, không phản ánh văn bản thật. **Chưa làm:** lặp 3 lần (chỉ **1 lượt** mỗi cấu hình), chấm tay **hai người** (chỉ **một người chấm**, và chỉ 24 góp ý của bản sạch `event`; 208 góp ý "ngoài lỗi cài sẵn" trên bản có lỗi chưa chấm), khớp "bắt được" là khớp cơ học bằng biểu thức. Kể cả vậy, dữ liệu vẫn do nhóm soạn nên vẫn là **kết quả trên dữ liệu mô phỏng**; bước tiếp theo đáng làm nhất là thử với văn bản (đã ẩn danh, không mật) do người ngoài nhóm soạn hoặc cung cấp.

**Dẫn chứng:** [thiết kế gốc mục 10](../thiet-ke-to-tham-dinh.md); [Rủi ro mục 5](rui-ro-dao-duc-ai.md); [kế hoạch đánh giá mục 2, 4, 7](ke-hoach-danh-gia.md).

**Đừng nói:** "đã kiểm chứng đầy đủ" hoặc nhắc 16/16 như tỷ lệ bắt lỗi nói chung.

---

## Ba câu bổ sung nếu còn thời gian chuẩn bị

- *Vì sao vai pháp lý gần như không kèm nguồn?* `read_url_content` không khả dụng trong cấu hình này; vai chỉ có `search_web`; link nhận được thường là chuyển hướng bị loại. Hướng sửa: đối chiếu cơ sở dữ liệu văn bản pháp luật chính thống (chưa làm).
- *Sao không lưu kết quả thẩm định?* Câu hỏi mở số 1 của thiết kế gốc; chưa làm, đóng là mất.
- *Dữ liệu mô phỏng có hợp pháp và đúng không?* Toàn bộ cơ quan, người, số liệu, định mức là giả; chỉ các văn bản pháp luật được viện dẫn là văn bản thật, và đã được **tra lại** hay chưa là việc nhóm phải xác nhận ([kich-ban/README mục 4](kich-ban/README.md)).

## Việc nhóm phải làm trước buổi bảo vệ

| Việc | Ghi chú |
|---|---|
| Các ô **[Điền]** nay đã điền từ [ket-qua-do.md](ket-qua-do.md) (câu 1, 4, 9, 11, 12); kiểm lại số cho khớp slide | Không điền số ước đoán |
| Đã chạy thật chế độ Sự kiện, Đầy đủ, Mô phỏng sự cố bằng `agy` qua bộ đo (một lượt); còn **chạy thử qua giao diện ứng dụng** và đọc biên bản Chủ tọa bằng mắt | Câu 2, 3 đã có số một lượt cho phần chạy, nhưng chưa có số đo riêng cho Chủ tọa |
| Quyết định về quy tắc `allow` ở cấu hình người dùng: thử trên máy sạch hoặc chuẩn bị câu trả lời "chưa thử" | Câu 6 |
| Tập trả lời từng câu trong 60 giây, có người đóng vai phản biện | |
