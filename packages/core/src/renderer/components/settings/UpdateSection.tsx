import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { formatBytes, useUpdateStore } from '../../stores/useUpdateStore'
import { OutlineButton, PageSection, PrimaryButton, SettingRow, Switch } from '../ui/controls'
import { ReleaseNotes, useUpdateErrorText } from '../update/UpdateBanner'

/** "Phiên bản & cập nhật" block in the About page: version, manual check, auto-check toggle. */
export function UpdateSection(): React.JSX.Element {
  const { t, i18n } = useTranslation()
  const { update, check, install, setAutoCheck } = useUpdateStore()
  const errorText = useUpdateErrorText()
  const [showNotes, setShowNotes] = useState(false)

  const status = update?.status ?? 'idle'
  const busy = status === 'checking' || status === 'downloading' || status === 'verifying' || status === 'installing'
  const latest = update?.latest
  const lastChecked = update?.lastCheckedAt
    ? new Date(update.lastCheckedAt).toLocaleString(i18n.language === 'en' ? 'en-US' : 'vi-VN')
    : null

  let statusLine: React.ReactNode = null
  if (status === 'checking') {
    statusLine = t('update.status.checking')
  } else if (status === 'not-available') {
    statusLine = t('update.upToDate')
  } else if (status === 'available' && latest) {
    statusLine = t('update.availableTitle', { version: latest.version })
  } else if (status === 'downloading' && update?.progress) {
    statusLine = `${t('update.status.downloading', { version: latest?.version ?? '' })} ${formatBytes(update.progress.received)} / ${formatBytes(update.progress.total)}`
  } else if (status === 'verifying' || status === 'installing') {
    statusLine = t(`update.status.${status}`, { version: latest?.version ?? '' })
  } else if (status === 'error' && update) {
    statusLine = <span className="text-danger">{errorText(update)}</span>
  }

  return (
    <PageSection title={t('update.sectionTitle')}>
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 py-3">
        <div className="tabular min-w-0 text-[13px]">
          <div className="text-ink">
            {t('update.currentVersion')} {update?.currentVersion ?? '—'}
          </div>
          {lastChecked && (
            <div className="mt-0.5 text-[12px] text-muted">
              {t('update.lastChecked')} {lastChecked}
            </div>
          )}
          {statusLine && (
            <div role="status" className="mt-0.5 text-[12px] text-muted">
              {statusLine}
            </div>
          )}
          {update && !update.canInstall && (
            <div className="mt-0.5 text-[12px] text-muted">{t('update.devOnlyCheck')}</div>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {status === 'available' && latest && (
            <OutlineButton aria-expanded={showNotes} onClick={() => setShowNotes((v) => !v)}>
              {showNotes ? t('update.hideNotes') : t('update.viewNotes')}
            </OutlineButton>
          )}
          <OutlineButton onClick={() => void check()} disabled={busy}>
            {t('update.checkNow')}
          </OutlineButton>
          {status === 'available' &&
            latest &&
            (update?.canInstall ? (
              <PrimaryButton onClick={() => void install()}>{t('update.installNow')}</PrimaryButton>
            ) : (
              <PrimaryButton onClick={() => void window.googleAI.openExternalUrl(latest.htmlUrl)}>
                {t('update.openReleasePage')}
              </PrimaryButton>
            ))}
        </div>
      </div>

      {status === 'available' && latest && showNotes && (
        <div className="max-h-80 overflow-y-auto border-t border-line py-3">
          <ReleaseNotes markdown={latest.notes} />
        </div>
      )}

      <div className="border-t border-line">
        <SettingRow title={t('update.autoCheck')} description={t('update.autoCheckDesc')}>
          <Switch
            label={t('update.autoCheck')}
            checked={update?.autoCheck ?? true}
            onChange={(on) => void setAutoCheck(on)}
          />
        </SettingRow>
      </div>
    </PageSection>
  )
}
