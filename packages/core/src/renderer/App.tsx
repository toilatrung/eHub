import { useEffect } from 'react'
import { useAppStore } from './stores/useAppStore'
import { TitleBar } from './components/layout/TitleBar'
import { Sidebar } from './components/layout/Sidebar'
import { ResourceSetup } from './components/onboarding/ResourceSetup'
import { EhubIdGate } from './components/onboarding/EhubIdGate'
import { OnboardingBanner } from './components/onboarding/OnboardingBanner'
import edition from '@ehub/edition'
import { GoogleOAuthModal } from './components/onboarding/GoogleOAuthModal'
import { InteractivePromptBar } from './components/interaction/InteractivePromptBar'
import { ChatCanvas } from './components/chat/ChatCanvas'
import { SkillsCatalogView } from './components/skills/SkillsCatalogView'
import { CustomizationsView } from './components/customizations/CustomizationsView'
import { SettingsView } from './components/settings/SettingsView'
import { AuxiliaryPane } from './components/auxiliary/AuxiliaryPane'
import { UpdateBanner } from './components/update/UpdateBanner'
import { useUpdateStore } from './stores/useUpdateStore'
import { useOfficeStore } from './stores/useOfficeStore'
import { initBrowserBridge } from './stores/useBrowserStore'

export function App(): React.JSX.Element {
  const {
    activeView,
    sidebarOpen,
    auxOpen,
    settings,
    bootstrap,
    handleStreamEvent,
    handleOAuthEvent,
    enqueueInteraction,
    setScheduledTasks,
    openInAppBrowser
  } = useAppStore()
  const isLight = settings.theme === 'light'

  useEffect(() => useUpdateStore.getState().init(), [])
  useEffect(() => initBrowserBridge(), [])

  // AI ghi bảng tính qua công cụ xlsx_* → ghi nhận ô thay đổi rồi mở tệp ở tab Tài liệu.
  useEffect(
    () =>
      window.googleAI.onOfficeWritten((evt) => {
        useOfficeStore.getState().addWritten(evt)
        void useAppStore.getState().openFileInStudio(evt.path)
      }),
    []
  )

  useEffect(() => {
    void bootstrap()
    const unsubStream = window.googleAI.onStreamEvent((event) => {
      handleStreamEvent(event)
    })
    const unsubSched = window.googleAI.onScheduledTasksUpdated((tasks) => {
      setScheduledTasks(tasks)
    })
    const unsubOAuth = window.googleAI.onOAuthEvent((evt) => {
      handleOAuthEvent(evt)
    })
    const unsubInteraction = window.googleAI.onInteractionRequest((req) => {
      enqueueInteraction(req)
    })
    const unsubBrowser = window.googleAI.onBrowserOpen((url) => {
      openInAppBrowser(url || undefined)
    })
    return () => {
      unsubStream()
      unsubSched()
      unsubOAuth()
      unsubInteraction()
      unsubBrowser()
    }
  }, [bootstrap, handleStreamEvent, handleOAuthEvent, enqueueInteraction, setScheduledTasks, openInAppBrowser])

  // Kho kỹ năng, Quy tắc, Cài đặt mở toàn màn hình. Hai khung bên chỉ ẩn đi, không gỡ,
  // để cửa sổ lệnh, trình duyệt và văn bản đang sửa còn nguyên khi quay lại.
  const fullPage = activeView !== 'chat'
  const sidePane = fullPage ? 'hidden' : 'contents'
  const hasPendingInteraction = useAppStore((s) => s.pendingInteractions.length > 0)

  return (
    <div
      className={`flex h-screen w-screen flex-col overflow-hidden ${
        isLight
          ? 'light-theme bg-canvas text-ink'
          : 'dark-theme bg-canvas text-ink'
      }`}
    >
      <TitleBar />

      <div className="flex min-h-0 flex-1 overflow-hidden">
        {sidebarOpen && (
          <div className={sidePane}>
            <Sidebar />
          </div>
        )}

        <main className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
          <OnboardingBanner />

          {activeView === 'chat' && <ChatCanvas />}
          {activeView === 'skills' && <SkillsCatalogView />}
          {activeView === 'customizations' && <CustomizationsView />}
          {activeView === 'settings' && <SettingsView />}

          {/* If user is on another view when an Interactive Prompt arrives, dock it cleanly at the bottom without a blocking popup */}
          {fullPage && hasPendingInteraction && (
            <div className="shrink-0 px-6 pb-3">
              <div className="mx-auto max-w-3xl">
                <InteractivePromptBar />
              </div>
            </div>
          )}
        </main>

        {auxOpen && (
          <div className={sidePane}>
            <AuxiliaryPane />
          </div>
        )}
      </div>

      {!edition.requiresEhubId && <GoogleOAuthModal />}
      <EhubIdGate />
      <ResourceSetup />
      <UpdateBanner />
    </div>
  )
}

export default App
