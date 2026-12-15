# Lời thuyết trình: slide trình bày sản phẩm

Dự án cuối khóa · eGovAI, Tổ thẩm định đa tác nhân · Cập nhật 15/12/2026 · Đi kèm [slide-trinh-bay.pptx](slide-trinh-bay.pptx) (16 slide; lời nói cũng nằm trong ghi chú diễn giả của từng slide).

Tổng thời lượng ước tính **9:54** (khoảng 1.530 âm tiết, 155 âm tiết mỗi phút). Đây là ước tính, **phải bấm giờ khi tập** rồi chỉnh. Dành thêm thời gian cho Q&A theo quy định của lớp.

## Quy tắc trung thực khi nói

- Chỉ nêu số đã đo: bộ mẫu 10 dự thảo, 16 lỗi, bắt 16/16 là của **bản 4 tác nhân**, đo ngày 14/12/2026; 122 giây là một lần chạy, dự thảo 3 dòng. Chế độ Đầy đủ nay có 6 tác nhân và Chủ tọa nên sẽ lâu hơn; chưa đo.
- Phần chưa chạy thật (tác nhân Ngân sách, Rủi ro, Sự cố, Chủ tọa, mô phỏng sự cố, so sánh với tác nhân đơn) để trống ở slide 13 với ghi chú "[điền sau khi chạy đo]". Số đo thật sẽ lấy từ `ket-qua-do.md`; tệp này **chưa có** ở thời điểm cập nhật.
- Mã phần mở rộng nằm ở nhánh `claude/quizzical-galileo-8a599a` (commit `c9a43e5`), **chưa gộp vào main**; 333 test đạt, 1 bỏ qua, nhưng test dùng tiến trình giả. Nếu đã gộp, sửa slide 3, 6, 12, 14 và lời nói tương ứng.
- Rào quyền thử với `agy 1.5.30` ngày 15/12/2026, mỗi trường hợp một lần: MCP bị từ chối; tác nhân phụ kế thừa danh sách cấm. Quy tắc `allow` ở cấu hình người dùng chưa thử.
- Liên kết nguồn: giao diện chỉ hiện tên miền `https`, mở bằng `shell.openExternal` (trình duyệt mặc định), không qua `openPathGuard`.
- Chủ tọa chỉ nhận danh sách góp ý đã gộp; biên bản chỉ lưu khi bấm Xuất biên bản (Word).
- Luật Ngân sách hiện hành là 89/2025/QH15 (thay 83/2015/QH13). Nguồn pháp luật trong danh mục là nguồn thứ cấp.
- Dữ liệu demo và kịch bản đo là dữ liệu mô phỏng.

## Việc nhóm điền trước buổi trình bày

- Slide 1: tên nhóm, lớp, ngày.
- Slide 13: các ô `[điền sau khi chạy đo]` khi có `ket-qua-do.md`.
- Slide 11: ảnh chụp màn hình thật khi diễn tập; mốc thời gian cần bấm giờ lại theo [kịch bản demo](kich-ban-demo.md).

---

## Slide 1: Mở đầu (~26 giây, mốc 0:00)

Kính chào thầy cô và các bạn. Nhóm em trình bày dự án cuối khóa: Tổ thẩm định đa tác nhân trong eGovAI, thuộc đề tài Multi-Agent Event Planning and Operations Simulation. Em đi từ bài toán, kiến trúc, bảo mật đến cách đo và hạn chế. Một nguyên tắc: chỗ nào có số đo thật em nói số, chỗ nào chưa chạy thật em nói là chưa.

## Slide 2: Bài toán và bối cảnh (~43 giây, mốc 0:26)

eGovAI là trợ lý soạn văn bản hành chính theo Nghị định 30 năm 2020. Khi lập kế hoạch một sự kiện, người soạn thường chỉ nhìn một góc: thể thức, căn cứ pháp lý, số liệu và ngân sách, hoặc rủi ro vận hành. Lỗi lọt ở chỗ không ai nhìn: tổng dự toán cộng sai, hai cuộc họp trùng giờ, viện dẫn luật đã hết hiệu lực, như Luật Ngân sách 83 năm 2015 nay đã được Luật 89 năm 2025 thay thế. Còn hỏi AI một lần cho mọi việc thì kết quả không có cấu trúc, đoạn trích có thể bịa, quyền tác nhân quá rộng.

## Slide 3: Mục tiêu (~42 giây, mốc 1:09)

Nhóm đặt năm mục tiêu. Một, tổ tác nhân chạy song song, mỗi tác nhân một vai, kết quả theo khuôn JSON. Hai, gộp góp ý bằng mã để kiểm thử được và loại đoạn trích bịa. Ba, người dùng là người duyệt cuối cùng, có hoàn tác. Bốn, chặn dữ liệu mật trước khi gửi ra dịch vụ AI. Năm, mở rộng sang sự kiện: ngân sách, rủi ro, Chủ tọa, mô phỏng sự cố. Mục năm có mã ở nhánh phát triển, chưa gộp vào nhánh chính; 333 bài kiểm thử đạt nhưng dùng tiến trình giả, nên chưa chạy agy thật và chưa có số đo.

