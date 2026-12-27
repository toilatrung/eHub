import { Check, Download, Loader2 } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useAppStore } from '../../stores/useAppStore'
import { formatBytes, useUpdateStore } from '../../stores/useUpdateStore'

type Stage = 'app' | 'agy' | 'error'

/**
 * Tải gói tài nguyên ở lần dùng đầu (hoặc khi thiếu lõi AI):
 * 1) kiểm tra và cập nhật eGovAI, 2) cài/cập nhật lõi agy. Tự chạy, người dùng không phải cấu hình.
 */
export function ResourceSetup(): React.JSX.Element | null {
  const { t } = useTranslation()
  const { agyStatus, settings, setupRequested, setupDismissed, dismissSetup, finishSetup } = useAppStore()
  const update = useUpdateStore((s) => s.update)
  const [stage, setStage] = useState<Stage>('app')
  const [error, setError] = useState('')
  const [progress, setProgress] = useState<{ received: number; total: number } | null>(null)
  const running = useRef(false)

  const needed =
    agyStatus !== null && (setupRequested || !settings.resourcesReady || !agyStatus.installed)

  const run = useCallback(async () => {
    if (running.current) return
    running.current = true
    setError('')
    setProgress(null)
    setStage('app')
    try {
      // Lỗi kiểm tra/cập nhật ứng dụng (mất mạng, chưa có bản phát hành) không chặn bước cài lõi AI.
      try {
        const state = await window.googleAI.checkForUpdates()
        if (state?.status === 'available' && state.canInstall && !state.skipped && !state.lastInstallFailed) {
          const result = await window.googleAI.installUpdate()
          if (result?.status === 'installing') return // ứng dụng sẽ tự thoát và mở lại
        }
      } catch {
        // bỏ qua, kiểm tra lại theo lịch tự động
      }
      setStage('agy')
      const result = await window.googleAI.installAgy()
      if (!result.ok) throw new Error(result.error)
      await finishSetup()
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
      setStage('error')
    } finally {
      running.current = false
    }
  }, [finishSetup])

  useEffect(() => window.googleAI.onAgyInstallProgress(setProgress), [])

  useEffect(() => {
    if (needed && !setupDismissed) void run()
  }, [needed, setupDismissed, run])

  if (!needed || setupDismissed) return null

  const bytes = stage === 'app' ? (update?.status === 'downloading' ? update.progress : null) : progress
  const steps = [
    { label: t('setup.stepApp'), active: stage === 'app', done: stage !== 'app' },
    { label: t('setup.stepAgy'), active: stage === 'agy', done: false }
  ]

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-canvas p-6 text-ink">
      <div className="w-full max-w-md rounded-lg border border-line bg-surface p-6 text-[13px] shadow-float">
        <div className="flex items-center gap-2 text-[15px] font-semibold">
          <Download className="h-4 w-4 text-brand" />
          <span>{t('setup.title')}</span>
        </div>
        <p className="mt-2 text-faint">{t('setup.desc')}</p>

        <ul className="mt-4 space-y-2">
          {steps.map((step) => (
            <li key={step.label} className="flex items-center gap-2">
              {step.done ? (
                <Check className="h-4 w-4 text-ok" />
              ) : step.active ? (
                <Loader2 className="h-4 w-4 animate-spin text-brand" />
              ) : (
                <span className="h-4 w-4 rounded-full border border-line-strong" />
              )}
              <span>{step.label}</span>
            </li>
          ))}
        </ul>

        {stage !== 'error' && bytes && (
          <div className="mt-3 text-faint">
            {formatBytes(bytes.received)}
            {bytes.total > 0 && ` / ${formatBytes(bytes.total)}`}
          </div>
        )}
        {stage === 'error' && <p className="mt-3 break-words text-warn">{error}</p>}

        <p className="mt-4 text-[12px] text-faint">{t('setup.terms')}</p>

        <div className="mt-4 flex justify-end gap-2">
          <button onClick={dismissSetup} className="press rounded-lg px-3 py-1.5 text-faint hover:bg-sunken">
            {t('setup.later')}
          </button>
          {stage === 'error' && (
            <button
              onClick={() => void run()}
              className="press rounded-lg bg-brand-fill px-3 py-1.5 font-medium text-white hover:bg-brand-fill-hover"
            >
              {t('setup.retry')}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
