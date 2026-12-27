import { useTranslation } from 'react-i18next'
import {
  DEFAULT_AGENT_PROTOCOL,
  DEFAULT_MAX_PARALLEL_CONVERSATIONS,
  type AgentProtocol
} from '@ehub/shared/types'
import { useAppStore } from '../../stores/useAppStore'
import { OutlineButton, PageSection, PrimaryButton, SettingRow } from '../ui/controls'
import { SelectRow, StatusText } from './parts'

const PARALLEL_OPTIONS = [1, 2, 3, 4, 6, 8].map((n) => ({ value: n, label: `${n} hội thoại` }))

export function CoreSection({ id }: { id: string }): React.JSX.Element {
  const { t } = useTranslation()
  const { agyStatus, checkingStatus, refreshAgyStatus, openSetup, settings, updateSettings } = useAppStore()
  return (
    <PageSection
      id={id}
      title={t('settings.coreSection')}
      actions={
        <>
          <OutlineButton onClick={() => void refreshAgyStatus()} disabled={checkingStatus}>
            {checkingStatus ? 'Đang kiểm tra…' : t('settings.recheck')}
          </OutlineButton>
          {!agyStatus?.installed && <PrimaryButton onClick={openSetup}>{t('setup.title')}</PrimaryButton>}
        </>
      }
    >
      <div>
        <SettingRow title={t('settings.version')}>
          <StatusText>{agyStatus?.version ?? 'Chưa có'}</StatusText>
        </SettingRow>
        <SelectRow
          id="setting-protocol"
          title="Cách kết nối với lõi AI"
          description="ACP dùng cho Tự sửa tệp: hỏi trước khi chạy lệnh, mở lại được phiên cũ và dừng nhanh. Trò chuyện và Lập kế hoạch luôn dùng Luồng cũ để chặn ghi tệp. Nếu gặp sự cố, chọn Luồng cũ rồi gửi lại."
          value={settings.agentProtocol ?? DEFAULT_AGENT_PROTOCOL}
          options={[
            { value: 'acp', label: 'ACP' },
            { value: 'stream-json', label: 'Luồng cũ (dự phòng)' }
          ]}
          onChange={(v) => void updateSettings({ agentProtocol: v as AgentProtocol })}
        />
        <SelectRow
          id="setting-parallel"
          title="Số hội thoại chạy cùng lúc"
          description="Vượt số này, hội thoại mới tự xếp hàng chờ. Chỉ áp dụng với ACP."
          value={settings.maxParallelConversations ?? DEFAULT_MAX_PARALLEL_CONVERSATIONS}
          options={PARALLEL_OPTIONS}
          onChange={(v) => void updateSettings({ maxParallelConversations: Number(v) })}
        />
      </div>
    </PageSection>
  )
}
