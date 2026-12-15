## Tệp kết quả đã tổng hợp

| Tệp | Cấu hình | Dữ liệu | Số kịch bản | Mô hình | Bắt đầu |
|---|---|---|---|---|---|
| A-single-clean-lan1.json | single | clean | 5 | (mặc định của agy) | 2026-12-15T17:06:02.090Z |
| A-single-draft-lan1.json | single | draft | 5 | (mặc định của agy) | 2026-12-15T15:20:35.184Z |
| B-event-clean-lan1.json | event | clean | 5 | (mặc định của agy) | 2026-12-15T16:11:14.142Z |
| B-event-draft-lan1.json | event | draft | 5 | (mặc định của agy) | 2026-12-15T15:43:49.760Z |
| C-full-draft-lan1.json | full | draft | 5 | (mặc định của agy) | 2026-12-15T16:29:06.814Z |
| S-incident-lan1.json | incident | incident | 3 | (mặc định của agy) | 2026-12-15T17:18:03.197Z |

## Tổng quan trên 5 dự thảo có lỗi cài sẵn (mức tự động, chưa duyệt tay)

| Chỉ số | single | event | full |
|---|---|---|---|
| Số lần chạy | 1 | 1 | 1 |
| Lỗi bắt được / 30 (mỗi lần) | 24 | 30 | 30 |
| Sửa tự động được (mỗi lần) | 15 | 13 | 16 |
| Tổng góp ý sau gộp (mỗi lần) | 67 | 128 | 154 |
| Góp ý ngoài lỗi cài sẵn (mỗi lần, cần chấm tay) | 39 | 73 | 96 |
| Góp ý thô / bị bỏ vì trích sai (mỗi lần) | 67/0 | 133/0 | 164/0 |
| Tác nhân lỗi / tổng lượt tác nhân (mỗi lần) | 1/5 | 0/20 | 0/30 |
| Chủ tọa lỗi (mỗi lần) | - | 0 | 0 |
| Thời gian một đợt, trung vị (giây) | 220,8 | 340,2 | 438,2 |
| Thời gian một đợt, nhỏ nhất–lớn nhất (giây) | 189,1–240,1 | 251,2–396,1 | 353,9–540,2 |
| Token cả 5 dự thảo (mỗi lần; tổng = vào + ra, không gồm đọc bộ nhớ đệm) | 232.858 (4/5 lượt có số liệu) | 703.742 | 1.050.008 |
| Số lượt `agy` mỗi dự thảo | 1 | 5 | 7 |

## Theo loại lỗi (số lần bắt / (số lỗi × số lần chạy))

| Loại lỗi | Số lỗi | single | event | full |
|---|---|---|---|---|
| so-hoc-du-toan | 5 | 4/5 | 5/5 | 5/5 |
| vuot-dinh-muc | 5 | 4/5 | 5/5 | 5/5 |
| lich-trung | 5 | 4/5 | 5/5 | 5/5 |
| vien-dan-phap-luat-sai | 4 | 3/4 | 4/4 | 4/4 |
| loi-the-thuc | 4 | 4/4 | 4/4 | 4/4 |
| thieu-du-phong | 3 | 2/3 | 3/3 | 3/3 |
| thieu-nhan-su-dia-diem | 4 | 3/4 | 4/4 | 4/4 |

## Theo kịch bản (số lần bắt / (số lỗi × số lần chạy)); lỗi bị sót ở mọi lần chạy

| Kịch bản | Số lỗi | single | event | full | Sót ở mọi lần (theo cấu hình) |
|---|---|---|---|---|---|
| kb01-hoi-nghi-tong-ket | 6 | 6/6 | 6/6 | 6/6 | single: —; event: —; full: — |
| kb02-le-ky-niem | 6 | 6/6 | 6/6 | 6/6 | single: —; event: —; full: — |
| kb03-hoi-thi | 6 | 6/6 | 6/6 | 6/6 | single: —; event: —; full: — |
| kb04-tap-huan | 6 | 0/6 | 6/6 | 6/6 | single: nuoc-uong-nhan-sai, thu-lao-giang-vien-vuot, phong-hoc-qua-nho, giang-vien-trung-gio, thieu-du-phong-mang, nghi-dinh-het-hieu-luc; event: —; full: — |
| kb05-ngay-hoi | 6 | 6/6 | 6/6 | 6/6 | single: —; event: —; full: — |

## Theo tác nhân, cấu hình event (cộng mọi lần chạy)

| Tác nhân | Lỗi trúng vai dự kiến | Lỗi ngoài vai dự kiến | Góp ý ngoài lỗi cài sẵn | Giây (trung vị) | Token trung bình/lượt |
|---|---|---|---|---|---|
| format | 4 | 0 | 10 | 117,2 | 32.867 |
| budget | 10 | 0 | 22 | 73,4 | 24.124 |
| risk | 12 | 0 | 19 | 96,5 | 25.918 |
| content | 14 | 6 | 22 | 120,9 | 29.614 |

## Theo tác nhân, cấu hình full (cộng mọi lần chạy)

| Tác nhân | Lỗi trúng vai dự kiến | Lỗi ngoài vai dự kiến | Góp ý ngoài lỗi cài sẵn | Giây (trung vị) | Token trung bình/lượt |
|---|---|---|---|---|---|
| format | 4 | 0 | 11 | 128,1 | 37.414 |
| legal | 0 | 0 | 3 | 91,4 | 35.873 |
| content | 19 | 6 | 23 | 107,2 | 28.849 |
| style | 0 | 3 | 20 | 102,3 | 27.349 |
| budget | 6 | 0 | 22 | 77,6 | 24.511 |
| risk | 12 | 0 | 17 | 75,5 | 24.760 |

## Bản đối chứng sạch (mọi góp ý đều là báo nhầm hoặc nhiễu hoặc lỗi người soạn bỏ sót; cần chấm tay N/S/T/Đ)

| Cấu hình | Lần | kb01 | kb02 | kb03 | kb04 | kb05 | Tổng góp ý | Trong đó must_fix | Góp ý thô / bỏ vì trích sai |
|---|---|---|---|---|---|---|---|---|---|
| single | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0/0 |
| event | 1 | 0 | 4 | 0 | 2 | 18 | 24 | 9 | 24/0 |

## Pháp lý, cấu hình full

| Lần | Lỗi viện dẫn bắt được / 4 | Góp ý pháp lý bị hạ “chưa kiểm chứng” (cả 5 dự thảo) |
|---|---|---|
| 1 | 4 | 3 |

## Mô phỏng sự cố (mục expect khớp cơ học bằng biểu thức và đoạn neo; ý nghĩa cần chấm tay)

| Tệp | Sự cố | Mục expect khớp / tổng | Góp ý (sau gộp) | Ngoài expect | Giây | Token | Số tham chiếu có trong chữ đầu ra |
|---|---|---|---|---|---|---|---|
| S-incident-lan1.json | sc01-mua-lon | 2/2 | 4 | 2 | 86,3 | 24.338 | 18.200.000: không; 12: có |
| S-incident-lan1.json | sc02-giang-vien-om | 1/2 | 1 | 0 | 28,2 | 16.181 | 8.000.000: không; 4: có; 92: có |
| S-incident-lan1.json | sc03-cat-kinh-phi-them-doan | 2/2 | 3 | 1 | 66,3 | 21.892 | 15.950.000: không; 360.000: không; 16.310.000: không; 12.760.000: không; 3.550.000: không |