import { useState, type ReactNode } from 'react'
import type { AgencyRulesProfile, WritingTone } from '@ehub/shared/types'
import { formatAgencyProfileSummary } from '@ehub/shared/agencyProfile'
import { Field, OutlineButton, PageSection, SettingRow, Switch } from '../ui/controls'

const TONE_OPTIONS: { id: WritingTone; title: string; desc: string }[] = [
  {
    id: 'formal_admin',
    title: 'Hành chính công vụ chuẩn',
    desc: 'Trang trọng, đúng văn phong cơ quan nhà nước theo Nghị định 30.'
  },
  {
    id: 'concise_executive',
    title: 'Ngắn gọn cho lãnh đạo duyệt',
    desc: 'Súc tích, chia đầu mục rõ ràng, đi thẳng vào đề xuất và phương án.'
  },
  {
    id: 'detailed_legal',
    title: 'Chuyên sâu căn cứ pháp lý',
    desc: 'Phân tích kỹ điều khoản, trích dẫn rõ văn bản quy phạm pháp luật.'
  }
]

type KeysOf<V> = { [K in keyof AgencyRulesProfile]: AgencyRulesProfile[K] extends V ? K : never }[keyof AgencyRulesProfile]
type TextKey = Exclude<KeysOf<string>, 'writingTone'>
type FlagKey = KeysOf<boolean>

interface AgencyFormProps {
  form: AgencyRulesProfile
  updateField: <K extends keyof AgencyRulesProfile>(key: K, value: AgencyRulesProfile[K]) => void
  /** Có ô đang mang giá trị lấy từ tài khoản eHub ID. */
  fromEhubId: boolean
}

