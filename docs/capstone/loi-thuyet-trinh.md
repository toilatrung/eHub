# Lời thuyết trình: slide trình bày sản phẩm

Dự án cuối khóa · eGovAI, Tổ thẩm định đa tác nhân · Cập nhật 16/12/2026 · Đi kèm [slide-trinh-bay.pptx](slide-trinh-bay.pptx) (17 slide; lời nói cũng nằm trong ghi chú diễn giả của từng slide).

Tổng thời lượng ước tính **10:06** (khoảng 1564 từ, 2,58 từ mỗi giây). Đây là ước tính, **phải bấm giờ khi tập** rồi chỉnh. Dành thêm thời gian cho Q&A theo quy định của lớp.

## Quy tắc trung thực khi nói

- Số đo mới lấy nguyên văn từ [ket-qua-do.md](ket-qua-do.md) (đo 15–16/12/2026, `agy` 1.5.30): mỗi cấu hình **chỉ 1 lượt** trên 5 dự thảo, 30 lỗi. Tác nhân đơn: 24/24 ở 4 ca xong (kb04 hết giờ 2 lần), lần đầu 12/30. Sự kiện 30/30, Đầy đủ 30/30. Token cả đợt 232.858 (4 ca) / 703.742 / 1.050.008. Trung vị giây mỗi ca 220,8 (cận dưới) / 340,2 / 438,2.
- Bản sạch (chỉ Sự kiện, một người chấm tay): 24 góp ý, 2 lỗi thật người soạn bỏ sót (còn tạm thời, chờ xác nhận pháp lý), 0 sai sự thật, 21 chủ quan, 1 trùng; 9 góp ý phải sửa đều ở kb05. Đầy đủ không chạy trên bản sạch. Sự cố mẫu: 5/6 mục khớp cơ học.
- Không nói "nhiều tác nhân tốt hơn tác nhân đơn về độ bắt lỗi": Đầy đủ không bắt thêm lỗi nào so với Sự kiện; chênh lệch đo được là độ tin cậy hoàn tất, chi phí và độ chi tiết. 30/30 có thể do dữ liệu tự soạn dễ.
- Giới hạn phải nêu: 1 lượt, một người chấm, dữ liệu tự soạn, chấm cơ học bằng biểu thức; tác nhân pháp lý không bắt lỗi cài sẵn nào và 3 góp ý pháp lý bị hạ "chưa kiểm chứng".
- Số 16/16, 10 dự thảo, 122 giây (slide 12) thuộc **bản 4 tác nhân** đo ngày 14/12/2026; không trộn với số mới.
- Mã phần mở rộng đã vào main; 333 test đạt, nhưng test dùng tiến trình giả. Các tác nhân mới đã chạy thật 1 lượt.
- Rào quyền thử với `agy 1.5.30` ngày 15/12/2026, mỗi trường hợp một lần: MCP bị từ chối; tác nhân phụ kế thừa danh sách cấm. Quy tắc `allow` ở cấu hình người dùng chưa thử.
- Liên kết nguồn: giao diện chỉ hiện tên miền `https`, mở bằng `shell.openExternal` (trình duyệt mặc định), không qua `openPathGuard`.
- Chủ tọa chỉ nhận danh sách góp ý đã gộp; biên bản chỉ lưu khi bấm Xuất biên bản (Word).
- Luật Ngân sách hiện hành là 89/2025/QH15 (thay 83/2015/QH13). Nguồn pháp luật trong danh mục là nguồn thứ cấp.
- Dữ liệu demo và kịch bản đo là dữ liệu mô phỏng.

## Việc nhóm điền trước buổi trình bày

- Slide 1: tên nhóm, lớp, ngày.
- Slide 11: ảnh chụp màn hình thật khi diễn tập; mốc thời gian cần bấm giờ lại theo [kịch bản demo](kich-ban-demo.md).
- Nếu chạy thêm lượt đo hoặc chấm lần hai: cập nhật slide 13, 14 và lời nói tương ứng.

---

