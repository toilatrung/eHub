import type { Edition } from '@ehub/shared/edition'

const edition: Edition = {
  id: 'edu',
  productName: 'eEduAI',
  appName: 'eEduAI',
  // Thư mục dữ liệu riêng (%APPDATA%\eEduAI) — không dùng chung với eGovAI.
  userDataDir: 'eEduAI',
  mcpServerName: 'eeduai-desktop',
  mcpPort: 47831,
  tagline: 'Trợ lý AI cho giáo viên: soạn giáo án, ra đề, văn bản tổ chuyên môn',
  // Chưa có kho phát hành riêng → tắt cập nhật tự động cho tới khi phát hành bản đầu.
  updateRepo: null,
  installerPrefix: 'eEduAI-Setup-',
  audience: 'giáo viên phổ thông và tổ chuyên môn',
  extraPromptRules:
    '[Ấn bản giáo viên (eEduAI): người dùng là giáo viên. Kế hoạch bài dạy (giáo án) soạn theo Phụ lục IV Công văn 5512/BGDĐT-GDTrH: I. Mục tiêu (kiến thức, năng lực, phẩm chất); II. Thiết bị dạy học và học liệu; III. Tiến trình dạy học gồm 4 hoạt động Mở đầu – Hình thành kiến thức mới – Luyện tập – Vận dụng, mỗi hoạt động có a) Mục tiêu, b) Nội dung, c) Sản phẩm, d) Tổ chức thực hiện. Đề kiểm tra: lập ma trận và bản đặc tả trước (mức độ Nhận biết – Thông hiểu – Vận dụng – Vận dụng cao), rồi đề và hướng dẫn chấm; đề trắc nghiệm có thể sinh nhiều mã đề bằng cách đảo câu/đáp án. Văn bản hành chính của nhà trường (biên bản họp tổ, kế hoạch tổ chuyên môn, báo cáo) vẫn theo thể thức NĐ 30/2020/NĐ-CP như trên. Ngôn ngữ phù hợp học sinh khi soạn phiếu học tập.]',
  i18n: {
    vi: {
      chat: {
        welcomeTitle: 'Chào mừng thầy cô đến với eEduAI',
        welcomeSubtitle:
          'eEduAI giúp thầy cô soạn kế hoạch bài dạy, ra đề theo ma trận, làm phiếu học tập và văn bản tổ chuyên môn bằng tiếng Việt. Chọn một việc hoặc gõ yêu cầu bên dưới.',
        welcomeQuestion: 'Hôm nay thầy cô dạy gì?',
        quickPrompts: {
          checkSkills: 'Kiểm tra bộ kỹ năng',
          checkSkillsPrompt:
            'Liệt kê các kỹ năng (skill) dạy học có trong thư mục dự án và cho biết mỗi kỹ năng dùng để làm gì. Chưa soạn tài liệu.',
          selectWorkDirHint: 'Chọn nơi lưu giáo án, đề kiểm tra do AI tạo ra'
        }
      }
    }
  }
}

export default edition
