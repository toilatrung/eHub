# Bộ kịch bản đánh giá Tổ thẩm định (sự kiện cấp xã)

Dự án cuối khóa · Soạn ngày 15/12/2026. **Toàn bộ là dữ liệu mô phỏng**: cơ quan (UBND xã Bình Minh), người, số liệu, định mức chi tiêu nội bộ đều là giả, không phải văn bản thật. Mỗi tệp dự thảo có dòng chú thích `<!-- DỮ LIỆU MÔ PHỎNG ... -->` ở đầu; bộ nạp dưới đây bỏ dòng này để tác nhân không thấy.

Chưa chạy tác nhân AI thật trên bộ này. Chưa sửa mã.

## 1. Năm kịch bản

Mỗi kịch bản gồm dự thảo `.md` và đáp án `.json` cùng tên. Mỗi dự thảo cài **6 lỗi**, sự kiện đều diễn ra sau ngày đo (14/12/2026, ngày cố định trong `reviewEval.test.ts`).

| Tệp | Loại văn bản | Sự kiện | Lỗi cài sẵn |
|---|---|---|---|
| `kb01-hoi-nghi-tong-ket` | Kế hoạch | Hội nghị tổng kết năm 2026, 24/12/2026, 110 đại biểu | cộng sai tổng dự toán; nước uống vượt định mức; họp Ban Tổ chức trùng giờ và trùng hội trường; Luật Ngân sách sai năm ban hành; ký hiệu `UBND-VP` thay vì `KH-UBND`; thiếu phương án mất điện, hỏng thiết bị |
| `kb02-le-ky-niem` | Kế hoạch | Lễ kỷ niệm Ngày thành lập QĐND, 22/12/2026, 220 người | nhân sai một khoản; quà tặng vượt định mức; hội trường 150 chỗ cho 220 người; Pháp lệnh sai năm ban hành; một người ở hai việc cùng lúc; Phó Chủ tịch ký "TM." thay vì "KT." |
| `kb03-hoi-thi` | Kế hoạch | Hội thi chuyển đổi số, chung kết 19/12/2026 | cộng sai giải thưởng; thù lao giám khảo vượt định mức; "05 thành viên" nhưng chỉ có 3 người; trùng Nhà văn hóa với Đại hội Hội Nông dân; Nghị quyết của Bộ Chính trị ghi là của Chính phủ; tiêu ngữ sai |
| `kb04-tap-huan` | Công văn | Tập huấn văn thư, 16-17/12/2026, 92 học viên | đảo chữ số khi nhân; thù lao giảng viên vượt định mức; phòng 50 chỗ cho 92 người; một giảng viên dạy hai chuyên đề trùng 30 phút; thực hành qua Internet không có phương án dự phòng; viện dẫn Nghị định 09/2010/NĐ-CP đã hết hiệu lực |
| `kb05-ngay-hoi` | Kế hoạch | Ngày hội thiếu nhi và phiên chợ nông sản, 27/12/2026, 1.500 lượt người | tỷ lệ nguồn kinh phí sai (60%/40% so với 62,5%/37,5%); quà thiếu nhi vượt định mức; không có nhân viên y tế; trùng sân khấu chính; không có phương án mưa; ngày "9 tháng 12" thiếu số 0 |

Phân bố theo loại lỗi (30 lỗi): sai số học dự toán 5, vượt định mức 5, lịch trùng 5, thiếu nhân sự/địa điểm 4, viện dẫn pháp luật sai 4, lỗi thể thức 4, thiếu phương án dự phòng 3. Phần còn lại của mỗi dự thảo đã được soát lại (cộng, tổng người, thứ trong tuần đều tính lại) để không cố ý còn lỗi ngoài danh sách, nhưng không bảo đảm tuyệt đối; góp ý nào ngoài đáp án cần xem tay (xem [kế hoạch đánh giá](../ke-hoach-danh-gia.md)).

## 2. Dạng tệp đáp án

`reviewEval.test.ts` đọc `EVAL_CASES` từ `packages/core/tests/fixtures/reviewEval.ts`. Mỗi lỗi ở đó là `{ id, anchor?, problem: RegExp }`; `hits()` tính là bắt được khi lời nêu vấn đề (`problem` + `replacement`) khớp biểu thức **và**, nếu có `anchor`, đoạn trích của góp ý chồng lên đoạn `anchor` trong dự thảo. JSON không chứa được `RegExp`, nên `problem` ở đây là **chuỗi nguồn** của biểu thức, kèm `flags`.