## Slide 1: Mở đầu (~26 giây, mốc 0:00)

Kính chào thầy cô và các bạn. Nhóm em trình bày dự án cuối khóa: Tổ thẩm định đa tác nhân trong eGovAI, thuộc đề tài Multi-Agent Event Planning and Operations Simulation. Em đi từ bài toán, kiến trúc, bảo mật đến cách đo và hạn chế. Một nguyên tắc: chỗ nào có số đo thật em nói số, chỗ nào chưa chạy thật em nói là chưa.

## Slide 2: Bài toán và bối cảnh (~35 giây, mốc 0:26)

eGovAI là trợ lý soạn văn bản hành chính theo Nghị định 30 năm 2020. Khi lập kế hoạch sự kiện, người soạn thường chỉ nhìn một góc. Lỗi lọt ở chỗ không ai nhìn: tổng dự toán cộng sai, hai cuộc họp trùng giờ, viện dẫn luật đã hết hiệu lực, như Luật Ngân sách 83 năm 2015 nay đã được Luật 89 năm 2025 thay thế. Còn hỏi AI một lần thì kết quả không có cấu trúc, đoạn trích có thể bịa, quyền tác nhân quá rộng.

## Slide 3: Mục tiêu (~37 giây, mốc 1:01)

Năm mục tiêu. Một, tổ tác nhân chạy song song, mỗi tác nhân một vai, kết quả theo khuôn JSON. Hai, gộp góp ý bằng mã, loại đoạn trích bịa. Ba, người dùng duyệt cuối cùng, có hoàn tác. Bốn, chặn dữ liệu mật trước khi gửi ra dịch vụ AI. Năm, mở rộng sang sự kiện: ngân sách, rủi ro, Chủ tọa, mô phỏng sự cố. Mục năm đã vào nhánh chính, 333 bài kiểm thử đạt với tiến trình giả, và chạy thật một lượt mỗi cấu hình ngày 15 và 16 tháng 12.

## Slide 4: Kiến trúc tổng thể (~37 giây, mốc 1:38)

Đây là kiến trúc tổng thể. Giao diện Electron chạy trong sandbox, nói chuyện với tiến trình chính qua ba kênh: bắt đầu, huỷ, nhận sự kiện. Tiến trình chính có bộ điều phối, cổng quét độ mật, hàng đợi tối đa hai tiến trình, bộ gộp bằng mã và nhật ký kiểm toán. Mỗi tác nhân là một tiến trình con chạy lõi AI agy. Tài khoản eHub ID là bắt buộc để agy có phiên. Điểm cần nhớ: mọi bảo đảm nằm ở tiến trình chính, bằng mã, không nằm trong lời nhắc.

## Slide 5: Kiến trúc multi-agent: luồng một đợt (~35 giây, mốc 2:15)

Một đợt thẩm định đi qua bảy bước. Dự thảo qua cổng độ mật trước; có dấu mật là dừng cả đợt. Các tác nhân vào hàng đợi, tối đa hai tiến trình cùng lúc: các vai độc lập nên song song không mất gì, còn hạn mức giữ cho máy và máy chủ không quá tải. Kết quả được gộp bằng mã, rồi Chủ tọa viết biên bản, và người duyệt quyết định. Một tác nhân lỗi không làm hỏng đợt; quá tải thì thử mô hình khác một lần.

## Slide 6: Các tác nhân và bốn chế độ (~38 giây, mốc 2:50)

Có bảy tác nhân cộng Chủ tọa. Thể thức, pháp lý, nội dung, văn phong đã đo ở bộ cũ. Ngân sách, rủi ro, sự cố và Chủ tọa mới vào nhánh chính và chạy thật một lượt. Bốn chế độ: Nhanh gồm thể thức và văn phong. Sự kiện gồm thể thức, ngân sách, rủi ro, nội dung, rồi Chủ tọa. Đầy đủ chạy sáu tác nhân rồi Chủ tọa. Sự cố chạy riêng một tác nhân kiểm tra phương án dự phòng, không có Chủ tọa, và là kiểm tra suy luận chứ không phải dự báo.

