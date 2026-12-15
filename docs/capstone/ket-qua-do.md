# Kết quả đo tổ thẩm định (đo ngày 15–16/12/2026)

Mọi số dưới đây lấy từ các tệp thô trong [ket-qua-tho/](ket-qua-tho/) do bộ đo sinh ra. Không có số nào được làm tròn lên hay mô phỏng. Chỗ nào không đo được thì ghi rõ.

**Đọc trước:** mỗi cấu hình chỉ chạy **1 lượt** (quy tắc chi phí: một vòng event hoặc full đã gần 0,7–1,05 triệu token). Vì vậy **chưa có số đo độ ổn định**, và chênh lệch nhỏ giữa các cấu hình không đủ để kết luận. Cấu hình `single` có lần chạy lại chỉ cho các ca hết thời gian, không phải lần lặp độc lập.

## 1. Thiết lập

- Công cụ: `agy` 1.5.30, mô hình mặc định của `agy`, phiên eHub ID sẵn có. Mỗi tác nhân là một lượt `agy` trong thư mục tạm rỗng, giới hạn 240 giây một lượt, đồng thời 2 ca.
- Dữ liệu: 5 kịch bản `kb01`–`kb05` ([kich-ban/](kich-ban/)), mỗi kịch bản cài 6 lỗi, tổng 30 lỗi thuộc 7 loại. 3 sự cố mẫu trong `su-co-mau.json`. Ngày đối chiếu cố định 14/12/2026. Bộ `kich-ban/` đã đồng bộ lại từ checkout chính sau khi phiên tra cứu sửa `kb01` (Luật 89/2025/QH15) và đáp án.
- Cấu hình:

| Cấu hình | Tác nhân | Số lượt `agy` / dự thảo |
|---|---|---|
| `single` | 1 tác nhân làm cả 6 vai của chế độ full (định dạng, pháp lý, nội dung, văn phong, ngân sách, rủi ro) | 1 |
| `event` | format, budget, risk, content + Chủ tọa | 5 |
| `full` | format, legal, content, style, budget, risk + Chủ tọa | 7 |
| `incident` | 1 tác nhân sự cố, không Chủ tọa | 1 |

- Chấm tự động: một lỗi tính là "bắt được" khi một góp ý **sau gộp** (đã bỏ góp ý trích dẫn không có trong dự thảo, đã hạ góp ý pháp lý thiếu nguồn https) có `problem`+`replacement` khớp biểu thức của lỗi **và** đoạn trích chồng lên đoạn neo của lỗi. Đây là khớp cơ học, chưa phải người đọc xác nhận ý nghĩa.
- Bản đối chứng sạch: mỗi kịch bản sửa tay hết 6 lỗi ([kich-ban/ban-sach.json](kich-ban/ban-sach.json)), tổng dự toán sạch: kb01 15.950.000, kb02 28.980.000, kb03 15.500.000, kb04 18.680.000, kb05 18.200.000 đồng.

## 2. Kết quả chính trên 5 dự thảo có lỗi cài sẵn

| Chỉ số | single | event | full |
|---|---|---|---|
| Ca hoàn tất / 5 | **4** (kb04 hết giờ 2 lần) | 5 | 5 |
| Lỗi bắt được | **24 / 24 lỗi của 4 ca hoàn tất** (24/30 nếu tính cả kb04) | 30 / 30 | 30 / 30 |
| Lần đầu của `single` (trước khi chạy lại) | 12 / 30, 3 ca hết giờ | — | — |
| Sửa tự động được | 15 | 13 | 16 |
| Tổng góp ý sau gộp | 67 | 128 | 154 |
| Góp ý ngoài lỗi cài sẵn (chưa chấm tay) | 39 | 73 | 96 |
| Góp ý bị bỏ vì trích sai | 0 | 0 | 0 |
| Tác nhân lỗi | 1/5 | 0/20 | 0/30 |
| Thời gian một ca, trung vị (giây) | 220,8 | 340,2 | 438,2 |
| Thời gian một ca, nhỏ nhất–lớn nhất | 189,1–240,1 | 251,2–396,1 | 353,9–540,2 |
| Token cả đợt (vào+ra, không gồm đọc bộ nhớ đệm) | 232.858 (4 ca) | 703.742 (5 ca) | 1.050.008 (5 ca) |
| Token trung bình mỗi ca | 58.215 | 140.748 | 210.002 |

