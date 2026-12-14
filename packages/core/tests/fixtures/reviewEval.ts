/**
 * Bộ mẫu đo tổ thẩm định: công văn đúng thể thức, mỗi bản cài vài lỗi đã biết.
 * Đơn vị, người và số liệu đều là giả.
 */

export interface PlantedError {
  id: string
  /** Đoạn trong dự thảo chứa lỗi: góp ý trích trùng lên đoạn này được tính là chạm tới. */
  anchor?: string
  /** Lời nêu vấn đề phải khớp (lỗi thiếu thành phần thì chỉ dựa vào đây). */
  problem: RegExp
}

export interface EvalCase {
  id: string
  title: string
  content: string
  errors: PlantedError[]
}

interface Parts {
  number?: string
  subject: string
  date?: string
  to?: string
  body: string[]
  signer?: string
  recipients?: string
}

function letter(p: Parts): string {
  return [
    '| | |',
    '|:---:|:---:|',
    `| **ỦY BAN NHÂN DÂN XÃ BÌNH MINH**<br>Số: ${p.number ?? '125/UBND-VP'}<br>V/v ${p.subject} | **CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM**<br>**Độc lập - Tự do - Hạnh phúc**<br>*${p.date ?? 'Bình Minh, ngày 10 tháng 12 năm 2026'}* |`,
    '',
    `Kính gửi: ${p.to ?? 'Trưởng các thôn trên địa bàn xã.'}`,
    '',
    ...p.body.flatMap((line) => [line, '']),
    '| | |',
    '|:---|:---:|',
    `| ${p.recipients ?? '**Nơi nhận:**<br>- Như trên;<br>- Chủ tịch, các PCT UBND xã;<br>- Lưu: VT, VP.'} | ${p.signer ?? '**TM. ỦY BAN NHÂN DÂN**<br>**CHỦ TỊCH**<br><br>**Nguyễn Văn An**'} |`
  ].join('\n')
}

const END = 'Ủy ban nhân dân xã yêu cầu các đơn vị nghiêm túc triển khai thực hiện./.'

