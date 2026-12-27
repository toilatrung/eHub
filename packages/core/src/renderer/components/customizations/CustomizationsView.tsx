import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  DEFAULT_AGENCY_PROFILE,
  type AgencyRulesProfile,
  type AntigravityCustomizations
} from '@ehub/shared/types'
import { mergeAgencyBlockIntoMarkdown } from '@ehub/shared/agencyProfile'
import { fieldsFromClaims } from '@ehub/shared/ehubProfile'
import { useAppStore } from '../../stores/useAppStore'
import { useEhubIdStore } from '../../stores/useEhubIdStore'
import { BarButton, PageHeader, PaneBar, PaneNotice, PrimaryButton, Segmented } from '../ui/controls'
import { AgencyForm } from './AgencyForm'
import { RuleFiles } from './RuleFiles'

type PageTab = 'form' | 'raw_rules'

const TABS = [
  { value: 'form', label: 'Biểu mẫu' },
  { value: 'raw_rules', label: 'Tệp quy tắc' }
] as const satisfies readonly { value: PageTab; label: string }[]

export function CustomizationsView(): React.JSX.Element {
  const { projects, activeProjectId, settings, setActiveView, updateSettings } = useAppStore()
  const activeProject = projects.find((p) => p.id === activeProjectId)

  const [tab, setTab] = useState<PageTab>('form')
  const savedForm = useMemo<AgencyRulesProfile>(
    () => ({ ...DEFAULT_AGENCY_PROFILE, ...(settings.agencyProfile ?? {}) }),
    [settings.agencyProfile]
  )
  const [form, setForm] = useState<AgencyRulesProfile>(savedForm)
  const ehubProfile = useEhubIdStore((s) => s.status?.profile)
  const fromEhubId = fieldsFromClaims(ehubProfile, form)
  const [savingForm, setSavingForm] = useState(false)
  const [savedFormNotice, setSavedFormNotice] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  // Tệp quy tắc gốc (GEMINI.md, AGENTS.md)
  const [rawData, setRawData] = useState<AntigravityCustomizations | null>(null)
  const [selectedPath, setSelectedPath] = useState<string | null>(null)
  const selectedPathRef = useRef<string | null>(null)
  const [editorText, setEditorText] = useState('')
  const [rawError, setRawError] = useState<string | null>(null)
  const [savedRawNotice, setSavedRawNotice] = useState(false)

  useEffect(() => {
    setForm(savedForm)
  }, [savedForm])

  const selectRule = useCallback((path: string | null, content: string): void => {
    selectedPathRef.current = path
    setSelectedPath(path)
    setEditorText(content)
    setRawError(null)
  }, [])

  const loadRaw = useCallback(async () => {
    const res = await window.googleAI.loadCustomizations(activeProject?.path)
    setRawData(res)
    // Giữ tệp đang mở sau khi lưu hoặc tải lại; không còn thì về tệp đầu danh sách.
    const rule = res.rulesFiles.find((r) => r.path === selectedPathRef.current) ?? res.rulesFiles[0]
    selectRule(rule?.path ?? null, rule?.content ?? '')
  }, [activeProject?.path, selectRule])

  useEffect(() => {
    void loadRaw()
  }, [loadRaw])

  const updateField = <K extends keyof AgencyRulesProfile>(key: K, value: AgencyRulesProfile[K]): void => {
    setForm((prev) => ({ ...prev, [key]: value }))
  }

  const handleSaveForm = async (): Promise<void> => {
    setSavingForm(true)
    setFormError(null)
    try {
      await updateSettings({ agencyProfile: form })

      // Also sync cleanly into global ~/.gemini/GEMINI.md so official Antigravity CLI/IDE shares the same unit rules
      const latest = await window.googleAI.loadCustomizations(activeProject?.path)
      const globalRule = latest.rulesFiles.find((r) => r.scope === 'global')
      if (globalRule) {
        const merged = mergeAgencyBlockIntoMarkdown(globalRule.content, form)
        await window.googleAI.saveCustomizationFile(globalRule.path, merged, false)
      }

      setSavedFormNotice(true)
      setTimeout(() => setSavedFormNotice(false), 2200)
      await loadRaw()
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Không thể lưu cấu hình đơn vị.')
    } finally {
      setSavingForm(false)
    }
  }

  const activeRule = rawData?.rulesFiles.find((r) => r.path === selectedPath) ?? null

  const handleSaveRawRule = async (): Promise<void> => {
    if (!activeRule) return
    setRawError(null)
    try {
      await window.googleAI.saveCustomizationFile(activeRule.path, editorText, false)
      setSavedRawNotice(true)
      setTimeout(() => setSavedRawNotice(false), 1800)
      await loadRaw()
    } catch (err) {
      setRawError(err instanceof Error ? err.message : 'Không thể lưu tệp quy tắc.')
    }
  }

  const onForm = tab === 'form'
  const formDirty = (Object.keys(savedForm) as (keyof AgencyRulesProfile)[]).some(
    (key) => form[key] !== savedForm[key]
  )
  const dirty = onForm ? formDirty : activeRule !== null && editorText !== activeRule.content
  const saved = onForm ? savedFormNotice : savedRawNotice
  const error = onForm ? formError : rawError

  let status = ''
  if (onForm && savingForm) status = 'Đang lưu'
  else if (dirty) status = 'Chưa lưu'
  else if (saved) status = 'Đã lưu'

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col bg-canvas text-ink">
      <PageHeader
        title="Quy tắc & Cấu hình"
        onBack={() => setActiveView('chat')}
        actions={
          <>
            <span
              role="status"
              className={`whitespace-nowrap text-[12px] ${status === 'Đã lưu' ? 'text-ok' : 'text-muted'}`}
            >
              {status}
            </span>
            {onForm ? (
              <PrimaryButton onClick={() => void handleSaveForm()} disabled={savingForm} className="min-w-16">
                Lưu
              </PrimaryButton>
            ) : (
              <PrimaryButton onClick={() => void handleSaveRawRule()} disabled={!activeRule} className="min-w-16">
                {activeRule && !activeRule.exists ? 'Tạo tệp' : 'Lưu'}
              </PrimaryButton>
            )}
          </>
        }
      />

      <PaneBar label="Cách sửa quy tắc">
        <Segmented label="Cách sửa quy tắc" value={tab} options={TABS} onChange={setTab} />
        {!onForm && (
          <BarButton onClick={() => void loadRaw()} className="ml-auto">
            Tải lại
          </BarButton>
        )}
      </PaneBar>

      {error && <PaneNotice tone="error">{error}</PaneNotice>}

      {onForm ? (
        <AgencyForm form={form} updateField={updateField} fromEhubId={fromEhubId.length > 0} />
      ) : (
        <RuleFiles
          files={rawData?.rulesFiles ?? null}
          hasProject={Boolean(activeProject)}
          active={activeRule}
          text={editorText}
          onSelect={(rule) => selectRule(rule.path, rule.content)}
          onChange={setEditorText}
        />
      )}
    </div>
  )
}