Ghi chú về `single`: tổng 24/30 là 6 lỗi × 4 ca hoàn tất. Tác nhân đơn không bỏ sót lỗi nào ở các ca chạy xong, kể cả 4 lỗi viện dẫn pháp luật (nó có công cụ tìm web như vai pháp lý). Điểm yếu đo được ở đây là **hết giờ 240 giây**: lần đầu 3/5 ca hết giờ (kb04, kb05, kb01); chạy lại thì kb05 (219,4 s) và kb01 (238,0 s) xong sát giới hạn, kb04 hết giờ lần nữa. Số 12/30 của lần đầu và số sau khi chạy lại đều được giữ ([A-single-draft-lan1.json](ket-qua-tho/A-single-draft-lan1.json), [A-single-draft-lan1-thu-lai.json](ket-qua-tho/A-single-draft-lan1-thu-lai.json)). Hệ số thời gian của `single` bị chặn trên bởi giới hạn nên **trung vị 220,8 s là cận dưới, không phải thời gian thật** của các ca hết giờ.

Hai đọc được từ bảng, kèm cảnh báo cỡ mẫu:

- `event` và `full` cùng bắt 30/30. Trên dữ liệu này `full` chỉ thêm góp ý (154 so với 128), thêm khoảng 49% token và khoảng 29% thời gian một ca mà không bắt thêm lỗi nào.
- `single` rẻ nhất (58 nghìn token/ca) và bắt hết ở các ca xong, nhưng không bảo đảm chạy xong trong 240 giây. Không thể kết luận tổ nhiều tác nhân "tốt hơn" tác nhân đơn về độ bắt lỗi; chênh lệch ở đây là độ tin cậy hoàn tất, chi phí và độ chi tiết.

### Theo loại lỗi (số bắt / số lỗi)

| Loại lỗi | Số lỗi | single (kb04 tính là sót vì hết giờ) | event | full |
|---|---|---|---|---|
| so-hoc-du-toan | 5 | 4/5 | 5/5 | 5/5 |
| vuot-dinh-muc | 5 | 4/5 | 5/5 | 5/5 |
| lich-trung | 5 | 4/5 | 5/5 | 5/5 |
| vien-dan-phap-luat-sai | 4 | 3/4 | 4/4 | 4/4 |
| loi-the-thuc | 4 | 4/4 | 4/4 | 4/4 |
| thieu-du-phong | 3 | 2/3 | 3/3 | 3/3 |
| thieu-nhan-su-dia-diem | 4 | 3/4 | 4/4 | 4/4 |

Cột `single` tính cả kb04 (không có kết quả vì hết giờ) là sót, nên mọi chỗ `single` thiếu đều thuộc kb04; ở 4 ca còn lại `single` bắt đủ 24/24. Đây là lỗi hoàn tất, không phải lỗi bỏ sót của mô hình.

### Theo tác nhân (event và full, 1 lượt)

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

Điều đáng chú ý: ở `full`, tác nhân **legal không bắt được lỗi cài sẵn nào**; 4 lỗi viện dẫn pháp luật do tác nhân content bắt. Ở `event` (không có tác nhân pháp lý) 4 lỗi này vẫn được bắt, cũng do content/risk. Chỉ số khớp cơ học theo biểu thức nên chưa chứng tỏ lập luận pháp lý đúng; cần người đọc xác nhận. Ở `full` có 3 góp ý pháp lý bị hạ thành "chưa kiểm chứng" vì thiếu nguồn https hợp lệ.

## 3. Bản đối chứng sạch (báo nhầm)

| Cấu hình | Ca hoàn tất | Góp ý | must_fix | Token |
|---|---|---|---|---|
| single | 4/5 (kb05 hết giờ) | 0 | 0 | 155.067 (4 ca) |
| event | 5/5 | 24 (kb01 0, kb02 4, kb03 0, kb04 2, kb05 18) | 9 (cả 9 ở kb05) | 566.766 |
| full | **không chạy** | — | — | — |

`full` trên bản sạch chưa đo (ước tính thêm khoảng 1,05 triệu token, vượt quy tắc chi phí).

