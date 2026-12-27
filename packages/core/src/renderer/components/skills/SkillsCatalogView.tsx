import { useEffect, useMemo, useState } from 'react'
import { Search, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { SkillItem } from '@ehub/shared/types'
import { useAppStore } from '../../stores/useAppStore'
import {
  IconButton,
  OutlineButton,
  PageHeader,
  PaneEmpty,
  PaneNotice,
  PrimaryButton,
  Segmented
} from '../ui/controls'
import { Select } from '../ui/Select'
import { SkillDetail } from './SkillDetail'
import { SkillFolders } from './SkillFolders'
import { skillCode } from './skillCode'

type ScopeTab = 'global' | 'project' | 'all'

export function SkillsCatalogView(): React.JSX.Element {
  const { t } = useTranslation()
  const {
    projects,
    activeProjectId,
    skills,
    settings,
    setActiveView,
    createNewConversation,
    importGlobalSkills,
    removeGlobalSkillSource
  } = useAppStore()

  const activeProject = projects.find((p) => p.id === activeProjectId)
  const globalSources = settings.globalSkillSources ?? []

  const globalSkills = useMemo(() => skills.filter((s) => s.scope === 'global'), [skills])
  const projectSkills = useMemo(() => skills.filter((s) => s.scope === 'project'), [skills])

  const [scopeTab, setScopeTab] = useState<ScopeTab>(
    globalSkills.length > 0 ? 'global' : projectSkills.length > 0 ? 'project' : 'global'
  )
  const [query, setQuery] = useState('')
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL')
  const [previewSkill, setPreviewSkill] = useState<SkillItem | null>(null)
  /** Khung hẹp chỉ đủ chỗ cho một phần: danh sách, hoặc chi tiết của mục vừa bấm. */
  const [detailOpen, setDetailOpen] = useState(false)
  const [importing, setImporting] = useState(false)
  const [importFeedback, setImportFeedback] = useState<{
    type: 'ok' | 'err'
    text: string
  } | null>(null)

  const scopedSkills = useMemo(() => {
    if (scopeTab === 'global') return globalSkills
    if (scopeTab === 'project') return projectSkills
    return skills
  }, [scopeTab, globalSkills, projectSkills, skills])

  const categories = useMemo(
    () => Array.from(new Set(scopedSkills.map((s) => s.category))),
    [scopedSkills]
  )
  // Nhóm đang lọc có thể biến mất sau khi gỡ một thư mục.
  const activeCategory = categories.includes(selectedCategory) ? selectedCategory : 'ALL'

  const filteredSkills = useMemo(() => {
    const q = query.trim().toLowerCase()
    return scopedSkills.filter((s) => {
      if (activeCategory !== 'ALL' && s.category !== activeCategory) return false
      if (!q) return true
      return (
        s.title.toLowerCase().includes(q) ||
        s.description.toLowerCase().includes(q) ||
        (s.code ?? '').toLowerCase().includes(q) ||
        s.name.toLowerCase().includes(q) ||
        (s.packName ?? '').toLowerCase().includes(q)
      )
    })
  }, [scopedSkills, activeCategory, query])

  const hasCodes = useMemo(() => scopedSkills.some((s) => skillCode(s)), [scopedSkills])

  // Keep previewSkill synced to current tab
  useEffect(() => {
    if (!previewSkill || !filteredSkills.some((s) => s.id === previewSkill.id)) {
      setPreviewSkill(filteredSkills[0] ?? null)
      setDetailOpen(false)
    }
  }, [filteredSkills, previewSkill])

  useEffect(() => {
    if (importFeedback?.type !== 'ok') return
    const timer = setTimeout(() => setImportFeedback(null), 5000)
    return () => clearTimeout(timer)
  }, [importFeedback])

  const changeScope = (next: ScopeTab): void => {
    setScopeTab(next)
    setSelectedCategory('ALL')
    setDetailOpen(false)
  }

  const handleImportGlobal = async (): Promise<void> => {
    setImportFeedback(null)
    setImporting(true)
    try {
      const res = await importGlobalSkills()
      if (res.canceled) return
      if (res.error) {
        setImportFeedback({ type: 'err', text: res.error })
        return
      }
      changeScope('global')
      setImportFeedback({
        type: 'ok',
        text: `Đã thêm ${res.importedCount ?? 0} kỹ năng, dùng được trong mọi dự án`
      })
    } catch {
      setImportFeedback({ type: 'err', text: 'Không thêm được thư mục kỹ năng' })
    } finally {
      setImporting(false)
    }
  }

  const addLabel = 'Thêm thư mục kỹ năng'
  const isEmpty = scopedSkills.length === 0
  // Trang trống đã có nút thêm ở giữa, không lặp lại ở đầu trang.
  const addInHeader = !isEmpty || scopeTab === 'project'

  return (
    <div className="@container/page flex min-h-0 flex-1 flex-col bg-canvas">
      <PageHeader
        title={t('skills.title')}
        onBack={() => setActiveView('chat')}
        actions={
          globalSources.length > 0 ? (
            <SkillFolders
              sources={globalSources}
              adding={importing}
              onAdd={() => void handleImportGlobal()}
              onRemove={(id) => void removeGlobalSkillSource(id)}
            />
          ) : (
            addInHeader && (
              <OutlineButton disabled={importing} onClick={() => void handleImportGlobal()}>
                {addLabel}
              </OutlineButton>
            )
          )
        }
      />

      <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-line bg-surface px-4 py-2">
        <Segmented
          label="Phạm vi kỹ năng"
          value={scopeTab}
          onChange={changeScope}
          options={[
            { value: 'global', label: 'Dùng chung', count: globalSkills.length },
            { value: 'project', label: 'Của dự án', count: projectSkills.length },
            { value: 'all', label: 'Tất cả', count: skills.length }
          ]}
        />
        {!isEmpty && (
          <div className="flex min-w-0 flex-1 basis-80 items-center gap-2">
            <div className="relative min-w-0 max-w-96 flex-1">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute left-2.5 top-2 h-4 w-4 text-faint"
              />
              <input
                type="text"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value)
                  setDetailOpen(false)
                }}
                placeholder={t('skills.searchPlaceholder')}
                aria-label="Tìm kỹ năng"
                className="pane-input truncate pl-8!"
              />
            </div>
            <div className="w-36 shrink-0 @lg/page:w-44">
              <Select
                aria-label="Lọc theo nhóm"
                value={activeCategory}
                onChange={(category) => {
                  setSelectedCategory(category)
                  setDetailOpen(false)
                }}
                options={[
                  { value: 'ALL', label: t('skills.allCategories') },
                  ...categories.map((cat) => ({ value: cat, label: cat }))
                ]}
              />
            </div>
          </div>
        )}
      </div>

      {importFeedback && (
        <PaneNotice tone={importFeedback.type === 'err' ? 'error' : 'plain'}>
          <span className="min-w-0 flex-1 py-1.5 pl-1">{importFeedback.text}</span>
          <IconButton label="Đóng thông báo" onClick={() => setImportFeedback(null)}>
            <X className="h-4 w-4" />
          </IconButton>
        </PaneNotice>
      )}

      {isEmpty ? (
        scopeTab === 'project' ? (
          <PaneEmpty
            title={`Dự án ${activeProject?.name ?? 'hiện tại'} chưa có kỹ năng riêng`}
            actions={
              globalSkills.length > 0 && (
                <OutlineButton onClick={() => changeScope('global')}>Xem kỹ năng dùng chung</OutlineButton>
              )
            }
          >
            Kỹ năng đặt trong thư mục <code className="font-mono text-[12px]">.agents/skills/</code> hoặc ghi
            trong tệp <code className="font-mono text-[12px]">INDEX.md</code> của dự án sẽ hiện ở đây.
          </PaneEmpty>
        ) : (
          <PaneEmpty
            title={scopeTab === 'global' ? 'Chưa có kỹ năng dùng chung' : 'Chưa có kỹ năng nào'}
            actions={
              <PrimaryButton disabled={importing} onClick={() => void handleImportGlobal()}>
                {addLabel}
              </PrimaryButton>
            }
          >
            Thêm một thư mục có tệp <code className="font-mono text-[12px]">SKILL.md</code> hoặc{' '}
            <code className="font-mono text-[12px]">INDEX.md</code> để dùng trong mọi dự án mà không phải chép
            vào từng nơi.
          </PaneEmpty>
        )
      ) : filteredSkills.length === 0 ? (
        <PaneEmpty
          title="Không tìm thấy kỹ năng nào"
          actions={
            <OutlineButton
              onClick={() => {
                setQuery('')
                setSelectedCategory('ALL')
              }}
            >
              Bỏ bộ lọc
            </OutlineButton>
          }
        />
      ) : (
        <div className="flex min-h-0 flex-1">
          <ul
            aria-label="Danh sách kỹ năng"
            className={`@container/list min-h-0 w-full overflow-y-auto bg-surface @min-[44rem]/page:block @min-[44rem]/page:w-72 @min-[44rem]/page:shrink-0 @min-[44rem]/page:border-r @min-[44rem]/page:border-line @5xl/page:w-[26rem] ${
              detailOpen ? 'hidden' : ''
            }`}
          >
            {filteredSkills.map((sk) => {
              const selected = previewSkill?.id === sk.id
              return (
                <li key={sk.id} className="border-b border-line">
                  <button
                    type="button"
                    aria-pressed={selected}
                    onClick={() => {
                      setPreviewSkill(sk)
                      setDetailOpen(true)
                    }}
                    className={`flex w-full gap-3 px-4 py-3 text-left transition-colors duration-150 focus-visible:-outline-offset-2 ${
                      selected ? '@min-[44rem]/page:bg-sunken' : ''
                    } hover:bg-sunken`}
                  >
                    {hasCodes && (
                      <span className="tabular w-5 shrink-0 text-[13px] leading-5 text-muted">
                        {skillCode(sk)}
                      </span>
                    )}
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] font-medium leading-5 text-ink">
                        {sk.title}
                      </span>
                      <span className="flex gap-4 text-[12px] leading-5 text-muted">
                        <span className="min-w-0 flex-1 truncate">{sk.description}</span>
                        <span className="hidden max-w-[45%] shrink-0 truncate @sm/list:block">{sk.category}</span>
                      </span>
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>

          <div
            className={`min-h-0 min-w-0 flex-1 overflow-y-auto @min-[44rem]/page:block ${detailOpen ? '' : 'hidden'}`}
          >
            {previewSkill && (
              <SkillDetail
                key={previewSkill.id}
                skill={previewSkill}
                projectPath={activeProject?.path ?? ''}
                projectName={activeProject?.name}
                onUse={() => createNewConversation(previewSkill)}
                onBack={() => setDetailOpen(false)}
              />
            )}
          </div>
        </div>
      )}
    </div>
  )
}