## Slide 7: Gộp bằng mã và biên bản của Chủ tọa (~40 giây, mốc 3:28)

Phần gộp do mã làm. Đoạn trích không có trong dự thảo thì bị bỏ và đếm. Trùng thì giữ một. Chồng lấn nhưng khác nhau thì giữ cả hai và đánh dấu xung đột. Pháp lý không có nguồn dùng được bị hạ xuống chưa kiểm chứng. Chủ tọa chỉ nhận danh sách góp ý đã gộp, không nhận toàn văn, và chỉ trích mã góp ý có thật. Kết luận có ba mức: thông qua, thông qua có chỉnh sửa, không thông qua. Biên bản chỉ lưu khi bấm Xuất biên bản ra Word, và chỉ là gợi ý của AI.

## Slide 8: Bảo mật (~42 giây, mốc 4:08)

Bảo mật có ba lớp. Một, quét độ mật: có dấu mật thì chặn cả đợt và ghi nhật ký. Hai, danh sách cấm quyền: không ghi tệp, không chạy lệnh, không đọc tệp ngoài, trong thư mục tạm rỗng. Nhóm thử với agy bản 1.5.30: MCP bị từ chối, tác nhân phụ kế thừa danh sách cấm; không cấm thì ghi được tệp và chạy được lệnh. Ba, người duyệt cuối cùng; liên kết nguồn chỉ hiện tên miền và mở bằng trình duyệt mặc định. Còn thiếu: quy tắc allow chưa thử, chưa có test chống chèn chỉ thị, chưa đo chặn nhầm và chặn sót.

## Slide 9: Đánh giá thiết kế và đánh đổi (~35 giây, mốc 4:50)

Bốn quyết định. Thứ tự chạy: song song, hàng đợi hai; máy không quá tải, nhưng hạn mức hai chưa tối ưu bằng thực nghiệm. Tổng hợp: gộp bằng mã, Chủ tọa chỉ viết biên bản; ổn định, đổi lại thêm một lượt gọi. Điều phối bằng mã thay vì subagent của agy: kiểm soát quyền, khuôn, tiến độ; subagent kế thừa danh sách cấm nhưng chưa so chi phí và độ trễ. Các quyết định này dựa trên phép thử nhỏ và lập luận, chưa có thí nghiệm đối chứng.

## Slide 10: Kịch bản và cách đo (~37 giây, mốc 5:25)

Nhóm soạn năm kịch bản sự kiện cấp xã, mỗi dự thảo cài sáu lỗi, tổng ba mươi lỗi bảy loại, cộng ba sự cố mẫu; toàn bộ là dữ liệu mô phỏng. Bốn cấu hình: tác nhân đơn làm cả sáu vai, Sự kiện, Đầy đủ và Sự cố. Một lỗi tính là bắt được khi góp ý sau gộp khớp biểu thức và đoạn trích chồng lên đoạn neo; đây là khớp cơ học. Mỗi cấu hình chỉ chạy một lượt vì tốn gần một triệu token, nên chưa đo độ ổn định.

## Slide 11: Demo (~30 giây, mốc 6:02)

Demo năm phút, tám bước. Mở kế hoạch hội nghị giả, bấm Thẩm định, chọn chế độ, đọc hộp xác nhận. Trong lúc chờ em nói về an toàn. Có kết quả, em mở ba góp ý, áp dụng một góp ý rồi hoàn tác, sau đó chèn dòng TỐI MẬT để thấy hệ thống chặn, bước này chạy được cả khi mất mạng. Nhóm có clip dự phòng và sẽ nói rõ khi chiếu bản quay.

## Slide 12: Kết quả đã đo (~37 giây, mốc 6:32)