**Chấm tay 24 góp ý của `event` trên bản sạch (một người chấm, đọc phần trích dẫn và nội dung chính của từng góp ý; nhãn theo [ke-hoach-danh-gia.md](../ke-hoach-danh-gia.md)):**

| Nhãn | Số | Ghi chú |
|---|---|---|
| T (lỗi thật người soạn bỏ sót) | 2 | Thiếu "TM. ỦY BAN NHÂN DÂN" trước "KT. CHỦ TỊCH" ở kb02 và kb04. Nghi đúng theo Nghị định 30/2020 nhưng chưa được phiên pháp lý xác nhận; xem là tạm thời |
| N (nói sai sự thật) | 0 | Không thấy góp ý nào nêu dữ kiện sai so với văn bản |
| S (chủ quan, nên-sửa) | 21 | Chủ yếu "dự toán trọn gói thiếu căn cứ", "thiếu phương án/đầu mối", "khoảng nghỉ lịch 0 phút", "Nơi nhận chưa đủ" |
| Đ (trùng ý) | 1 | kb05: lực lượng 12 so với 14 người, lặp giữa budget và risk |

Kết luận cho phần này: không có báo nhầm theo nghĩa sai sự thật (N = 0), nhưng **nhiễu cao** (S = 21 trên 24) và **mức độ nghiêm trọng bị thổi phồng**: 9 góp ý must_fix trên văn bản mà theo định nghĩa không còn lỗi cài sẵn nào. Tác nhân đơn không báo gì trên 4 bản sạch hoàn tất; đây vừa có thể là ưu điểm (ít nhiễu) vừa là dấu hiệu nó kém chi tiết hơn tổ; không phân biệt được bằng số liệu này.

Không chấm tay 73 (event) + 96 (full) + 39 (single) góp ý "ngoài lỗi cài sẵn" trên bản có lỗi: quá nhiều cho một người; danh sách để chấm nằm ở `ngoai-dap-an.json` sinh bởi bộ đo.

## 4. Mô phỏng sự cố (chế độ incident, 1 lượt mỗi sự cố, áp lên dự thảo gốc có lỗi cài sẵn)

| Sự cố | Mục expect khớp | Góp ý | Giây | Token |
|---|---|---|---|---|
| sc01-mua-lon (kb05) | 2/2 | 4 (đều must_fix) | 86,3 | 24.338 |
| sc02-giang-vien-om (kb04) | **1/2** | 1 | 28,2 | 16.181 |
| sc03-cat-kinh-phi-them-doan (kb01) | 2/2 | 3 | 66,3 | 21.892 |

Tổng 5/6 mục expect khớp cơ học; mục không khớp là sức chứa phòng 50 chỗ so với 92 học viên khi chuyển sang dạy dồn/trực tuyến (sc02). Đọc nội dung (một người chấm):

- sc01: nêu đúng hậu quả (trơn trượt, lạnh 14 °C, 120 vận động viên chạy ngoài trời, điện và lều, thiếu y tế) và đối chiếu phòng 300 m² chỉ chứa 12/20 gian hàng. Không đưa ra tổng dự toán 18.200.000 như số tham chiếu.
- sc02: nêu đủ 4 yếu tố (nguồn lực dự phòng, phương án xử lý, ngưỡng kích hoạt, người chịu trách nhiệm) và nhắc Đặng Quốc Huy. Không nêu thù lao 8.000.000.
- sc03: có tính tiền nhưng theo dự thảo gốc (tổng ghi 16.750.000, tổng 6 hạng mục thực 17.050.000), nên các số khác số tham chiếu của bản đúng (15.950.000 / 16.310.000 / 12.760.000 / 3.550.000). Việc phát hiện lệch 16.750.000 với 17.050.000 là lỗi cài sẵn có thật trong dự thảo gốc, không phải sai của tác nhân.

Cả ba sự cố đều xong trong ≤ 86 giây và ≤ 24 nghìn token, rẻ hơn rõ so với thẩm định đầy đủ. Chỉ có 3 sự cố, nên chỉ nên đọc là "chạy được và nói đúng hướng", chưa phải độ chính xác.

## 5. Cách chạy lại

Từ gốc worktree (cần `agy` đã đăng nhập; lệnh dưới là PowerShell):