export function AgencyForm({ form, updateField, fromEhubId }: AgencyFormProps): React.JSX.Element {
  const [showPreview, setShowPreview] = useState(false)

  const text = (key: TextKey, label: string, placeholder?: string, hint?: ReactNode): React.JSX.Element => (
    <Field label={label} hint={hint}>
      <input
        type="text"
        value={form[key]}
        onChange={(e) => updateField(key, e.target.value)}
        placeholder={placeholder}
        className="pane-input"
      />
    </Field>
  )

  /** Cả dòng bấm được, không chỉ công tắc. */
  const flag = (key: FlagKey, title: string, description: string): React.JSX.Element => (
    <label className="block cursor-pointer border-t border-line first:border-t-0">
      <SettingRow title={title} description={description}>
        <Switch label={title} checked={form[key]} onChange={(v) => updateField(key, v)} />
      </SettingRow>
    </label>
  )

  return (
    <div className="@container min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto max-w-[960px] px-4 pb-12 pt-4 @xl:px-8">
        <div className="pb-4">
          {flag('enabled', 'Áp dụng quy tắc của đơn vị', 'Khi tắt, các quy tắc bên dưới không được gửi cho AI.')}
        </div>

        <PageSection
          title="Cơ quan và cán bộ soạn thảo"
          description={fromEhubId ? 'Lấy từ tài khoản eHub ID' : undefined}
        >
          <div className="grid grid-cols-1 gap-4 @xl:grid-cols-2">
            {text('parentAgency', 'Cơ quan chủ quản cấp trên', 'VD: ỦY BAN NHÂN DÂN TỈNH THANH HÓA')}
            {text('agencyName', 'Tên cơ quan, đơn vị ban hành', 'VD: ỦY BAN NHÂN DÂN XÃ THIỆU TOÁN')}
            {text('departmentName', 'Phòng, bộ phận chuyên môn', 'VD: Phòng Văn hóa – Xã hội')}
            {text('locationName', 'Địa danh ghi trên văn bản', 'VD: Thiệu Toán')}
            {text(
              'defaultSignerRole',
              'Chức vụ người ký mặc định',
              'VD: CHỦ TỊCH',
              'Ký thay thì ghi KT. CHỦ TỊCH / PHÓ CHỦ TỊCH'
            )}
            {text('defaultSignerName', 'Họ tên người ký', undefined, 'Để trống nếu muốn điền sau trên bản in')}
            {text('staffName', 'Họ tên cán bộ sử dụng', 'VD: Nguyễn Văn A')}
            {text('staffRole', 'Chức danh, vị trí công tác', 'VD: Công chức Văn hóa – Xã hội')}
          </div>
        </PageSection>

        <PageSection title="Thể thức và văn phong">
          <div className="-mt-3">
            {flag(
              'enforceDecree30',
              'Tuân thủ thể thức Nghị định 30/2020/NĐ-CP về công tác văn thư',
              'Khổ A4, phông Times New Roman 13–14pt, lề 20/20/30/15mm, Quốc hiệu – Tiêu ngữ, số ký hiệu, nơi nhận chuẩn.'
            )}
            {flag(
              'supportPartyDocs',
              'Áp dụng thể thức văn bản Đảng (Hướng dẫn 36-HD/VPTW) khi soạn hồ sơ Đảng',
              'Dùng đúng tiêu đề “ĐẢNG CỘNG SẢN VIỆT NAM” cho bản kiểm điểm, tờ trình Chi bộ, Đảng ủy.'
            )}
          </div>

          <fieldset className="mt-4">
            <legend className="mb-1 text-[13px] text-ink">Cách diễn đạt</legend>
            <div className="grid grid-cols-1 gap-x-6 @3xl:grid-cols-3">
              {TONE_OPTIONS.map((opt) => (
                <label key={opt.id} className="flex cursor-pointer items-start gap-3 py-2">
                  <input
                    type="radio"
                    name="writingTone"
                    value={opt.id}
                    checked={form.writingTone === opt.id}
                    onChange={() => updateField('writingTone', opt.id)}
                    className="choice mt-0.5"
                  />
                  <span className="min-w-0">
                    <span className="block text-[13px] text-ink">{opt.title}</span>
                    <span className="mt-0.5 block text-[12px] leading-snug text-muted">{opt.desc}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>

          <div className="mt-4">
            {text(
              'commonLegalRefs',
              'Căn cứ pháp lý đơn vị thường viện dẫn',
              'VD: Nghị định 30/2020/NĐ-CP, Luật Tổ chức chính quyền địa phương, Nghị định 33/2023/NĐ-CP'
            )}
          </div>
        </PageSection>

        <PageSection title="Kiểm soát và an toàn nghiệp vụ">
          <div className="-mt-3">
            {flag(
              'verifyLegalStatus',
              'Luôn kiểm tra hiệu lực văn bản pháp luật trước khi viện dẫn',
              'Tránh dẫn nhầm văn bản đã hết hiệu lực hoặc đã bị sửa đổi, bổ sung.'
            )}
            {flag(
              'noFabricatedData',
              'Không tự bịa số liệu, mốc ngày hay tên người khi hồ sơ còn thiếu',
              'Khi thiếu thông tin từ hồ sơ gốc, AI phải đánh dấu rõ và yêu cầu cán bộ bổ sung.'
            )}
            {flag(
              'askBeforeCritical',
              'Bắt buộc hỏi xác nhận trước khi gửi văn bản, xóa tệp hoặc ghi đè hồ sơ',
              'Cán bộ luôn kiểm soát các thao tác quan trọng trên máy tính và hồ sơ công vụ.'
            )}
          </div>
        </PageSection>

        <PageSection title="Yêu cầu riêng của đơn vị, lãnh đạo">
          <textarea
            aria-label="Yêu cầu riêng của đơn vị, lãnh đạo"
            value={form.customRules}
            onChange={(e) => updateField('customRules', e.target.value)}
            rows={5}
            placeholder="VD: Khi lập bảng tổng hợp giáo dục luôn tách riêng 3 cấp (Mầm non, Tiểu học, THCS); ưu tiên dùng cụm từ “báo cáo đồng chí Chủ tịch” trong tờ trình nội bộ"
            className="pane-input block"
          />
        </PageSection>

        <PageSection
          title="Quy tắc gửi cho AI"
          description="Khi lưu, cấu hình áp dụng cho mọi cuộc hội thoại và được ghi vào tệp quy tắc toàn cục."
          actions={
            <OutlineButton
              aria-expanded={showPreview}
              aria-controls="agency-rules-preview"
              onClick={() => setShowPreview((v) => !v)}
            >
              {showPreview ? 'Ẩn bản xem trước' : 'Xem trước'}
            </OutlineButton>
          }
        >
          <div id="agency-rules-preview">
            {showPreview && (
              <pre className="whitespace-pre-wrap break-words rounded-md border border-line-strong bg-surface p-4 font-mono text-[12px] leading-relaxed text-ink">
                {formatAgencyProfileSummary(form) || '(Bộ quy tắc đang tạm tắt)'}
              </pre>
            )}
          </div>
        </PageSection>
      </div>
    </div>
  )
}