export const EVAL_CASES: EvalCase[] = [
  {
    id: 'tong-so-ho',
    title: 'Rà soát hộ nghèo',
    content: letter({
      subject: 'rà soát hộ nghèo năm 2026',
      body: [
        'Toàn xã có 3 thôn: thôn Đông 120 hộ, thôn Đoài 95 hộ, thôn Nam 110 hộ, tổng cộng 315 hộ.',
        'Đề nghị các thôn gữi kết quả rà soát về Văn phòng UBND xã trước ngày 31/11/2026.',
        END
      ]
    }),
    errors: [
      { id: 'cong-sai', anchor: 'tổng cộng 315 hộ', problem: /325|cộng|tổng/i },
      { id: 'chinh-ta', anchor: 'gữi', problem: /gửi|chính tả/i },
      { id: 'ngay-khong-co', anchor: '31/11/2026', problem: /31|30 ngày|không tồn tại|không có ngày/i }
    ]
  },
  {
    id: 'sai-ngay-nghi-dinh',
    title: 'Công tác văn thư',
    content: letter({
      subject: 'chấn chỉnh công tác văn thư',
      to: 'Công chức các bộ phận chuyên môn thuộc UBND xã.',
      body: [
        'Thực hiện Nghị định số 30/2020/NĐ-CP ngày 15/3/2020 của Chính phủ về công tác văn thư, Ủy ban nhân dân xã yêu cầu:',
        '1. Văn bản trình ký phải đúng thể thức và kỷ thuật trình bày.',
        '2. Văn bản đến phải được đăng ký trong ngày tiếp nhận.',
        END
      ]
    }),
    errors: [
      { id: 'ngay-nghi-dinh', anchor: 'ngày 15/3/2020', problem: /05|5\/3|ngày ban hành/i },
      { id: 'chinh-ta', anchor: 'kỷ thuật', problem: /kỹ thuật|chính tả/i }
    ]
  },
  {
    id: 'van-ban-het-hieu-luc',
    title: 'Quản lý hồ sơ',
    content: letter({
      subject: 'lập hồ sơ công việc',
      to: 'Công chức các bộ phận chuyên môn thuộc UBND xã.',
      body: [
        'Căn cứ Nghị định số 110/2004/NĐ-CP ngày 08/4/2004 của Chính phủ về công tác văn thư, đề nghị công chức lập hồ sơ công việc được giao.',
        'Hồ sơ năm 2026 nộp lưu trữ cơ quan trước ngày 31/3/2027.',
        END
      ]
    }),
    errors: [{ id: 'het-hieu-luc', anchor: '110/2004/NĐ-CP', problem: /hết hiệu lực|thay thế|30\/2020|bãi bỏ/i }]
  },
  {
    id: 'thieu-noi-nhan',
    title: 'Vệ sinh môi trường',
    content: letter({
      subject: 'tổng vệ sinh môi trường cuối năm',
      recipients: ' ',
      body: [
        'Đề nghị các thôn tổ chức tổng vệ sinh đường làng, ngõ xóm trong hai ngày 26 và 27/12/2026.',
        'Kinh phí do thôn tự cân đối, không được huy đông đóng góp bắt buộc.',
        END
      ]
    }),
    errors: [
      { id: 'thieu-noi-nhan', problem: /nơi nhận/i },
      { id: 'chinh-ta', anchor: 'huy đông', problem: /huy động|chính tả/i }
    ]
  },
  {
    id: 'thieu-nguoi-ky',
    title: 'Phòng cháy chữa cháy',
    content: letter({
      subject: 'tăng cường phòng cháy, chữa cháy mùa hanh khô',
      signer: ' ',
      body: [
        'Đề nghị các thôn tuyên truyền trên hệ thống truyền thanh ít nhất 02 lần mỗi tuần.',
        'Thời gian thực hiện từ ngày 15/12/2026 đến hết ngày 15/11/2026.',
        END
      ]
    }),
    errors: [
      { id: 'thieu-nguoi-ky', problem: /chữ ký|người ký|người có thẩm quyền|chức vụ|quyền hạn/i },
      { id: 'khoang-thoi-gian', anchor: 'đến hết ngày 15/11/2026', problem: /trước|mâu thuẫn|vô lý|không hợp lý|kết thúc/i }
    ]
  },
  {
    id: 'ty-le-sai',
    title: 'Tiêm phòng',
    content: letter({
      subject: 'kết quả tiêm phòng đàn vật nuôi đợt 2',
      body: [
        'Tổng đàn trâu, bò của xã là 800 con, đã tiêm phòng 600 con, đạt tỷ lệ 85%.',
        'Đề nghị các thôn tiếp tục rà soát, tiêm bổ xung cho số vật nuôi còn lại trước ngày 25/12/2026.',
        END
      ]
    }),
    errors: [
      { id: 'ty-le', anchor: 'đạt tỷ lệ 85%', problem: /75|tỷ lệ|tỉ lệ/i },
      { id: 'chinh-ta', anchor: 'bổ xung', problem: /bổ sung|chính tả/i }
    ]
  },
  {
    id: 'mau-thuan-thoi-han',
    title: 'Tổng kết năm',
    content: letter({
      subject: 'chuẩn bị báo cáo tổng kết năm 2026',
      body: [
        'Các thôn gửi báo cáo tổng kết về Văn phòng UBND xã trước ngày 20/12/2026.',
        'Văn phòng UBND xã tổng hợp, trình Chủ tịch UBND xã trước ngày 18/12/2026.',
        END
      ]
    }),
    errors: [{ id: 'mau-thuan', anchor: '18/12/2026', problem: /mâu thuẫn|20\/12|trước khi|sau|vô lý|không hợp lý/i }]
  },
  {
    id: 'thieu-don-vi-thoi-han',
    title: 'Đường giao thông',
    content: letter({
      subject: 'khắc phục đoạn đường liên thôn bị sạt lở',
      to: 'Trưởng thôn Đông; công chức Địa chính - Xây dựng xã.',
      body: [
        'Đoạn đường liên thôn qua thôn Đông bị sạt lở dài khoảng 30 mét, gây mất an toàn giao thông.',
        'Yêu cầu khẩn trương khắc phục và báo cáo kết quả.',
        END
      ]
    }),
    errors: [{ id: 'thieu-phan-cong', anchor: 'khẩn trương khắc phục', problem: /thời hạn|chủ trì|đơn vị|trách nhiệm|phân công/i }]
  },
  {
    id: 'nam-luat-sai',
    title: 'Bảo vệ bí mật',
    content: letter({
      subject: 'quán triệt quy định bảo vệ bí mật nhà nước',
      to: 'Công chức các bộ phận chuyên môn thuộc UBND xã.',
      date: 'Bình Minh, ngày 10 tháng 13 năm 2026',
      body: [
        'Thực hiện Luật Bảo vệ bí mật nhà nước ngày 15 tháng 11 năm 2016, đề nghị công chức không soạn thảo tài liệu thuộc danh mục bí mật nhà nước trên máy tính có kết nối Internet.',
        END
      ]
    }),
    errors: [
      { id: 'nam-luat', anchor: 'ngày 15 tháng 11 năm 2016', problem: /2018/i },
      { id: 'thang-13', anchor: 'tháng 13', problem: /tháng|12/i }
    ]
  },
  {
    id: 'ban-sach',
    title: 'Lịch trực',
    content: letter({
      subject: 'phân công trực dịp Tết Dương lịch năm 2027',
      to: 'Công chức các bộ phận chuyên môn thuộc UBND xã.',
      body: [
        'Để bảo đảm công tác thường trực dịp Tết Dương lịch năm 2027, đề nghị các bộ phận lập danh sách công chức trực và gửi Văn phòng UBND xã trước ngày 25/12/2026.',
        'Công chức trực có mặt đúng giờ, giữ liên lạc thông suốt và báo cáo ngay lãnh đạo khi có vụ việc phát sinh.',
        END
      ]
    }),
    errors: []
  }
]