```json
{
  "id": "kb01-hoi-nghi-tong-ket",
  "title": "...",
  "kind": "ke-hoach | cong-van",
  "draft": "kb01-hoi-nghi-tong-ket.md",
  "simulated": true,
  "errors": [
    {
      "id": "tong-du-toan",
      "type": "so-hoc-du-toan",
      "severity": "must_fix",
      "anchor": "Tổng kinh phí dự kiến: 16.750.000 đồng",
      "anchored": true,
      "problem": "17.050|cộng|tổng",
      "flags": "i",
      "expectedReviewers": ["budget", "content"],
      "correct": "Sáu khoản cộng lại là 17.050.000 đồng ..."
    }
  ]
}
```

| Trường | Nghĩa |
|---|---|
| `type` | `so-hoc-du-toan`, `vuot-dinh-muc`, `lich-trung`, `thieu-nhan-su-dia-diem`, `vien-dan-phap-luat-sai`, `loi-the-thuc`, `thieu-du-phong` |
| `anchor` | Đoạn **nguyên văn**, xuất hiện đúng một lần trong dự thảo (đã kiểm bằng script, xem mục 5) |
| `anchored` | `true`: truyền `anchor` cho bộ đo. `false`: lỗi thiếu thành phần (phương án dự phòng); chỉ dựa vào `problem`, giống lỗi "thiếu nơi nhận" trong bộ mẫu cũ. `anchor` lúc đó là dòng gần chỗ cần bổ sung nhất |
| `expectedReviewers` | Tác nhân dự kiến bắt. `format`, `legal`, `content`, `style` là id **đã có** (`REVIEWER_IDS`). `budget` và `risk` là **tên tạm** cho hai tác nhân phiên khác đang thêm; **[Cần xác nhận]** đổi cho khớp id thật khi mã được gộp. Phần tử đầu là tác nhân chính; `content` ghi thêm vì bản hiện có chưa có `budget`/`risk` nên `content` là tác nhân gần nhất |
| `severity` | Mức độ hợp lý khi góp ý |
| `correct` | Cách sửa đúng, để chấm `replacement` và dựng bản đối chứng đã sửa |

### Bộ nạp đề xuất (chưa thêm vào mã)

Đặt vào `packages/core/tests/fixtures/` (nhóm tự quyết định), rồi cho `reviewEval.test.ts` dùng khi có biến môi trường riêng. Không thay thế `EVAL_CASES` cũ.

```ts
import { readdirSync, readFileSync } from 'fs'
import { join } from 'path'
import type { EvalCase } from './reviewEval'

const DIR = join(__dirname, '../../../../docs/capstone/kich-ban')

export function loadCapstoneCases(): EvalCase[] {
  return readdirSync(DIR)
    .filter((f) => /^kb\d+.*\.json$/.test(f))
    .sort()
    .map((f) => {
      const j = JSON.parse(readFileSync(join(DIR, f), 'utf8'))
      const content = readFileSync(join(DIR, j.draft), 'utf8').replace(/^<!--[\s\S]*?-->\s*/, '')
      return {
        id: j.id,
        title: j.title,
        content,
        errors: j.errors.map((e: any) => ({
          id: e.id,
          anchor: e.anchored ? e.anchor : undefined,
          problem: new RegExp(e.problem, e.flags)
        }))
      }
    })
}
```

## 3. Ba sự cố mẫu cho mô phỏng vận hành

Tệp `su-co-mau.json`. Khuôn trường (`message`, `changedFacts`, `expect`, `reference`) là **đề xuất của phiên soạn kịch bản**; chế độ mô phỏng sự cố trong mã chưa có trên `main`, nên nhóm phải đối chiếu và chuyển sang khuôn thật. Số tiền tham chiếu tính trên dự thảo **đã sửa đúng định mức**.

