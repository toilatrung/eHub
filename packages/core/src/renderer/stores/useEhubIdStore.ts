import { create } from 'zustand'
import type { EhubIdStatus } from '@ehub/shared/types'
import { useAppStore } from './useAppStore'

interface EhubIdState {
  status: EhubIdStatus | null
  busy: boolean
  error: string | null
  refresh: () => Promise<void>
  login: () => Promise<void>
  logout: () => Promise<void>
}

export const useEhubIdStore = create<EhubIdState>((set) => {
  const run = async (action: () => Promise<EhubIdStatus>): Promise<void> => {
    set({ busy: true, error: null })
    try {
      const status = await action()
      set({ status, error: status.error ?? null })
      if (status.enabled) {
        void useAppStore.getState().refreshAgyStatus()
        // Thông tin cơ quan lấy từ eHub ID đã được main ghi vào cài đặt: nạp lại để form hiện ngay.
        void useAppStore.getState().updateSettings({})
      }
    } catch (error) {
      // Bỏ phần đầu "Error invoking remote method …" do Electron thêm vào.
      set({ error: String(error).replace(/^.*?Error: (?=[^:]*$)/, '') })
    } finally {
      set({ busy: false })
    }
  }
  return {
    status: null,
    busy: false,
    error: null,
    refresh: () => run(() => window.googleAI.ehubIdStatus()),
    login: () => run(() => window.googleAI.ehubIdLogin()),
    logout: () => run(() => window.googleAI.ehubIdLogout())
  }
})
