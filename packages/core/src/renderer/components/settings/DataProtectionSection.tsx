import { useEffect, useState } from 'react'
import type { StorageSecurityStatus } from '@ehub/shared/types'
import { useAppStore } from '../../stores/useAppStore'
import { OutlineButton, PageSection, PrimaryButton, SettingRow } from '../ui/controls'
import { SelectRow, StatusText } from './parts'

const RETENTION_OPTIONS: { value: number; label: string }[] = [
  { value: 30, label: '30 ngày' },
  { value: 90, label: '90 ngày (mặc định)' },
  { value: 180, label: '180 ngày' },
  { value: 365, label: '1 năm' },
  { value: 0, label: 'Giữ vĩnh viễn' }
]

export function DataProtectionSection({ id }: { id: string }): React.JSX.Element {
  const { settings, updateSettings, conversations } = useAppStore()
  const [status, setStatus] = useState<StorageSecurityStatus | null>(null)
  const [confirmingWipe, setConfirmingWipe] = useState(false)
  const [wiping, setWiping] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [notice, setNotice] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null)

  useEffect(() => {
    void window.googleAI
      .getSecurityStatus()
      .then(setStatus)
      .catch(() => setStatus(null))
  }, [])

  const retention = settings.historyRetentionDays ?? 90

  const handleWipe = async (): Promise<void> => {
    setWiping(true)
    setNotice(null)
    try {
      const count = await window.googleAI.clearAllHistory()
      useAppStore.setState({ conversations: [], activeConversationId: null })
      setNotice({ kind: 'ok', text: `Đã xoá ${count} hội thoại đã lưu trên máy này.` })
    } catch (err) {
      setNotice({
        kind: 'error',
        text: `Không xoá được lịch sử: ${err instanceof Error ? err.message : String(err)}`
      })
    } finally {
      setWiping(false)
      setConfirmingWipe(false)
    }
  }

  const handleExportAudit = async (): Promise<void> => {
    setExporting(true)
    setNotice(null)
    try {
      const res = await window.googleAI.exportAuditLogXlsx()
      if (res) {
        setNotice({
          kind: 'ok',
          text:
            `Đã xuất ${res.rows} dòng nhật ký ra ${res.path}` +
            (res.unreadable ? ` (${res.unreadable} dòng không giải mã được)` : '')
        })
      }
    } catch (err) {
      setNotice({
        kind: 'error',
        text: `Không xuất được nhật ký: ${err instanceof Error ? err.message : String(err)}`
      })
    } finally {
      setExporting(false)
    }
  }

  return (
    <PageSection
      id={id}
      title="Bảo vệ dữ liệu"
      description="Tệp đính kèm có dấu độ mật (MẬT, TỐI MẬT, TUYỆT MẬT) bị chặn, không gửi tới AI."
    >
      {status?.writesBlocked && (
        <p role="alert" className="mb-2 text-[13px] text-warn">
          {status.loadError ??
            'Không đọc được tệp lịch sử. Ứng dụng tạm không ghi để tránh mất dữ liệu.'}
        </p>
      )}
      <div>
        <SettingRow
          title="Mã hoá lịch sử hội thoại"
          description="Mã hoá bằng tài khoản Windows của bạn (DPAPI)."
        >
          {status && (
            <StatusText tone={status.encrypted ? 'ok' : 'warn'}>
              {status.encrypted ? 'Đã mã hoá' : 'Chưa mã hoá'}
            </StatusText>
          )}
        </SettingRow>
        <SelectRow
          id="history-retention"
          title="Thời gian lưu lịch sử hội thoại"
          description={
            <>
              Hội thoại không cập nhật quá thời hạn tự xoá khi khởi động ứng dụng, trừ hội thoại đã ghim.
              {status && status.prunedOnStartup > 0
                ? ` Lần khởi động này đã xoá ${status.prunedOnStartup} hội thoại quá hạn.`
                : ''}
            </>
          }
          value={retention}
          options={RETENTION_OPTIONS}
          onChange={(v) => void updateSettings({ historyRetentionDays: Number(v) })}
        />
        <SettingRow
          title="Nhật ký hoạt động"
          description="Ghi mọi yêu cầu, bước công cụ, tệp AI ghi và thao tác điều khiển máy tính. Không lưu toàn văn tài liệu."
        >
          <OutlineButton onClick={() => void handleExportAudit()} disabled={exporting}>
            {exporting ? 'Đang xuất…' : 'Xuất Excel'}
          </OutlineButton>
        </SettingRow>
        <SettingRow
          title="Xoá toàn bộ lịch sử hội thoại"
          description="Tệp văn bản đã xuất và nhật ký hoạt động vẫn được giữ."
        >
          <OutlineButton
            aria-expanded={confirmingWipe}
            disabled={confirmingWipe}
            onClick={() => {
              setNotice(null)
              setConfirmingWipe(true)
            }}
            className="!text-danger"
          >
            Xoá lịch sử
          </OutlineButton>
        </SettingRow>
      </div>

      {confirmingWipe && (
        <div
          role="alertdialog"
          aria-labelledby="wipe-confirm-title"
          aria-describedby="wipe-confirm-text"
          onKeyDown={(e) => {
            if (e.key === 'Escape' && !wiping) setConfirmingWipe(false)
          }}
          className="rounded-md bg-danger-soft p-4"
        >
          <div id="wipe-confirm-title" className="text-[13px] font-medium text-ink">
            Xoá vĩnh viễn {conversations.length} hội thoại đã lưu?
          </div>
          <p id="wipe-confirm-text" className="mt-1 text-[12px] text-ink">
            Lịch sử trò chuyện trên máy này sẽ mất hẳn, không khôi phục được.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <PrimaryButton onClick={() => void handleWipe()} disabled={wiping}>
              {wiping ? 'Đang xoá…' : 'Xoá vĩnh viễn'}
            </PrimaryButton>
            <OutlineButton autoFocus onClick={() => setConfirmingWipe(false)} disabled={wiping}>
              Huỷ
            </OutlineButton>
          </div>
        </div>
      )}

      {notice && (
        <p
          role="status"
          className={`mt-2 text-[12px] [overflow-wrap:anywhere] ${notice.kind === 'ok' ? 'text-ok' : 'text-danger'}`}
        >
          {notice.text}
        </p>
      )}
    </PageSection>
  )
}
