import { AlertTriangle, Download, LogIn, RefreshCw } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import edition from '@ehub/edition'
import { useAppStore } from '../../stores/useAppStore'
import { useEhubIdStore } from '../../stores/useEhubIdStore'

export function OnboardingBanner(): React.JSX.Element | null {
  const { t } = useTranslation()
  const { agyStatus, checkingStatus, settings, refreshAgyStatus, startGoogleOAuth } = useAppStore()
  const { openSetup } = useAppStore()

  if (checkingStatus || !agyStatus) return null
  if (agyStatus.installed && agyStatus.authenticated) return null

  const isLight = settings.theme === 'light'

  return (
    <div
      className={`mx-4 mt-3 flex flex-wrap items-center justify-between gap-3 rounded-lg border px-4 py-3 text-[13px] ${
        isLight
          ? 'border-line-strong bg-sunken text-warn'
          : 'border-line-strong bg-sunken text-warn'
      }`}
    >
      <div className="flex items-start gap-2.5">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warn" />
        <div>
          <div className="font-semibold">
            {!agyStatus.installed
              ? t('onboarding.missingAgyTitle')
              : t(edition.requiresEhubId ? 'ehubid.aiNotReady' : 'onboarding.needLoginTitle')}
          </div>
          <div className="mt-0.5 opacity-85">
            {!agyStatus.installed
              ? t('onboarding.missingAgyDesc')
              : t(edition.requiresEhubId ? 'ehubid.aiNotReadyDesc' : 'onboarding.needLoginDesc')}
          </div>
        </div>
      </div>

      <div className="flex items-center gap-2">
        {!agyStatus.installed ? (
          <button
            onClick={openSetup}
            className="press flex items-center gap-1.5 rounded-lg bg-brand-fill px-3 py-1.5 font-medium text-white transition-colors hover:bg-brand-fill-hover"
          >
            <Download className="h-3.5 w-3.5" />
            <span>{t('setup.title')}</span>
          </button>
        ) : edition.requiresEhubId ? null : (
          <button
            onClick={() => void startGoogleOAuth()}
            className="press flex items-center gap-1.5 rounded-lg bg-brand-fill px-3 py-1.5 font-medium text-white transition-colors hover:bg-brand-fill-hover"
          >
            <LogIn className="h-3.5 w-3.5" />
            <span>Đăng nhập Google OAuth2</span>
          </button>
        )}

        <button
          onClick={() =>
            void (edition.requiresEhubId ? useEhubIdStore.getState().refresh() : refreshAgyStatus())
          }
          className={`press flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 font-medium transition-colors ${
            isLight
              ? 'border-line-strong bg-surface text-warn hover:bg-sunken'
              : 'border-line-strong bg-surface text-warn hover:bg-sunken'
          }`}
        >
          <RefreshCw className="h-3.5 w-3.5" />
          <span>{t('settings.recheck')}</span>
        </button>
      </div>
    </div>
  )
}
