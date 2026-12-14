import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { LogIn } from 'lucide-react'
import { useAppStore } from '../../stores/useAppStore'
import { useEhubIdStore } from '../../stores/useEhubIdStore'
import { EditionMark, EditionWordmark } from '../brand/EditionMark'
import { EhubServerField } from '../settings/EhubIdSection'

/** Đã bật eHub ID mà chưa đăng nhập: che ứng dụng bằng màn hình đăng nhập. */
export function EhubIdGate(): React.JSX.Element | null {
  const { t } = useTranslation()
  const server = useAppStore((s) => s.settings.ehubIdUrl ?? '')
  const { status, busy, error, refresh, login } = useEhubIdStore()
  const [showServer, setShowServer] = useState(false)

  useEffect(() => {
    void refresh()
  }, [refresh, server])

  if (!status?.enabled || status.user) return null

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t('ehubid.login')}
      className="fixed inset-0 z-50 flex items-center justify-center bg-canvas p-6 text-ink"
    >
      <div className="flex w-full max-w-sm flex-col items-center gap-4 rounded-2xl border border-line bg-surface p-8 text-center shadow-card">
        <EditionMark size={72} />
        <EditionWordmark className="text-2xl" />
        <p className="text-sm text-muted">{t('ehubid.hint')}</p>
        {error && <p className="text-xs text-blue-600">{error}</p>}
        <button
          autoFocus
          onClick={() => void login()}
          disabled={busy}
          className="press flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-500 disabled:opacity-60"
        >
          <LogIn className="h-4 w-4" />
          {t(busy ? 'ehubid.loggingIn' : 'ehubid.login')}
        </button>
        <button onClick={() => setShowServer(!showServer)} className="text-xs text-muted underline">
          {t('ehubid.server')}
        </button>
        {showServer && <EhubServerField />}
      </div>
    </div>
  )
}