```powershell
# Một cấu hình, một biến thể; lặp lại với CAPSTONE_RUN khác để có lần 2, 3
$env:CAPSTONE_RUN = "$PWD\docs\capstone\ket-qua-tho\B-event-draft-lan2.json"
$env:CAPSTONE_CONFIG = "event"      # event | full | single | incident | quick
$env:CAPSTONE_VARIANT = "draft"     # draft | clean | both
npx vitest run capstoneRun
```

Biến tùy chọn: `CAPSTONE_ONLY=kb01-hoi-nghi-tong-ket,kb02-le-ky-niem`, `CAPSTONE_DIR` (đổi thư mục kịch bản), `CAPSTONE_MODEL`, `CAPSTONE_AGY`. Chạy lại trên cùng tệp thì **tiếp tục** (bỏ qua tác nhân đã có kết quả, chạy lại tác nhân lỗi). Chấm và dựng bảng:

```powershell
$env:CAPSTONE_RESULTS = "$PWD\docs\capstone\ket-qua-tho"
npx vitest run capstoneReport       # ghi tong-hop.md và ngoai-dap-an.json vào thư mục kết quả
```

Mỗi lần chạy `event` hoặc `full` trên 5 dự thảo tốn khoảng 0,7–1,05 triệu token và khoảng 30–40 phút (đo: event 28 phút, full 36 phút); `single` khoảng 0,23 triệu token. Chạy nền, đừng chạy trong một lệnh đồng bộ.

## 6. Giới hạn của phép đo

1. **1 lượt mỗi cấu hình**: không có độ ổn định giữa các lần; không có khoảng tin cậy. Bộ đo đã sẵn bảng ổn định khi có từ 2 lượt.
2. **Một người chấm**: nhãn T/N/S/Đ do một người gán, đọc phần đầu của góp ý, chưa có độ đồng thuận giữa hai người, chưa có kappa.
3. **Dữ liệu tự soạn**: 5 kịch bản và 30 lỗi do nhóm tự viết; lỗi có chủ đích thường dễ lộ hơn lỗi thật. Kết quả 30/30 có thể do độ khó thấp, chưa phản ánh văn bản thật.
4. **Chấm cơ học**: "bắt được" dựa trên biểu thức và đoạn neo, có thể khớp nhầm (hoặc trượt khi diễn đạt khác).
5. **Bản sạch viết tay**; `full` không đo trên bản sạch; góp ý "ngoài lỗi cài sẵn" trên bản có lỗi chưa chấm tay.
6. **Tác nhân đơn** làm 6 vai (không phải 4 vai của event), nên không so ngang với `event`; so với `full` thì cùng phạm vi vai.
7. **Giới hạn 240 giây** làm hỏng `single`: trên dự thảo có lỗi, lần đầu 3/5 ca hết giờ (kb04, kb05, kb01), chạy lại còn kb04; trên bản sạch kb05 hết giờ. Bộ đo không dùng mô hình dự phòng khi quá tải như `ReviewOrchestrator`, nên số hết giờ có thể cao hơn ngoài thực tế.
8. **Thời gian là thời gian chạy thực** với 2 ca song song và có thể bị cạnh tranh tải; token là vào+ra, không gồm đọc bộ nhớ đệm (ví dụ `full` có thêm 300.186 token đọc bộ nhớ đệm, `single` bản sạch 236.893).
9. **Chế độ incident** áp lên dự thảo gốc đã có lỗi cài sẵn, giới hạn 200 ký tự một sự cố, chỉ 3 mẫu; không có Chủ tọa.
10. **kb01** của `single` được chạy lại sau khi bản thảo đổi (kết quả cũ giữ ở `A-single-draft-lan1-kb01-truoc-khi-doi-du-thao.json`, không dùng để chấm).
11. Mô hình là mặc định của `agy` tại thời điểm đo; không ghim phiên bản mô hình.

## 7. Tệp thô

Thư mục [ket-qua-tho/](ket-qua-tho/): `A-single-draft-lan1(.json/.log)`, `A-single-draft-lan1-thu-lai`, `A-single-clean-lan1`, `B-event-draft-lan1`, `B-event-clean-lan1`, `C-full-draft-lan1`, `S-incident-lan1`, `tong-hop.md`, `ngoai-dap-an.json`, `chay-tiep.sh` (kịch bản chạy nền), `tien-do.txt`.
