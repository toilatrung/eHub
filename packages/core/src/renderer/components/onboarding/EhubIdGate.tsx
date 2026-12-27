import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { LogIn, RefreshCw } from 'lucide-react'
import edition from '@ehub/edition'
import { useAppStore } from '../../stores/useAppStore'
import { useEhubIdStore } from '../../stores/useEhubIdStore'
import { EditionMark, EditionWordmark } from '../brand/EditionMark'
import { EhubServerField } from '../settings/EhubIdSection'

/** Chưa đăng nhập (hoặc chưa được cấp dịch vụ): che ứng dụng bằng màn hình đăng nhập. */
export function EhubIdGate(): React.JSX.Element | null {
  const { t } = useTranslation()
  const server = useAppStore((s) => s.settings.ehubIdUrl ?? '')
  const { status, busy, error, refresh, login, logout } = useEhubIdStore()
  const [showServer, setShowServer] = useState(false)

  useEffect(() => {
    void refresh()
  }, [refresh, server])

  const required = Boolean(edition.requiresEhubId)
  if (required) {
    if (status?.user && status.activated) return null
  } else if (!status?.enabled || status.user) return null

  // Đã đăng nhập nhưng chưa được cấp dịch vụ.
  const inactive = required ? (status?.user ?? null) : null
  const primary =
    'press flex w-full items-center justify-center gap-2 rounded-lg bg-brand-fill px-4 py-2.5 text-[15px] font-semibold text-white hover:bg-brand-fill-hover disabled:opacity-60'

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t('ehubid.login')}
      className="fixed inset-0 z-50 flex items-center justify-center bg-canvas p-6 text-ink"
    >
      <div className="flex w-full max-w-sm flex-col items-center gap-4 rounded-lg border border-line bg-surface p-8 text-center shadow-card">
        <EditionMark size={72} />
        <EditionWordmark className="text-2xl" />
        {inactive ? (
          <>
            <p className="text-[13px] text-muted">
              {inactive.name} · {inactive.email}
            </p>
            {/* Chưa đồng bộ được (mất mạng, lỗi máy chủ) thì báo lỗi đó, không kết luận là chưa cấp. */}
            <p role="alert" className="text-[15px] font-medium">
              {error ?? t('ehubid.notActivated')}
            </p>
            <button autoFocus onClick={() => void refresh()} disabled={busy} className={primary}>
              <RefreshCw className="h-4 w-4" />
              {t('ehubid.retry')}
            </button>
            <button onClick={() => void logout()} disabled={busy} className="text-[13px] text-muted underline">
              {t('ehubid.logout')}
            </button>
          </>
        ) : (
          <>
            <p className="text-[15px] text-muted">{t('ehubid.hint')}</p>
            {error && <p className="text-[13px] text-brand">{error}</p>}
            <button autoFocus onClick={() => void login()} disabled={busy} className={primary}>
              <LogIn className="h-4 w-4" />
              {t(busy ? 'ehubid.loggingIn' : 'ehubid.login')}
            </button>
            <button onClick={() => setShowServer(!showServer)} className="text-[13px] text-muted underline">
              {t('ehubid.server')}
            </button>
            {(showServer || (required && status?.enabled === false)) && <EhubServerField />}
          </>
        )}
      </div>
    </div>
  )
}
