import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useAppStore } from '../../stores/useAppStore'
import { useEhubIdStore } from '../../stores/useEhubIdStore'

const input = 'min-w-0 flex-1 rounded-lg border border-line-strong bg-surface px-3 py-1.5 text-xs text-ink'
const button =
  'press shrink-0 rounded-lg border border-line-strong px-3 py-1.5 text-xs font-medium hover:bg-sunken disabled:opacity-60'

export function EhubServerField(): React.JSX.Element {
  const { t } = useTranslation()
  const { settings, updateSettings } = useAppStore()
  const [value, setValue] = useState(settings.ehubIdUrl ?? '')

  return (
    <form
      className="w-full space-y-1 text-left"
      onSubmit={(e) => {
        e.preventDefault()
        void updateSettings({ ehubIdUrl: value.trim() })
      }}
    >
      <div className="flex gap-2">
        <input
          aria-label={t('ehubid.server')}
          className={input}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="https://id.coquan.gov.vn"
        />
        <button type="submit" className={button}>
          {t('ehubid.save')}
        </button>
      </div>
      <p className="text-[11px] text-muted">{t('ehubid.serverHint')}</p>
    </form>
  )
}

function UploadCredential(): React.JSX.Element {
  const { t } = useTranslation()
  const startGoogleOAuth = useAppStore((s) => s.startGoogleOAuth)
  const [email, setEmail] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  const upload = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault()
    setBusy(true)
    try {
      await window.googleAI.ehubIdUploadCredential(email.trim())
      setMessage(t('ehubid.uploaded'))
    } catch (error) {
      setMessage(String(error).replace(/^.*?Error: (?=[^:]*$)/, ''))
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={upload} className="space-y-2 border-t border-line pt-3">
      <div className="text-xs font-semibold">{t('ehubid.uploadTitle')}</div>
      <p className="text-[11px] text-muted">{t('ehubid.uploadHint')}</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={button} onClick={() => void startGoogleOAuth()}>
          {t('ehubid.uploadGoogle')}
        </button>
        <input
          required
          type="email"
          aria-label="Email Google"
          className={input}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="taikhoan@gmail.com"
        />
        <button type="submit" className={button} disabled={busy}>
          {t('ehubid.upload')}
        </button>
      </div>
      {message && <p className="text-xs">{message}</p>}
    </form>
  )
}

export function EhubIdSection({ cardClass }: { cardClass: string }): React.JSX.Element {
  const { t } = useTranslation()
  const { status, busy, error, logout } = useEhubIdStore()

  return (
    <section className={cardClass}>
      <h3 className="text-sm font-semibold">{t('ehubid.title')}</h3>
      <div className="mt-3 space-y-3">
        {status?.user ? (
          <div className="flex items-center justify-between gap-3 text-xs">
            <div>
              <div className="font-medium">
                {status.user.name} · {status.user.email}
              </div>
              <div className="mt-0.5 text-muted">
                {status.googleEmail
                  ? t('ehubid.google', { email: status.googleEmail })
                  : t('ehubid.noGoogle')}
              </div>
            </div>
            <button className={button} disabled={busy} onClick={() => void logout()}>
              {t('ehubid.logout')}
            </button>
          </div>
        ) : (
          <EhubServerField />
        )}
        {error && <p className="text-xs text-blue-600">{error}</p>}
        {status?.user?.isAdmin && <UploadCredential />}
      </div>
    </section>
  )
}
