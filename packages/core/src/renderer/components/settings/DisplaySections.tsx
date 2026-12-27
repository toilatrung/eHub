import { useTranslation } from 'react-i18next'
import { useAppStore } from '../../stores/useAppStore'
import { PageSection, Segmented, SettingRow, Switch } from '../ui/controls'
import { SelectRow } from './parts'

export function AppearanceSection({ id }: { id: string }): React.JSX.Element {
  const { t } = useTranslation()
  const { settings, updateSettings } = useAppStore()
  return (
    <PageSection id={id} title={t('settings.appearanceSection')}>
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 py-3">
        <div className="text-[13px] text-ink">{t('settings.theme')}</div>
        <Segmented
          label={t('settings.theme')}
          value={settings.theme}
          options={[
            { value: 'light', label: t('settings.light') },
            { value: 'dark', label: t('settings.dark') }
          ]}
          onChange={(theme) => void updateSettings({ theme })}
        />
      </div>
    </PageSection>
  )
}

export function LanguageSection({ id }: { id: string }): React.JSX.Element {
  const { t } = useTranslation()
  const { settings, updateSettings } = useAppStore()
  return (
    <PageSection id={id} title={t('settings.languageSection')}>
      <div>
        <SelectRow
          id="setting-language"
          title={t('settings.uiLanguage')}
          value={settings.language}
          options={[
            { value: 'vi', label: 'Tiếng Việt (mặc định)' },
            { value: 'en', label: 'English' }
          ]}
          onChange={(v) => void updateSettings({ language: v as 'vi' | 'en' })}
        />
        <SettingRow title={t('settings.preferVietnamese')} description={t('settings.preferVietnameseDesc')}>
          <Switch
            label={t('settings.preferVietnamese')}
            checked={settings.preferVietnameseReplies}
            onChange={(preferVietnameseReplies) => void updateSettings({ preferVietnameseReplies })}
          />
        </SettingRow>
      </div>
    </PageSection>
  )
}
