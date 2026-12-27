import edition from '@ehub/edition'
import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, ChevronRight, Loader2, RotateCw, X } from 'lucide-react'
import { useAppStore } from '../../stores/useAppStore'
import { useBrowserStore } from '../../stores/useBrowserStore'
import { ActionMenu, BarButton, IconButton, OutlineButton } from '../ui/controls'

interface WebBrowserTabProps {
  isLight: boolean
  visible: boolean
}

interface ElectronWebViewElement extends HTMLElement {
  src: string
  getWebContentsId: () => number
  getURL: () => string
  canGoBack: () => boolean
  canGoForward: () => boolean
  goBack: () => void
  goForward: () => void
  reload: () => void
  stop: () => void
  loadURL: (url: string) => Promise<void>
}

const QUICK_BOOKMARKS = [
  { label: 'CSDL Văn bản pháp luật', url: 'https://vbpl.vn' },
  { label: 'Thư viện Pháp luật', url: 'https://thuvienphapluat.vn' },
  { label: 'Cổng Dịch vụ công QG', url: 'https://dichvucong.gov.vn' },
  { label: 'Google', url: 'https://www.google.com' }
]

function normalizeAddress(raw: string): string {
  const trimmed = raw.trim()
  if (!trimmed) return ''
  if (/^https?:\/\//i.test(trimmed)) return trimmed
  if (!/\s/.test(trimmed) && /^[a-z0-9-]+(\.[a-z0-9-]+)+([/?#].*)?$/i.test(trimmed)) {
    return `https://${trimmed}`
  }
  return `https://www.google.com/search?q=${encodeURIComponent(trimmed)}`
}

export function WebBrowserTab({ isLight, visible }: WebBrowserTabProps): React.JSX.Element {
  const browserUrl = useAppStore((s) => s.browserUrl)
  const setBrowserUrl = useAppStore((s) => s.setBrowserUrl)
  const browserActivity = useAppStore((s) => s.browserActivity)
  const steps = useBrowserStore((s) => s.steps)
  const control = useBrowserStore((s) => s.control)
  const controlReason = useBrowserStore((s) => s.controlReason)
  const effects = useBrowserStore((s) => s.effects)
  const requestControl = useBrowserStore((s) => s.requestControl)
  const setEffects = useBrowserStore((s) => s.setEffects)
  const clearSteps = useBrowserStore((s) => s.clearSteps)
  const timelineRef = useRef<HTMLDivElement | null>(null)

  // Dòng thời gian luôn cuộn tới bước mới nhất.
  useEffect(() => {
    const el = timelineRef.current
    if (el) el.scrollLeft = el.scrollWidth
  }, [steps.length])

  const webviewRef = useRef<ElectronWebViewElement | null>(null)
  const [addressInput, setAddressInput] = useState(browserUrl || '')
  const [currentUrl, setCurrentUrl] = useState(browserUrl || '')
  const [loading, setLoading] = useState(false)
  const [canBack, setCanBack] = useState(false)
  const [canForward, setCanForward] = useState(false)
  const [isReady, setIsReady] = useState(false)

  // Register <webview> WebContentsId with main process so AI web_* tools drive it directly.
  useEffect(() => {
    const el = webviewRef.current
    if (!el) return

    const syncNav = (): void => {
      try {
        const url = el.getURL()
        const display = url === 'about:blank' ? '' : url
        setCurrentUrl(display)
        setAddressInput(display)
        setCanBack(el.canGoBack())
        setCanForward(el.canGoForward())
      } catch {
        // webview not ready yet
      }
    }

    const onDomReady = (): void => {
      setIsReady(true)
      try {
        const id = el.getWebContentsId()
        void window.googleAI.registerInAppBrowser(id)
      } catch {
        // ignore
      }
      syncNav()
    }

    const onStartLoading = (): void => setLoading(true)
    const onStopLoading = (): void => {
      setLoading(false)
      syncNav()
    }
    const onNavigate = (): void => syncNav()

    el.addEventListener('dom-ready', onDomReady)
    el.addEventListener('did-start-loading', onStartLoading)
    el.addEventListener('did-stop-loading', onStopLoading)
    el.addEventListener('did-navigate', onNavigate)
    el.addEventListener('did-navigate-in-page', onNavigate)

    return () => {
      el.removeEventListener('dom-ready', onDomReady)
      el.removeEventListener('did-start-loading', onStartLoading)
      el.removeEventListener('did-stop-loading', onStopLoading)
      el.removeEventListener('did-navigate', onNavigate)
      el.removeEventListener('did-navigate-in-page', onNavigate)
      void window.googleAI.registerInAppBrowser(null)
    }
  }, [])

  // Navigate when store's browserUrl changes externally (e.g. user clicked a link).
  useEffect(() => {
    if (!browserUrl) return
    setAddressInput(browserUrl)
    const el = webviewRef.current
    if (el && isReady) {
      try {
        if (el.getURL() !== browserUrl) {
          void el.loadURL(browserUrl)
        }
      } catch {
        // ignore
      }
    }
  }, [browserUrl, isReady])

  const navigateTo = (raw: string): void => {
    const target = normalizeAddress(raw)
    if (!target) return
    setBrowserUrl(target)
    setAddressInput(target)
    const el = webviewRef.current
    if (el) {
      try {
        if (isReady) {
          void el.loadURL(target)
        } else {
          el.src = target
        }
      } catch {
        el.src = target
      }
    }
  }

  const handleSubmit = (e: React.FormEvent): void => {
    e.preventDefault()
    navigateTo(addressInput)
  }

  const showLanding = !currentUrl && !loading

  return (
    <div className={`${visible ? 'flex' : 'hidden'} min-h-0 flex-1 flex-col`}>
      {/* Browser Address Toolbar */}
      <div
        className={`flex shrink-0 items-center gap-1.5 border-b border-line px-2 py-1.5 ${
          isLight ? 'bg-surface' : 'bg-surface/60'
        }`}
      >
        <IconButton label="Quay lại" disabled={!canBack} onClick={() => webviewRef.current?.goBack()}>
          <ArrowLeft className="h-4 w-4" />
        </IconButton>
        <IconButton label="Tiến tới" disabled={!canForward} onClick={() => webviewRef.current?.goForward()}>
          <ArrowRight className="h-4 w-4" />
        </IconButton>
        <IconButton
          label={loading ? 'Dừng tải' : 'Tải lại'}
          onClick={() => (loading ? webviewRef.current?.stop() : webviewRef.current?.reload())}
        >
          {loading ? <X className="h-4 w-4" /> : <RotateCw className="h-4 w-4" />}
        </IconButton>

        <form onSubmit={handleSubmit} className="min-w-0 flex-1">
          <input
            type="text"
            value={addressInput}
            onChange={(e) => setAddressInput(e.target.value)}
            placeholder="Địa chỉ web hoặc từ khóa"
            aria-label="Địa chỉ trình duyệt tích hợp"
            className="pane-input"
          />
        </form>

        {control === 'ai' && (
          <BarButton onClick={() => requestControl('user')} title="AI tạm dừng thao tác để bạn tự làm trên trang này">
            Tự thao tác
          </BarButton>
        )}
        <ActionMenu
          label="Tùy chọn trình duyệt"
          items={[
            {
              label: 'Mở bằng trình duyệt ngoài',
              disabled: !currentUrl,
              onSelect: () => currentUrl && void window.googleAI.openExternalUrl(currentUrl)
            },
            {
              label: effects ? 'Tắt con trỏ AI cho chạy nhanh' : 'Hiện con trỏ AI khi thao tác',
              hint: 'Con trỏ AI, khung tô sáng và gõ từng ký tự',
              onSelect: () => setEffects(!effects)
            }
          ]}
        />
      </div>

      {browserActivity && (
        <div role="status" className="flex h-9 shrink-0 items-center gap-2 border-b border-line bg-sunken px-3 text-[13px] text-ink">
          <Loader2 className="h-4 w-4 shrink-0 animate-spin text-brand" />
          <span className="min-w-0 flex-1 truncate">
            AI {browserActivity.label.charAt(0).toLowerCase() + browserActivity.label.slice(1)}
          </span>
        </div>
      )}

      {control === 'user' && (
        <div role="status" className="flex shrink-0 items-center gap-2 border-b border-line bg-sunken py-1.5 pl-3 pr-2 text-[13px] text-ink">
          <span className="min-w-0 flex-1">
            {controlReason === 'user-input'
              ? 'Bạn vừa thao tác trên trang nên AI đã tạm dừng.'
              : 'AI đang tạm dừng để bạn tự thao tác.'}
          </span>
          <OutlineButton onClick={() => requestControl('ai')}>Để AI làm tiếp</OutlineButton>
        </div>
      )}

      {steps.length > 0 && (
        <div className="flex shrink-0 items-center gap-1 border-b border-line px-2 py-1">
          <div
            ref={timelineRef}
            className="flex min-w-0 flex-1 items-center gap-0.5 overflow-x-auto whitespace-nowrap [scrollbar-width:none]"
            aria-label="Dòng thời gian tra cứu"
          >
            {steps.map((step, i) => (
              <span key={step.id} className="inline-flex shrink-0 items-center">
                {i > 0 && <ChevronRight className="h-3 w-3 text-faint" />}
                <button
                  type="button"
                  onClick={() => navigateTo(step.url)}
                  title={`Quay lại trang này: ${step.url}`}
                  className={`press rounded-[4px] px-1.5 py-1 text-[12px] hover:bg-sunken hover:text-ink ${
                    i === steps.length - 1 ? 'text-ink' : 'text-muted'
                  }`}
                >
                  {step.label}
                </button>
              </span>
            ))}
          </div>
          <button
            type="button"
            onClick={clearSteps}
            title="Xóa dòng thời gian"
            className="press flex h-6 w-6 shrink-0 items-center justify-center rounded-[4px] text-muted hover:bg-sunken hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Main WebView Surface */}
      <div className="relative min-h-0 flex-1 bg-canvas">
        {showLanding && (
          <div className="absolute inset-0 z-10 overflow-y-auto bg-canvas px-6 pt-[14vh]">
            <div className="mx-auto max-w-sm">
              <h3 className="text-[15px] font-semibold text-ink">Mở một trang để tra cứu</h3>
              <p className="mt-1.5 text-[13px] leading-relaxed text-muted">
                {edition.productName} đọc và tra cứu trang web ngay tại đây. Trang nào cần đăng nhập, bạn tự đăng nhập
                trong khung này.
              </p>
              <div className="-mx-2 mt-4">
                {QUICK_BOOKMARKS.map((bm) => (
                  <button
                    key={bm.url}
                    type="button"
                    onClick={() => navigateTo(bm.url)}
                    className="press flex w-full items-baseline justify-between gap-3 rounded-md px-2 py-2 text-left text-[13px] text-ink hover:bg-sunken"
                  >
                    <span>{bm.label}</span>
                    <span className="truncate text-[12px] text-muted">{bm.url.replace(/^https?:\/\/(www\.)?|\/.*$/g, '')}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* eslint-disable-next-line react/no-unknown-property */}
        <webview
          ref={webviewRef as unknown as React.RefObject<never>}
          src={browserUrl || 'about:blank'}
          partition="persist:egovai-browser"
          className="h-full w-full"
        />
      </div>
    </div>
  )
}
