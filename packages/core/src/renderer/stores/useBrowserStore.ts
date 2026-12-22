import { create } from 'zustand'
import {
  pushStep,
  type BrowserControl,
  type BrowserStep,
  type BrowserStepInput
} from '@ehub/shared/browserTimeline'

const EFFECTS_KEY = 'egovai.browser.effects'

function loadEffects(): boolean {
  try {
    return localStorage.getItem(EFFECTS_KEY) !== 'off'
  } catch {
    return true
  }
}

interface BrowserState {
  /** Dòng thời gian tra cứu (bước mới nhất ở cuối). */
  steps: BrowserStep[]
  /** Ai đang cầm quyền điều khiển webview. */
  control: BrowserControl
  /** Lý do lần đổi quyền gần nhất, để hiện thông báo phù hợp. */
  controlReason: 'user-input' | 'user-button' | null
  /** Hiệu ứng con trỏ AI / tô sáng / gõ từng ký tự. */
  effects: boolean

  recordStep: (input: BrowserStepInput) => void
  clearSteps: () => void
  /** Đồng bộ từ main (người dùng tự bấm/gõ vào webview). */
  applyControl: (control: BrowserControl, reason: 'user-input' | 'user-button') => void
  /** Người dùng bấm nút trên thanh công cụ. */
  requestControl: (control: BrowserControl) => void
  setEffects: (enabled: boolean) => void
}

export const useBrowserStore = create<BrowserState>((set, get) => ({
  steps: [],
  control: 'ai',
  controlReason: null,
  effects: loadEffects(),

  recordStep: (input) => set((s) => ({ steps: pushStep(s.steps, input) })),
  clearSteps: () => set({ steps: [] }),

  applyControl: (control, reason) => set({ control, controlReason: reason }),

  requestControl: (control) => {
    if (get().control === control) return
    set({ control, controlReason: 'user-button' })
    void window.googleAI.setBrowserControl(control)
  },

  setEffects: (enabled) => {
    try {
      localStorage.setItem(EFFECTS_KEY, enabled ? 'on' : 'off')
    } catch {
      // bỏ qua
    }
    set({ effects: enabled })
    void window.googleAI.setBrowserEffects(enabled)
  }
}))

/** Nối sự kiện từ main (bước tra cứu, đổi quyền) vào store. Gọi một lần khi mở ứng dụng. */
export function initBrowserBridge(): () => void {
  const api = window.googleAI
  void api.setBrowserEffects(useBrowserStore.getState().effects)
  const offStep = api.onBrowserTimeline((step) => useBrowserStore.getState().recordStep(step))
  const offControl = api.onBrowserControl((evt) =>
    useBrowserStore.getState().applyControl(evt.control, evt.reason)
  )
  return () => {
    offStep()
    offControl()
  }
}