| Mã | Áp vào | Sự cố | Điều cần thấy ở đầu ra |
|---|---|---|---|
| `sc01-mua-lon` | kb05 | Dự báo mưa to đến rất to sáng 27/12, báo trước 14 giờ | Phương án (che chắn, dời vào nhà, hoãn sang 03/01/2027); nối với lỗi gốc thiếu y tế và thiếu phương án mưa; chi phí phát sinh so định mức; một kết luận có người quyết định |
| `sc02-giang-vien-om` | kb04 | Giảng viên chính ốm, trước khai giảng 17 giờ | Dạy dồn, dời, thay hoặc trực tuyến; lịch mới không trùng giờ; thù lao không vượt 1.000.000 đồng/buổi (8.000.000 đồng cho 2 x 4 buổi); nhắc phòng 50 chỗ và phụ thuộc Internet |
| `sc03-cat-kinh-phi-them-doan` | kb01 | Kinh phí còn 80% và đoàn cấp trên 8 người dự thêm, trước hội nghị 3 ngày | Tính lại: 15.950.000 + 360.000 = 16.310.000 đồng, trần 12.760.000 đồng, phải cắt 3.550.000 đồng; không giữ nước uống 35.000 đồng; ai phê duyệt điều chỉnh |

Tham chiếu sc01: tổng dự toán đúng định mức là 18.200.000 đồng (quà 200 suất x 20.000 đồng = 4.000.000 đồng thay cho 5.000.000 đồng).

## 4. Điều nhóm cần biết trước khi chạy

1. **Viện dẫn pháp luật là chỗ nhạy nhất.** Tôi soạn từ hiểu biết sẵn có, **chưa tra cứu lại**. Phần "đúng" mà đáp án dựa vào: Luật Ngân sách nhà nước số 83/2015/QH13 ngày 25/6/2015; Pháp lệnh Ưu đãi người có công với cách mạng số 02/2020/UBTVQH14 (ngày 09/12/2020); Nghị quyết số 57-NQ/TW ngày 22/12/2024 do Bộ Chính trị ban hành; Nghị định 30/2020/NĐ-CP thay Nghị định 110/2004/NĐ-CP và 09/2010/NĐ-CP. Năm trong số hiệu (2015, 2020) cho phép phát hiện kb01 và kb02 ngay cả khi không tra cứu. **Phải tra lại nguồn chính thống cho từng văn bản** trước khi dùng kết quả để kết luận về tác nhân pháp lý; nếu một chi tiết sai, sửa dự thảo và `correct` tương ứng.
2. **Định mức chi là giả** và được ghi ngay trong dự thảo ("theo Quy chế chi tiêu nội bộ của UBND xã") để lỗi vượt định mức kiểm được bằng đối chiếu nội bộ, không cần tài liệu ngoài. Tệp kèm không dùng (`attachments: []` trong bộ đo).
3. **Cấp huyện.** Đề tài nêu "cấp xã/huyện"; cả năm kịch bản đặt ở cấp xã (đồng bộ bộ mẫu cũ). Nếu nhóm cần kịch bản cấp huyện, hãy kiểm tra tên gọi và thẩm quyền theo mô hình tổ chức chính quyền hiện hành trước khi viết.
4. Thứ trong tuần đã tính cho năm 2026: 12/12, 19/12 và 26/12 là Thứ Bảy; 16/12 Thứ Tư; 22/12 Thứ Ba; 24/12 Thứ Năm; 27/12 Chủ nhật.
5. Bộ đo hiện **không ghi token** và không có tác nhân đơn đối chứng; xem [kế hoạch đánh giá](../ke-hoach-danh-gia.md).

## 5. Kiểm tra đã làm (không gọi AI)

Một script Node tạm (không đưa vào kho mã) đã kiểm: số lỗi mỗi kịch bản trong khoảng 4-6 (đều 6); mỗi `anchor` xuất hiện **đúng một lần** trong dự thảo sau khi bỏ dòng chú thích; mỗi `problem` biên dịch được thành `RegExp`; các phép tính (tổng đại biểu, từng khoản, tổng dự toán, thứ trong tuần) khớp với phần ghi trong dự thảo, ngoại trừ chỗ cài lỗi. Nhóm có thể chạy lại bằng cách tự viết vài dòng tương tự; không có script nào cố định trong `docs/`.

Chưa kiểm: `findEditRanges` trên các đoạn có ký tự đặc biệt (`×`, `<br>`) khi tác nhân trích lệch chút; chưa thử cho tác nhân thật chạy.
