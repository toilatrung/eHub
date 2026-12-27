import { useCallback, useEffect, useMemo, useState } from 'react'
import type { AntigravityCustomizations } from '@ehub/shared/types'
import { useAppStore } from '../../stores/useAppStore'
import { OutlineButton, PageSection, PrimaryButton, Segmented } from '../ui/controls'

type TechTab = 'mcp' | 'cli' | 'hooks'

const TABS: readonly { value: TechTab; label: string }[] = [
  { value: 'mcp', label: 'Máy chủ MCP' },
  { value: 'cli', label: 'Cài đặt lõi' },
  { value: 'hooks', label: 'Móc sự kiện' }
]

export function McpConfigSection({ id }: { id: string }): React.JSX.Element {
  const { projects, activeProjectId } = useAppStore()
  const activeProject = projects.find((p) => p.id === activeProjectId)

  const [expanded, setExpanded] = useState(false)
  const [data, setData] = useState<AntigravityCustomizations | null>(null)
  const [tab, setTab] = useState<TechTab>('mcp')
  const [editorText, setEditorText] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [savedNotice, setSavedNotice] = useState(false)

  const load = useCallback(async () => {
    const res = await window.googleAI.loadCustomizations(activeProject?.path)
    setData(res)
    setEditorText(
      tab === 'mcp' ? res.mcpConfigJson : tab === 'cli' ? res.cliSettingsJson : res.hooksConfigJson
    )
    setError(null)
  }, [activeProject?.path, tab])

  useEffect(() => {
    void load()
  }, [load])

  const mcpServerNames = useMemo(() => {
    if (!data?.mcpConfigJson) return []
    try {
      const parsed = JSON.parse(data.mcpConfigJson) as { mcpServers?: Record<string, unknown> }
      return Object.keys(parsed.mcpServers ?? {})
    } catch {
      return []
    }
  }, [data?.mcpConfigJson])

  const selectTab = (next: TechTab): void => {
    setTab(next)
    setError(null)
    if (!data) return
    setEditorText(
      next === 'mcp' ? data.mcpConfigJson : next === 'cli' ? data.cliSettingsJson : data.hooksConfigJson
    )
  }

  const activeTarget = data
    ? tab === 'mcp'
      ? { path: data.mcpConfigPath, label: 'Máy chủ MCP (mcp_config.json)' }
      : tab === 'cli'
        ? { path: data.cliSettingsPath, label: 'Cài đặt lõi Antigravity (settings.json)' }
        : { path: data.hooksConfigPath, label: 'Móc sự kiện (hooks.json)' }
    : null

  const handleSave = async (): Promise<void> => {
    if (!activeTarget) return
    setError(null)
    try {
      await window.googleAI.saveCustomizationFile(activeTarget.path, editorText, true)
      setSavedNotice(true)
      setTimeout(() => setSavedNotice(false), 1800)
      await load()
    } catch (err) {
      setError(
        err instanceof Error ? `Lỗi cú pháp JSON: ${err.message}` : 'Không thể lưu tệp cấu hình.'
      )
    }
  }

  return (
    <PageSection
      id={id}
      title="Máy chủ MCP và tệp cấu hình"
      description={
        <>
          {mcpServerNames.length > 0
            ? `${mcpServerNames.length} máy chủ MCP: ${mcpServerNames.join(', ')}.`
            : 'Chưa có máy chủ MCP nào.'}{' '}
          Sửa trực tiếp mcp_config.json, settings.json và hooks.json của lõi Google Antigravity.
        </>
      }
      actions={
        <OutlineButton aria-expanded={expanded} onClick={() => setExpanded((v) => !v)}>
          {expanded ? 'Thu gọn' : 'Sửa tệp'}
        </OutlineButton>
      }
    >
      {expanded && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Segmented label="Tệp cấu hình" value={tab} options={TABS} onChange={selectTab} />
            <div className="flex items-center gap-2">
              <OutlineButton onClick={() => void load()}>Tải lại</OutlineButton>
              <PrimaryButton onClick={() => void handleSave()}>{savedNotice ? 'Đã lưu' : 'Lưu'}</PrimaryButton>
            </div>
          </div>

          {error && (
            <p role="alert" className="text-[12px] text-danger [overflow-wrap:anywhere]">
              {error}
            </p>
          )}

          <textarea
            aria-label={activeTarget?.label}
            value={editorText}
            onChange={(e) => setEditorText(e.target.value)}
            spellCheck={false}
            rows={12}
            className="pane-input font-mono"
          />
          {activeTarget && (
            <p className="font-mono text-[12px] text-muted [overflow-wrap:anywhere]">{activeTarget.path}</p>
          )}
        </div>
      )}
    </PageSection>
  )
}
