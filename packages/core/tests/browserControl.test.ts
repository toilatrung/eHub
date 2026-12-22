import { describe, expect, it, vi } from 'vitest'
import vm from 'node:vm'
import { AI_PAUSED_MESSAGE, USER_INPUT_SENTINEL, type BrowserStepInput } from '@ehub/shared/browserTimeline'


const fake = vi.hoisted(() => {
  const handlers: Record<string, Array<(...args: unknown[]) => void>> = {}
  const scripts: string[] = []
  const wc = {
    isDestroyed: () => false,
    on: (evt: string, fn: (...args: unknown[]) => void) => {
      ;(handlers[evt] ??= []).push(fn)
    },
    removeListener: (evt: string, fn: (...args: unknown[]) => void) => {
      handlers[evt] = (handlers[evt] ?? []).filter((h) => h !== fn)
    },
    once: () => undefined,
    getURL: () => 'https://dichvucong.gov.vn/p/home',
    getTitle: () => 'Cổng DVC',
    loadURL: async () => undefined,
    executeJavaScript: async (script: string) => {
      scripts.push(script)
      if (script.includes('textExcerpt')) return { url: 'u', title: 't', refs: [], textExcerpt: '' }
      if (script.includes('const label')) return { ok: true, label: 'Tra cứu', url: 'https://dichvucong.gov.vn/p/home' }
      if (script.includes('innerText || \'\').replace')) return 'x'.repeat(3200)
      return undefined
    }
  }
  return { wc, handlers, scripts }
})

vi.mock('electron', () => ({ webContents: { fromId: () => fake.wc } }))

import { InAppBrowserService } from '../src/main/services/browser/inAppBrowserService'
import {
  OVERLAY_RUNTIME,
  USER_GUARD_SCRIPT,
  buildClickScript,
  buildFillScript
} from '../src/main/services/browser/browserOverlay'

function makeService() {
  const steps: BrowserStepInput[] = []
  const changes: string[] = []
  const svc = new InAppBrowserService({
    onRequestOpen: () => undefined,
    onTimeline: (s) => steps.push(s),
    onControlChange: (c, r) => changes.push(`${c}:${r}`)
  })
  svc.registerWebContents(1)
  return { svc, steps, changes }
}

describe('script chạy trong trang', () => {
  it('đều là JavaScript hợp lệ', () => {
    expect(() => new vm.Script(OVERLAY_RUNTIME)).not.toThrow()
    expect(() => new vm.Script(USER_GUARD_SCRIPT)).not.toThrow()
    expect(() => new vm.Script(buildClickScript('[data-egov-ref="w1"]', '@w1', true))).not.toThrow()
    expect(() => new vm.Script(buildClickScript('#a', '#a', false))).not.toThrow()
    expect(() => new vm.Script(buildFillScript('#a', '#a', 'xin chào "bạn"', true, true))).not.toThrow()
    expect(() => new vm.Script(buildFillScript('#a', '#a', 'x', false, false))).not.toThrow()
  })
  it('chỉ chèn lớp phủ khi bật hiệu ứng', () => {
    expect(buildClickScript('#a', '#a', true)).toContain('__egovai_overlay')
    expect(buildClickScript('#a', '#a', false)).not.toContain('__egovai_overlay')
    expect(buildFillScript('#a', '#a', 'abc', false, false)).toContain('const fx = null')
    expect(buildFillScript('#a', '#a', 'abc', false, true)).not.toContain('const fx = null')
  })
  it('lớp phủ không chặn thao tác của người dùng', () => {
    expect(OVERLAY_RUNTIME).toContain('pointer-events:none')
  })
})

describe('quyền điều khiển trình duyệt', () => {
  it('AI bị chặn bấm/điền/mở khi người dùng đã tiếp quản, đọc vẫn được', async () => {
    const { svc, changes } = makeService()
    svc.setControl('user')
    expect(changes).toEqual(['user:user-button'])
    await expect(svc.click('@w1')).rejects.toThrow(AI_PAUSED_MESSAGE)
    await expect(svc.fill('@w2', 'abc')).rejects.toThrow(AI_PAUSED_MESSAGE)
    await expect(svc.openUrl('https://vbpl.vn')).rejects.toThrow(AI_PAUSED_MESSAGE)
    await expect(svc.readText()).resolves.toContain('Cổng DVC')
  })

  it('trả quyền cho AI thì thao tác lại được', async () => {
    const { svc, steps } = makeService()
    svc.setControl('user')
    svc.setControl('ai')
    await svc.click('@w1')
    expect(steps.at(-1)).toMatchObject({ kind: 'click', detail: 'Tra cứu' })
  })

  it('tự chuyển sang người dùng khi webview báo bấm/gõ thật', () => {
    const { svc, changes } = makeService()
    const listeners = fake.handlers['console-message'] ?? []
    expect(listeners.length).toBeGreaterThan(0)
    // Electron 35: một đối tượng sự kiện có .message
    listeners[listeners.length - 1]({ message: USER_INPUT_SENTINEL })
    expect(svc.getControl()).toBe('user')
    expect(changes).toEqual(['user:user-input'])
    // Phát lại không đổi gì thêm
    listeners[listeners.length - 1]({ message: USER_INPUT_SENTINEL })
    expect(changes).toHaveLength(1)
  })

  it('dạng tham số cũ (event, level, message) cũng nhận được', () => {
    const { svc } = makeService()
    const listeners = fake.handlers['console-message']
    listeners[listeners.length - 1]({}, 1, USER_INPUT_SENTINEL, 1, '')
    expect(svc.getControl()).toBe('user')
  })

  it('báo tạm dừng vào trang đang chạy để dừng việc gõ dở', () => {
    fake.scripts.length = 0
    const { svc } = makeService()
    svc.setControl('user')
    expect(fake.scripts.some((s) => s.includes('__egovaiPaused = true'))).toBe(true)
  })
})

describe('dòng thời gian từ thao tác thật', () => {
  it('đọc trang phát bước "Đọc N ký tự"', async () => {
    const { svc, steps } = makeService()
    await svc.readText(12000)
    expect(steps.at(-1)).toMatchObject({ kind: 'read', detail: '3200' })
  })
  it('tắt hiệu ứng thì script bấm không có lớp phủ', async () => {
    fake.scripts.length = 0
    const { svc } = makeService()
    svc.setEffects(false)
    await svc.click('@w1')
    expect(fake.scripts.find((s) => s.includes('const label') && !s.includes('textExcerpt'))).not.toContain('__egovai_overlay')
  })
})