Đây là số đo ngày 14 tháng 12 của bản bốn tác nhân. Trên bộ mẫu mười dự thảo, mười sáu lỗi cài sẵn, bắt mười sáu trên mười sáu, đoạn trích sai bằng không. Một đợt chế độ Đầy đủ trên dự thảo ba dòng mất 122 giây. Pháp lý phát hiện ba trên ba lỗi viện dẫn nhưng không lần nào kèm nguồn dùng được nên bị hạ xuống chưa kiểm chứng. Mã hiện có 333 bài kiểm thử đạt. Cần đọc thận trọng: bộ mẫu nhỏ, tự soạn, mỗi lần một lượt.

## Slide 13: Kết quả đo ngày 15 và 16 tháng 12 (~48 giây, mốc 7:09)

Số đo bản đầy đủ, mỗi cấu hình một lượt trên năm dự thảo. Sự kiện và Đầy đủ đều bắt ba mươi trên ba mươi lỗi. Đầy đủ nhiều góp ý hơn, 154 so với 128, tốn thêm khoảng 49 phần trăm token và 29 phần trăm thời gian mà không bắt thêm lỗi nào. Trung vị 340 giây một ca cho Sự kiện, 438 giây cho Đầy đủ. Tác nhân đơn rẻ nhất, bắt đủ 24 trên 24 ở bốn ca xong, nhưng lần đầu ba trên năm ca hết giờ 240 giây, chỉ 12 trên 30. Điểm yếu đo được là độ tin cậy hoàn tất, không phải bỏ sót lỗi. Em không kết luận nhiều tác nhân bắt lỗi tốt hơn.

## Slide 14: Bản sạch, sự cố và giới hạn (~45 giây, mốc 7:57)

Trên bản sạch, tức dự thảo đã sửa hết lỗi, chế độ Sự kiện đưa ra 24 góp ý. Một người chấm tay: hai là lỗi thật người soạn bỏ sót, còn chờ xác nhận pháp lý; không góp ý nào nói sai sự thật; hai mươi mốt là ý chủ quan; một trùng. Nhưng chín góp ý phải sửa trên văn bản không còn lỗi cài sẵn, nên nhiễu cao. Ba sự cố mẫu khớp năm trên sáu mục kỳ vọng. Giới hạn: một lượt, một người chấm, dữ liệu tự soạn nên ba mươi trên ba mươi có thể do bài dễ; Đầy đủ không bắt thêm lỗi nào so với Sự kiện.

## Slide 15: Hạn chế và hướng phát triển (~37 giây, mốc 8:42)

Hạn chế: bộ đo nhỏ, tự soạn, một lượt, một người chấm; chưa có văn bản thật. Pháp lý hầu như không kèm nguồn dùng được. Độ mật chỉ theo dấu ghi trong văn bản. Rào quyền chưa thử quy tắc allow và công cụ MCP khác. Kết quả chưa lưu theo hội thoại. Hướng phát triển: chạy lặp từ ba lần với hai người chấm, đo Đầy đủ trên bản sạch; đối chiếu nguồn pháp lý chính thống; thí nghiệm đối chứng hạn mức và có hoặc không Chủ tọa; bộ đo lớn hơn.

## Slide 16: Tài liệu tham khảo (~30 giây, mốc 9:19)

Ba nhóm nguồn. Pháp luật: Nghị định 30 năm 2020, Luật Ngân sách 89 năm 2025, hai luật về dữ liệu cá nhân và bí mật nhà nước; đây là nguồn thứ cấp, nhóm sẽ đối chiếu bản gốc trước khi nộp. Hệ thống đa tác nhân: tranh luận đa tác nhân, đánh giá bằng mô hình, AutoGen, MetaGPT, hướng dẫn của Anthropic. An toàn: OWASP cho ứng dụng LLM và khung rủi ro AI của NIST.

## Slide 17: Hỏi và đáp (~17 giây, mốc 9:49)

Em xin tóm lại ba ý: nhiều tác nhân nhìn nhiều góc cùng lúc, an toàn làm bằng mã, và AI chỉ góp ý, người duyệt quyết định. Nhóm xin cảm ơn thầy cô và các bạn, và sẵn sàng trả lời câu hỏi.