## Slide 4: Kiến trúc tổng thể (~37 giây, mốc 1:51)

Đây là kiến trúc tổng thể. Giao diện Electron chạy trong sandbox, nói chuyện với tiến trình chính qua ba kênh: bắt đầu, huỷ, nhận sự kiện. Tiến trình chính có bộ điều phối, cổng quét độ mật, hàng đợi tối đa hai tiến trình, bộ gộp bằng mã và nhật ký kiểm toán. Mỗi tác nhân là một tiến trình con chạy lõi AI agy. Tài khoản eHub ID là bắt buộc để agy có phiên. Điểm cần nhớ: mọi bảo đảm nằm ở tiến trình chính, bằng mã, không nằm trong lời nhắc.

## Slide 5: Kiến trúc multi-agent: luồng một đợt (~35 giây, mốc 2:28)

Một đợt thẩm định đi qua bảy bước. Dự thảo qua cổng độ mật trước; có dấu mật là dừng cả đợt. Các tác nhân vào hàng đợi, tối đa hai tiến trình cùng lúc: các vai độc lập nên song song không mất gì, còn hạn mức giữ cho máy và máy chủ không quá tải. Kết quả được gộp bằng mã, rồi Chủ tọa viết biên bản, và người duyệt quyết định. Một tác nhân lỗi không làm hỏng đợt; quá tải thì thử mô hình khác một lần.

## Slide 6: Các tác nhân và bốn chế độ (~40 giây, mốc 3:03)

Có bảy tác nhân cộng Chủ tọa. Thể thức, pháp lý, nội dung, văn phong đã có trên nhánh chính. Ngân sách, rủi ro, sự cố và Chủ tọa ở nhánh phát triển, có mã và test nhưng chưa chạy thật. Bốn chế độ: Nhanh gồm thể thức và văn phong. Sự kiện gồm thể thức, ngân sách, rủi ro, nội dung, rồi Chủ tọa. Đầy đủ chạy sáu tác nhân rồi Chủ tọa. Sự cố chạy riêng một tác nhân kiểm tra phương án dự phòng, không có Chủ tọa, và là kiểm tra suy luận chứ không phải dự báo.

## Slide 7: Gộp bằng mã và biên bản của Chủ tọa (~47 giây, mốc 3:43)

Phần gộp do mã làm. Đoạn trích không có trong dự thảo thì bị bỏ và đếm. Trùng vị trí, trùng đề xuất thì giữ một. Chồng lấn nhưng khác nhau thì giữ cả hai và đánh dấu xung đột. Pháp lý không có nguồn dùng được bị hạ xuống chưa kiểm chứng. Chủ tọa chỉ nhận danh sách góp ý đã gộp, không nhận toàn văn, và chỉ trích mã góp ý có thật. Kết luận có ba mức: thông qua, thông qua có chỉnh sửa, không thông qua. Mã cảnh báo nếu ghi thông qua mà còn lỗi phải sửa. Biên bản chỉ lưu khi bấm Xuất biên bản ra Word, và chỉ là gợi ý của AI.

## Slide 8: Bảo mật (~49 giây, mốc 4:30)

Bảo mật có ba lớp. Một, quét độ mật: có dấu mật thì chặn cả đợt và ghi nhật ký. Hai, danh sách cấm quyền: không ghi tệp, không chạy lệnh, không đọc tệp ngoài, trong thư mục tạm rỗng. Ngày 15 tháng 12 nhóm thử với agy bản 1.5.30: MCP bị từ chối, tác nhân phụ kế thừa danh sách cấm; không có danh sách cấm thì ghi được tệp và chạy được lệnh. Ba, người duyệt cuối cùng; liên kết nguồn chỉ hiện tên miền và mở bằng trình duyệt mặc định. Còn thiếu: quy tắc allow trong cấu hình người dùng chưa thử, chưa có test chống chèn chỉ thị, chưa đo chặn nhầm và chặn sót; mỗi phép thử mới làm một lần.

## Slide 9: Đánh giá thiết kế và đánh đổi (~42 giây, mốc 5:19)

Bốn quyết định. Thứ tự chạy: song song, hàng đợi hai; được là máy không quá tải, đổi lại hạn mức hai chưa tối ưu bằng thực nghiệm. Tổng hợp: gộp bằng mã, Chủ tọa chỉ viết biên bản; được là ổn định, đổi lại thêm một lượt gọi. Điều phối bằng mã thay vì subagent của agy: được kiểm soát quyền, khuôn, tiến độ; nhóm đã thấy subagent kế thừa danh sách cấm nhưng chưa so chi phí và độ trễ. Gộp bằng mã thì thô hơn mô hình. Các quyết định này dựa trên phép thử nhỏ và lập luận, chưa có thí nghiệm đối chứng.

