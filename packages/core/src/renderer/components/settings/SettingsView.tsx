import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import edition from '@ehub/edition'
import { useAppStore } from '../../stores/useAppStore'
import { OutlineButton } from '../ui/controls'
import { AboutPage } from './AboutPage'
import { AppearanceSection, LanguageSection } from './DisplaySections'
import { AssistantSection, ModelSection } from './AssistantSections'
import { ComputerUseSection } from './ComputerUseSection'
import { CoreSection } from './CoreSection'
import { DataProtectionSection } from './DataProtectionSection'
import { EhubIdSection } from './EhubIdSection'
import { GoogleAccountSection } from './GoogleAccountSection'
import { McpConfigSection } from './McpConfigSection'
import { QuotaSection } from './QuotaSection'
import { TokenUsageSection } from './TokenUsageSection'
import { SettingsHeader } from './parts'
import { SettingsNav, useSectionIndex, type SettingsEntry } from './SettingsNav'

/**
 * Trang Cài đặt: mục lục bên trái, một cột nội dung bên phải.
 * Thứ cán bộ hay đổi đứng trước, phần kỹ thuật đứng sau.
 */
export function SettingsView(): React.JSX.Element {
  const { t } = useTranslation()
  const setActiveView = useAppStore((s) => s.setActiveView)
  const [showAbout, setShowAbout] = useState(false)

  const common: SettingsEntry[] = [
    ...(edition.requiresEhubId ? [] : [{ id: 'settings-google', label: 'Tài khoản Google' }]),
    { id: 'settings-ehubid', label: t('ehubid.title') },
    { id: 'settings-appearance', label: t('settings.appearanceSection') },
    { id: 'settings-language', label: t('settings.languageSection') },
    { id: 'settings-assistant', label: t('settings.agentSection') },
    { id: 'settings-data', label: 'Bảo vệ dữ liệu' },
    { id: 'settings-quota', label: 'Hạn mức' }
  ]
  const technical: SettingsEntry[] = [
    { id: 'settings-tokens', label: 'Token đã dùng' },
    { id: 'settings-model', label: 'Mô hình cụ thể' },
    { id: 'settings-computer', label: 'Điều khiển máy tính' },
    { id: 'settings-core', label: t('settings.coreSection') },
    { id: 'settings-mcp', label: 'Máy chủ MCP' }
  ]
  const { scrollRef, current, goTo } = useSectionIndex([...common, ...technical])

  return (
    <div className="@container flex min-h-0 flex-1 flex-col bg-canvas">
      <SettingsHeader
        title={t(showAbout ? 'settings.about.title' : 'settings.title')}
        backLabel={t(showAbout ? 'settings.about.backToSettings' : 'settings.backToChat')}
        backText={showAbout ? 'Cài đặt' : 'Hội thoại'}
        onBack={() => (showAbout ? setShowAbout(false) : setActiveView('chat'))}
        actions={
          !showAbout && (
            <OutlineButton onClick={() => setShowAbout(true)}>{t('settings.about.title')}</OutlineButton>
          )
        }
      />

      {showAbout && <AboutPage />}

      <div hidden={showAbout} className="flex min-h-0 flex-1 flex-col @xl:flex-row">
        <SettingsNav
          label={t('settings.subtitle')}
          common={common}
          technical={technical}
          current={current}
          onSelect={goTo}
        />
        <div ref={scrollRef} className="min-h-0 min-w-0 flex-1 overflow-y-auto">
          <div className="@container mx-auto max-w-[960px] px-4 py-6 @xl:px-5 @4xl:px-8">
            {!edition.requiresEhubId && <GoogleAccountSection id="settings-google" />}
            <EhubIdSection id="settings-ehubid" />
            <AppearanceSection id="settings-appearance" />
            <LanguageSection id="settings-language" />
            <AssistantSection id="settings-assistant" />
            <DataProtectionSection id="settings-data" />
            <QuotaSection id="settings-quota" />
            <TokenUsageSection id="settings-tokens" />
            <ModelSection id="settings-model" />
            <ComputerUseSection id="settings-computer" />
            <CoreSection id="settings-core" />
            <McpConfigSection id="settings-mcp" />
          </div>
        </div>
      </div>
    </div>
  )
}
