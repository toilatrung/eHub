import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useAppStore } from '../../stores/useAppStore'
import { useEhubIdStore } from '../../stores/useEhubIdStore'
import { OutlineButton, PageSection, SettingRow } from '../ui/controls'

export function EhubServerField(): React.JSX.Element {
  const { t } = useTranslation()
  const { settings, updateSettings } = useAppStore()
  const [value, setValue] = useState(settings.ehubIdUrl ?? '')

  return (
    <form
      className="w-full max-w-md text-left text-[13px]"
      onSubmit={(e) => {
        e.preventDefault()
        void updateSettings({ ehubIdUrl: value.trim() })
      }}
    >
      <div className="flex gap-2">
        <input
          aria-label={t('ehubid.server')}
          className="pane-input min-w-0 flex-1"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="https://id.coquan.gov.vn"
        />
        <OutlineButton type="submit">{t('ehubid.save')}</OutlineButton>
      </div>
      <p className="mt-1 text-[12px] text-muted">{t('ehubid.serverHint')}</p>
    </form>
  )
}

export function EhubIdSection({ id }: { id: string }): React.JSX.Element {
  const { t } = useTranslation()
  const { status, busy, error, logout } = useEhubIdStore()

  return (
    <PageSection id={id} title={t('ehubid.title')}>
      {status?.user ? (
        <div>
          <SettingRow title={status.user.name} description={status.user.email}>
          <OutlineButton disabled={busy} onClick={() => void logout()}>
            {t('ehubid.logout')}
          </OutlineButton>
        </SettingRow>
        </div>
      ) : (
        <EhubServerField />
      )}
      {error && (
        <p role="alert" className="mt-2 text-[12px] text-danger">
          {error}
        </p>
      )}
    </PageSection>
  )
}