## Slide 10: Kịch bản và cách đo (~33 giây, mốc 6:01)

Nhóm soạn năm kịch bản sự kiện cấp xã, mỗi dự thảo cài sáu lỗi, tổng ba mươi lỗi bảy loại, cộng ba sự cố mẫu; toàn bộ là dữ liệu mô phỏng. Đo hai mức: tự động bằng biểu thức khớp và duyệt tay do hai người; số duyệt tay là số chính. Đo bắt đúng, báo nhầm, thời gian, token, và chạy lặp ba lần. So bốn phương án: tác nhân đơn, tổ bốn vai, thêm ngân sách và rủi ro, thêm Chủ tọa.

## Slide 11: Demo (~35 giây, mốc 6:34)

Demo năm phút, tám bước. Mở kế hoạch hội nghị giả, bấm Thẩm định, chọn chế độ, đọc hộp xác nhận. Trong lúc chờ em nói về an toàn. Có kết quả, em mở ba góp ý, áp dụng một góp ý rồi hoàn tác, sau đó chèn dòng TỐI MẬT để thấy hệ thống chặn, bước này chạy được cả khi mất mạng. Em không hứa trước số lỗi bắt được vì mỗi lần chạy khác nhau. Nhóm có clip dự phòng và sẽ nói rõ khi chiếu bản quay.

## Slide 12: Kết quả đã đo (~39 giây, mốc 7:09)

Đây là số đo ngày 14 tháng 12 của bản bốn tác nhân. Trên bộ mẫu mười dự thảo, mười sáu lỗi cài sẵn, bắt mười sáu trên mười sáu, đoạn trích sai bằng không. Chạy thật chế độ Đầy đủ trên dự thảo ba dòng mất 122 giây. Pháp lý phát hiện ba trên ba lỗi viện dẫn nhưng không lần nào kèm nguồn dùng được nên bị hạ xuống chưa kiểm chứng. Nhánh phát triển có 333 bài kiểm thử đạt. Cần đọc thận trọng: bộ mẫu nhỏ, tự soạn, mỗi lần một lượt, chỉ cho thấy hướng.

## Slide 13: Kết quả phần mở rộng sự kiện (~32 giây, mốc 7:48)

Đây là bảng cho phần mở rộng sự kiện, để trống có chủ ý. Tác nhân mới, Chủ tọa, mô phỏng sự cố và so sánh với tác nhân đơn chưa chạy đo thật nên em không điền số nào. Số mười sáu trên mười sáu thuộc bộ dữ liệu khác, không thay cho các ô này. Chế độ Đầy đủ nay có sáu tác nhân và Chủ tọa nên sẽ chờ lâu hơn 122 giây. Có số đo nhóm sẽ điền ngay.

## Slide 14: Hạn chế và hướng phát triển (~40 giây, mốc 8:20)

Hạn chế: bộ đo nhỏ và tự soạn, chưa có văn bản thật hay người thẩm định thật. Pháp lý hầu như không kèm nguồn dùng được. Độ mật chỉ theo dấu ghi trong văn bản. Rào quyền chưa thử quy tắc allow và các công cụ MCP khác. Kết quả chưa lưu theo hội thoại. Hướng phát triển: gộp nhánh phát triển vào nhánh chính và chạy đo thật các chế độ mới; thử nốt rào quyền; đối chiếu nguồn pháp lý chính thống; thí nghiệm đối chứng hạn mức một, hai, bốn và có hoặc không Chủ tọa; bộ đo lớn hơn.

## Slide 15: Tài liệu tham khảo (~37 giây, mốc 9:00)

Nhóm dùng ba nhóm nguồn. Pháp luật: Nghị định 30 năm 2020, Luật Ngân sách 89 năm 2025, Luật Bảo vệ dữ liệu cá nhân, Luật Bảo vệ bí mật nhà nước; đây là nguồn thứ cấp, nhóm sẽ đối chiếu bản gốc trước khi nộp. Hệ thống đa tác nhân: tranh luận đa tác nhân, đánh giá bằng mô hình, AutoGen, MetaGPT, hướng dẫn của Anthropic. An toàn: OWASP cho ứng dụng LLM và khung rủi ro AI của NIST. Danh mục đầy đủ có đường dẫn trong tài liệu tham khảo của nhóm.

## Slide 16: Hỏi và đáp (~17 giây, mốc 9:37)

Em xin tóm lại ba ý: nhiều tác nhân nhìn nhiều góc cùng lúc, an toàn làm bằng mã, và AI chỉ góp ý, người duyệt quyết định. Nhóm xin cảm ơn thầy cô và các bạn, và sẵn sàng trả lời câu hỏi.

---

**Tổng:** 9:54
