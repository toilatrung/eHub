import { useTranslation } from 'react-i18next'
import edition from '@ehub/edition'
import { curateModels } from '@ehub/shared/aiPresets'
import type { ExecutionMode, ReasoningEffort } from '@ehub/shared/types'
import { useAppStore } from '../../stores/useAppStore'
import { PageSection, SettingRow, Switch } from '../ui/controls'
import { SelectRow } from './parts'

/** Cách trợ lý làm việc: chế độ, hộp cát, thông báo. */
export function AssistantSection({ id }: { id: string }): React.JSX.Element {
  const { t } = useTranslation()
  const { settings, updateSettings } = useAppStore()
  return (
    <PageSection id={id} title={t('settings.agentSection')}>
      <div>
        <SelectRow
          id="setting-mode"
          title={t('settings.defaultMode')}
          value={settings.mode}
          options={[
            { value: 'default', label: t('chat.modes.default') },
            { value: 'plan', label: t('chat.modes.plan') },
            { value: 'accept-edits', label: t('chat.modes.accept-edits') }
          ]}
          onChange={(v) => void updateSettings({ mode: v as ExecutionMode })}
        />
        <SettingRow title={t('settings.sandbox')} description={t('settings.sandboxDesc')}>
          <Switch
            label={t('settings.sandbox')}
            checked={settings.useSandbox}
            onChange={(useSandbox) => void updateSettings({ useSandbox })}
          />
        </SettingRow>
        <SettingRow
          title="Báo khi hội thoại chạy nền xong"
          description="Hiện thông báo Windows khi bạn đang xem hội thoại khác hoặc cửa sổ khác."
        >
          <Switch
            label="Báo khi hội thoại chạy nền xong"
            checked={settings.notifyOnDone !== false}
            onChange={(notifyOnDone) => void updateSettings({ notifyOnDone })}
          />
        </SettingRow>
      </div>
    </PageSection>
  )
}

/** Chọn thẳng một mô hình thay cho ô Chế độ AI trong khung chat. */
export function ModelSection({ id }: { id: string }): React.JSX.Element {
  const { t } = useTranslation()
  const { settings, updateSettings, agyStatus } = useAppStore()
  const models = agyStatus?.models ?? []
  const modelIds = curateModels(models)
    .flatMap((fam) => fam.variants.map((v) => v.id))
    .concat(settings.defaultModelId ? [settings.defaultModelId] : [])
    .filter((modelId, i, arr) => arr.indexOf(modelId) === i)

  return (
    <PageSection
      id={id}
      title="Mô hình cụ thể"
      description={`${edition.productName} Autopilot đủ cho hầu hết công việc. Mô hình chọn ở đây thay cho ô Chế độ AI (Nhanh, Cân bằng, Chuyên sâu) trong khung chat.`}
    >
      <div>
        <SelectRow
          id="setting-model"
          title="Mô hình"
          value={settings.defaultModelId}
          options={[
            { value: '', label: `${edition.productName} Autopilot` },
            ...modelIds.map((modelId) => ({
              value: modelId,
              label: models.find((m) => m.id === modelId)?.name ?? modelId
            }))
          ]}
          onChange={(defaultModelId) => void updateSettings({ defaultModelId })}
        />
        <SelectRow
          id="setting-effort"
          title={t('settings.defaultEffort')}
          description="Chỉ áp dụng khi đã chọn một mô hình cụ thể."
          value={settings.effort}
          options={[
            { value: 'low', label: t('chat.effortLevels.low') },
            { value: 'medium', label: t('chat.effortLevels.medium') },
            { value: 'high', label: t('chat.effortLevels.high') },
            { value: 'xhigh', label: t('chat.effortLevels.xhigh') }
          ]}
          onChange={(v) => void updateSettings({ effort: v as ReasoningEffort })}
        />
      </div>
    </PageSection>
  )
}
