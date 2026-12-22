import { webContents, type WebContents } from 'electron'
import {
  AI_PAUSED_MESSAGE,
  USER_INPUT_SENTINEL,
  type BrowserControl,
  type BrowserStepInput
} from '@ehub/shared/browserTimeline'
import {
  USER_GUARD_SCRIPT,
  buildClickScript,
  buildFillScript,
  buildPauseScript,
  type PageActionResult
} from './browserOverlay'
import { normalizeWebSelector, PlaywrightWebService } from './playwrightService'

export interface WebAutomationBackend {
  openUrl(url: string): Promise<string>
  snapshot(): Promise<string>
  readText(maxChars?: number): Promise<string>
  click(refOrSelector: string): Promise<string>
  fill(refOrSelector: string, text: string, submit?: boolean): Promise<string>
  inspectElementLabel(refOrSelector: string): Promise<string>
  close(): Promise<void>
}

/**
 * Bỏ mã `Electron/x.y` và tên ứng dụng (`GoogleAI/x.y`, `eGovAI/x.y`) khỏi User-Agent của
 * trình duyệt tích hợp. Một số cổng thông tin nhà nước (VD dichvucong.gov.vn) từ chối
 * User-Agent có các mã này với thông báo "The requested URL was rejected".
 */
export function toStandardChromeUserAgent(ua: string): string {
  return ua
    .replace(/\s(?:GoogleAI|eGovAI|egovai-desktop)\/\S+/gi, '')
    .replace(/\sElectron\/\S+/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim()
}

/** Partition (phiên cookie) dùng chung cho thẻ <webview> của tab Trình duyệt. */
export const IN_APP_BROWSER_PARTITION = 'persist:egovai-browser'

export function normalizeBrowserInputUrl(raw: string): string {
  const trimmed = raw.trim()
  if (!trimmed) return ''
  if (/^https?:\/\//i.test(trimmed)) return trimmed
  if (!/\s/.test(trimmed) && /^[a-z0-9-]+(\.[a-z0-9-]+)+([/?#].*)?$/i.test(trimmed)) {
    return `https://${trimmed}`
  }
  return `https://www.google.com/search?q=${encodeURIComponent(trimmed)}`
}

const SNAPSHOT_SCRIPT = `(() => {
  const isVisible = (el) => {
    const style = window.getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') {
      return false;
    }
    const rect = el.getBoundingClientRect();
    return rect.width > 1 && rect.height > 1;
  };
  const selector = [
    'a[href]',
    'button',
    'input:not([type="hidden"])',
    'textarea',
    'select',
    '[role="button"]',
    '[role="link"]',
    '[role="textbox"]',
    '[role="combobox"]'
  ].join(',');
  const nodes = Array.from(document.querySelectorAll(selector));
  const refs = [];
  let idx = 1;
  for (const el of nodes) {
    if (idx > 80) break;
    if (!isVisible(el)) continue;
    const refId = 'w' + idx;
    el.setAttribute('data-egov-ref', refId);
    const tag = el.tagName.toLowerCase();
    const typeAttr = el.getAttribute('type');
    const role = el.getAttribute('role');
    const label = (
      el.getAttribute('aria-label') ||
      el.getAttribute('placeholder') ||
      el.getAttribute('title') ||
      el.innerText ||
      el.value ||
      ''
    ).replace(/\\s+/g, ' ').trim().slice(0, 90);
    const href = tag === 'a' ? (el.getAttribute('href') || '').slice(0, 120) : '';
    const kind = typeAttr ? (tag + ':' + typeAttr) : role ? (tag + ':' + role) : tag;
    if (!label && tag === 'a' && !href) continue;
    refs.push('@' + refId + ' [' + kind + '] "' + label + '"' + (href ? ' -> ' + href : ''));
    idx++;
  }
  const rawText = (document.body?.innerText || '')
    .replace(/\\n{3,}/g, '\\n\\n')
    .replace(/[ \\t]{2,}/g, ' ')
    .trim();
  return {
    url: window.location.href,
    title: document.title || '',
    refs,
    textExcerpt: rawText.slice(0, 3500)
  };
})()`

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function waitForLoad(wc: WebContents, timeoutMs = 20000): Promise<void> {
  return new Promise((resolve) => {
    let settled = false
    const done = (): void => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      wc.removeListener('did-finish-load', done)
      wc.removeListener('did-stop-loading', done)
      wc.removeListener('did-fail-load', done)
      resolve()
    }
    const timer = setTimeout(done, timeoutMs)
    wc.once('did-finish-load', done)
    wc.once('did-stop-loading', done)
    wc.once('did-fail-load', done)
  })
}

export interface InAppBrowserServiceOptions {
  /** Requests the renderer to open the Auxiliary Pane to the in-app Browser tab. */
  onRequestOpen: (url?: string) => void
  /** Một bước tra cứu mới (mở trang, đọc, bấm, điền) để hiện ở dòng thời gian. */
  onTimeline?: (step: BrowserStepInput) => void
  /** Quyền điều khiển đổi chủ (người dùng tiếp quản hoặc trả quyền cho AI). */
  onControlChange?: (control: BrowserControl, reason: 'user-input' | 'user-button') => void
  /** Optional Playwright fallback when no Electron window/webview is attached (e.g. headless). */
  fallback?: PlaywrightWebService
}

export class InAppBrowserService implements WebAutomationBackend {
  private webContentsId: number | null = null
  private waiters: Array<(wc: WebContents | null) => void> = []
  private readonly onRequestOpen: (url?: string) => void
  private readonly fallback: PlaywrightWebService
  private readonly onTimeline?: (step: BrowserStepInput) => void
  private readonly onControlChange?: (
    control: BrowserControl,
    reason: 'user-input' | 'user-button'
  ) => void
  private effects = true
  private control: BrowserControl = 'ai'
  private guardedWc: WebContents | null = null
  private readonly guardListeners: Array<[string, (...args: unknown[]) => void]> = []

  constructor(options: InAppBrowserServiceOptions) {
    this.onRequestOpen = options.onRequestOpen
    this.onTimeline = options.onTimeline
    this.onControlChange = options.onControlChange
    this.fallback = options.fallback ?? new PlaywrightWebService()
  }

  /** Bật/tắt hiệu ứng con trỏ AI, tô sáng và gõ từng ký tự (tắt để chạy nhanh). */
  setEffects(enabled: boolean): void {
    this.effects = enabled
  }

  getControl(): BrowserControl {
    return this.control
  }

  /** Người dùng bấm "Tạm dừng AI" / "Trả quyền cho AI", hoặc tự bấm/gõ vào webview. */
  setControl(control: BrowserControl, reason: 'user-input' | 'user-button' = 'user-button'): void {
    if (this.control === control) return
    this.control = control
    const wc = this.getLiveWebContents()
    if (wc) void wc.executeJavaScript(buildPauseScript(control === 'user'), true).catch(() => undefined)
    this.onControlChange?.(control, reason)
  }

  private assertAiControl(): void {
    if (this.control === 'user') throw new Error(AI_PAUSED_MESSAGE)
  }

  private emit(kind: BrowserStepInput['kind'], detail: string, url: string): void {
    try {
      this.onTimeline?.({ kind, detail, url, at: Date.now() })
    } catch {
      // dòng thời gian chỉ để hiển thị, không được làm hỏng thao tác
    }
  }

  /** Lắng nghe thao tác thật của người dùng trong webview (sự kiện isTrusted) để AI tự dừng. */
  private attachUserGuard(wc: WebContents): void {
    if (this.guardedWc === wc) return
    this.detachUserGuard()
    this.guardedWc = wc
    const inject = (): void => {
      void wc.executeJavaScript(USER_GUARD_SCRIPT, true).catch(() => undefined)
    }
    const onConsole = (...args: unknown[]): void => {
      const first = args[0] as { message?: string } | undefined
      const message = typeof first?.message === 'string' ? first.message : String(args[2] ?? '')
      if (message === USER_INPUT_SENTINEL) this.setControl('user', 'user-input')
    }
    wc.on('dom-ready', inject)
    wc.on('console-message', onConsole as never)
    this.guardListeners.push(['dom-ready', inject], ['console-message', onConsole])
    inject()
  }

  private detachUserGuard(): void {
    const wc = this.guardedWc
    this.guardedWc = null
    const listeners = this.guardListeners.splice(0, this.guardListeners.length)
    if (!wc || wc.isDestroyed()) return
    for (const [evt, fn] of listeners) wc.removeListener(evt as never, fn as never)
  }

  registerWebContents(id: number | null): void {
    this.webContentsId = id
    const wc = this.getLiveWebContents()
    if (wc) this.attachUserGuard(wc)
    else this.detachUserGuard()
    if (wc && this.waiters.length > 0) {
      const pending = this.waiters.splice(0, this.waiters.length)
      for (const resolve of pending) resolve(wc)
    }
  }

  private getLiveWebContents(): WebContents | null {
    if (this.webContentsId === null) return null
    try {
      const wc = webContents.fromId(this.webContentsId)
      if (!wc || wc.isDestroyed()) {
        this.webContentsId = null
        return null
      }
      return wc
    } catch {
      return null
    }
  }

  private async ensureWebContents(initialUrl?: string): Promise<WebContents | null> {
    this.onRequestOpen(initialUrl)
    const existing = this.getLiveWebContents()
    if (existing) return existing

    return await new Promise<WebContents | null>((resolve) => {
      const wrapped = (wc: WebContents | null): void => {
        clearTimeout(timer)
        resolve(wc)
      }
      const timer = setTimeout(() => {
        const idx = this.waiters.indexOf(wrapped)
        if (idx >= 0) this.waiters.splice(idx, 1)
        resolve(this.getLiveWebContents())
      }, 4000)
      this.waiters.push(wrapped)
    })
  }

  private async buildSnapshot(wc: WebContents): Promise<string> {
    const extracted = (await wc.executeJavaScript(SNAPSHOT_SCRIPT, true)) as {
      url: string
      title: string
      refs: string[]
      textExcerpt: string
    }
    const lines = [
      `URL: ${extracted.url || wc.getURL()}`,
      `Tiêu đề: ${extracted.title || wc.getTitle()}`,
      '',
      `Phần tử tương tác (${extracted.refs.length}):`,
      ...(extracted.refs.length > 0 ? extracted.refs : ['(Không phát hiện phần tử tương tác)']),
      '',
      'Nội dung hiển thị (trích lược):',
      extracted.textExcerpt || '(Trang trống)'
    ]
    return lines.join('\n')
  }

  async openUrl(url: string): Promise<string> {
    this.assertAiControl()
    const wc = await this.ensureWebContents(url)
    if (!wc) return await this.fallback.openUrl(url)

    const loadDone = waitForLoad(wc, 20000)
    try {
      await wc.loadURL(url)
    } catch {
      // ERR_ABORTED on redirects is normal; waitForLoad handles completion
    }
    await loadDone
    await delay(450)
    this.emit('open', url, wc.getURL() || url)
    return await this.buildSnapshot(wc)
  }

  async snapshot(): Promise<string> {
    const wc = await this.ensureWebContents()
    if (!wc) return await this.fallback.snapshot()
    return await this.buildSnapshot(wc)
  }

  async readText(maxChars = 12000): Promise<string> {
    const wc = await this.ensureWebContents()
    if (!wc) return await this.fallback.readText(maxChars)

    const limit = Math.max(500, Math.min(40000, maxChars))
    const raw = (await wc.executeJavaScript(
      `(() => (document.body?.innerText || '').replace(/\\n{3,}/g, '\\n\\n').trim())()`,
      true
    )) as string
    const url = wc.getURL()
    const title = wc.getTitle()
    const body = (raw || '').slice(0, limit)
    const truncated = (raw || '').length > limit ? `\n\n[Đã cắt bớt tại ${limit} ký tự]` : ''
    this.emit('read', String(body.length), url)
    return `URL: ${url}\nTiêu đề: ${title}\n\n${body}${truncated}`
  }

  async inspectElementLabel(refOrSelector: string): Promise<string> {
    const wc = this.getLiveWebContents()
    if (!wc) return await this.fallback.inspectElementLabel(refOrSelector)
    const selector = normalizeWebSelector(refOrSelector)
    try {
      const label = (await wc.executeJavaScript(
        `(() => {
          const el = document.querySelector(${JSON.stringify(selector)});
          if (!el) return '';
          return (
            el.getAttribute('aria-label') ||
            el.getAttribute('title') ||
            el.innerText ||
            el.value ||
            ''
          ).replace(/\\s+/g, ' ').trim().slice(0, 120);
        })()`,
        true
      )) as string
      return label || ''
    } catch {
      return ''
    }
  }

  async click(refOrSelector: string): Promise<string> {
    this.assertAiControl()
    const wc = await this.ensureWebContents()
    if (!wc) return await this.fallback.click(refOrSelector)
    const selector = normalizeWebSelector(refOrSelector)
    const res = (await wc.executeJavaScript(
      buildClickScript(selector, refOrSelector, this.effects),
      true
    )) as PageActionResult
    if (!res.ok) {
      throw new Error(res.error || `Không thể bấm phần tử ${refOrSelector}`)
    }
    this.emit('click', res.label ?? '', res.url ?? wc.getURL())
    await delay(700)
    return await this.buildSnapshot(wc)
  }

  async fill(refOrSelector: string, text: string, submit = false): Promise<string> {
    this.assertAiControl()
    const wc = await this.ensureWebContents()
    if (!wc) return await this.fallback.fill(refOrSelector, text, submit)
    const selector = normalizeWebSelector(refOrSelector)
    const res = (await wc.executeJavaScript(
      buildFillScript(selector, refOrSelector, text, submit, this.effects),
      true
    )) as PageActionResult
    if (!res.ok) {
      throw new Error(res.error || `Không thể điền ô ${refOrSelector}`)
    }
    this.emit('fill', res.label ?? '', res.url ?? wc.getURL())
    await delay(submit ? 900 : 300)
    return await this.buildSnapshot(wc)
  }

  async close(): Promise<void> {
    const wc = this.getLiveWebContents()
    if (wc) {
      await wc.loadURL('about:blank').catch(() => undefined)
    }
    await this.fallback.close()
  }
}
