import edition from '@ehub/edition'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { ChevronRight, File, FileSpreadsheet, FileText, FolderOpen, RefreshCw } from 'lucide-react'
import type { AiWorkDirInfo, GitFileChange, WorkspaceEntry } from '@ehub/shared/types'
import { useAppStore } from '../../stores/useAppStore'
import { BarButton, BarMeta, IconButton, OutlineButton, PaneBar, PaneEmpty, PrimaryButton, Segmented } from '../ui/controls'
import { Select } from '../ui/Select'

function FileIcon({ name }: { name: string }): React.JSX.Element {
  const Icon = /\.(xlsx?|csv)$/i.test(name) ? FileSpreadsheet : /\.(docx?|md|txt|json)$/i.test(name) ? FileText : File
  return <Icon className="h-4 w-4 shrink-0 text-muted" />
}

function FileRow({ name, detail, onOpen }: { name: string; detail?: string; onOpen: () => void }): React.JSX.Element {
  return (
    <button
      type="button"
      onClick={onOpen}
      title={detail ?? name}
      className="press flex min-h-8 w-full items-center gap-2 rounded-md px-2 py-1 text-left text-[13px] text-ink hover:bg-sunken"
    >
      <FileIcon name={name} />
      <span className="min-w-0 flex-1">
        <span className="block truncate">{name}</span>
        {detail && <span className="block truncate text-[12px] text-muted">{detail}</span>}
      </span>
    </button>
  )
}

function FileGroup({
  title,
  files,
  onOpen
}: {
  title: string
  files: { name: string; fullPath: string }[]
  onOpen: (path: string) => void
}): React.JSX.Element {
  return (
    <section>
      <h3 className="mb-1 px-2 text-[13px] font-medium text-ink">{title}</h3>
      {files.length === 0 ? (
        <p className="px-2 text-[13px] text-muted">Chưa có tệp nào.</p>
      ) : (
        files.map((f) => <FileRow key={f.fullPath} name={f.name} onOpen={() => onOpen(f.fullPath)} />)
      )}
    </section>
  )
}

export function FilesDiffTab(): React.JSX.Element {
  const { projects, activeProjectId, openFileInStudio } = useAppStore()
  const activeProject = projects.find((p) => p.id === activeProjectId)

  const [subTab, setSubTab] = useState<'workdir' | 'files' | 'diff'>(
    activeProject?.hasIndexRouter ? 'workdir' : 'files'
  )

  // AI WorkDir state
  const [workDir, setWorkDir] = useState<AiWorkDirInfo | null>(null)
  const [expandedSessions, setExpandedSessions] = useState<Record<string, boolean>>({})

  // Project files state
  const [query, setQuery] = useState('')
  const [typeFilter, setTypeFilter] = useState<'all' | 'docx' | 'excel' | 'text'>('all')
  const [entries, setEntries] = useState<WorkspaceEntry[]>([])

  // Git Diff state
  const [gitChanges, setGitChanges] = useState<GitFileChange[]>([])
  const [selectedDiffPath, setSelectedDiffPath] = useState<string | null>(null)
  const [diffText, setDiffText] = useState('')

  const loadAll = useCallback(async () => {
    if (!activeProject) return
    const [wd, files, changes] = await Promise.all([
      window.googleAI.getAiWorkDir(activeProject.path),
      window.googleAI.searchWorkspace(activeProject.path, query),
      window.googleAI.getGitChanges(activeProject.path)
    ])
    setWorkDir(wd)
    setEntries(files.filter((e) => !e.isDirectory))
    setGitChanges(changes)
  }, [activeProject, query])

  useEffect(() => {
    void loadAll()
  }, [loadAll])

  const filteredFiles = useMemo(() => {
    return entries.filter((e) => {
      const lower = e.name.toLowerCase()
      if (typeFilter === 'docx') return lower.endsWith('.docx') || lower.endsWith('.doc')
      if (typeFilter === 'excel') {
        return lower.endsWith('.xlsx') || lower.endsWith('.xls') || lower.endsWith('.csv')
      }
      if (typeFilter === 'text') {
        return lower.endsWith('.md') || lower.endsWith('.txt') || lower.endsWith('.json')
      }
      return true
    })
  }, [entries, typeFilter])

  const handleSelectDiff = async (change: GitFileChange): Promise<void> => {
    if (!activeProject) return
    setSelectedDiffPath(change.path)
    const text = await window.googleAI.getGitFileDiff(activeProject.path, change.path)
    setDiffText(text)
  }

  const handlePickAiWorkDir = async (): Promise<void> => {
    if (!activeProject) return
    const info = await window.googleAI.pickAiWorkDir(activeProject.path)
    if (info) setWorkDir(info)
  }

  const openFile = (path: string): void => void openFileInStudio(path)

  if (!activeProject) {
    return <PaneEmpty title="Chưa chọn dự án">Chọn một dự án ở thanh bên trái để xem hồ sơ và tệp của dự án đó.</PaneEmpty>
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <PaneBar label="Hồ sơ của dự án">
        <Segmented
          label="Nhóm tệp"
          value={subTab}
          onChange={setSubTab}
          options={[
            { value: 'workdir', label: 'Hồ sơ việc' },
            { value: 'files', label: 'Tệp dự án' },
            { value: 'diff', label: 'Thay đổi', count: gitChanges.length }
          ]}
        />
        <span className="flex-1" />
        <IconButton label="Tải lại danh sách" onClick={() => void loadAll()}>
          <RefreshCw className="h-4 w-4" />
        </IconButton>
      </PaneBar>

      {subTab === 'workdir' &&
        (!workDir?.configured ? (
          <PaneEmpty
            title="Chưa chọn thư mục làm việc AI"
            actions={<PrimaryButton onClick={() => void handlePickAiWorkDir()}>Chọn thư mục</PrimaryButton>}
          >
            Đây là thư mục chứa quy tắc, kiến thức và hồ sơ từng việc. {edition.productName} đọc và lưu kết quả vào đó.
          </PaneEmpty>
        ) : (
          <div className="min-h-0 flex-1 overflow-y-auto px-2 py-3">
            <div className="mb-4 flex items-center gap-1 pl-2">
              <BarMeta className="flex-1">
                <span title={workDir.folderPath ?? undefined}>{workDir.folderPath}</span>
              </BarMeta>
              <IconButton
                label="Mở trong File Explorer"
                onClick={() => workDir.folderPath && void window.googleAI.openPath(workDir.folderPath)}
              >
                <FolderOpen className="h-4 w-4" />
              </IconButton>
              <BarButton onClick={() => void handlePickAiWorkDir()}>Đổi thư mục</BarButton>
            </div>

            <div className="space-y-5">
              <section>
                <h3 className="mb-1 px-2 text-[13px] font-medium text-ink">Hồ sơ theo ngày</h3>
                {workDir.sessions.length === 0 ? (
                  <p className="px-2 text-[13px] text-muted">
                    Chưa có hồ sơ nào. Khi bắt đầu xử lý việc, {edition.productName} tạo thư mục theo ngày tại đây.
                  </p>
                ) : (
                  workDir.sessions.map((sess) => {
                    const isExpanded = expandedSessions[sess.fullPath] ?? true
                    return (
                      <div key={sess.fullPath}>
                        <button
                          type="button"
                          aria-expanded={isExpanded}
                          onClick={() => setExpandedSessions((prev) => ({ ...prev, [sess.fullPath]: !isExpanded }))}
                          className="press flex h-8 w-full items-center gap-2 rounded-md px-2 text-left text-[13px] text-ink hover:bg-sunken"
                        >
                          <ChevronRight
                            className={`h-4 w-4 shrink-0 text-muted transition-transform duration-150 ${isExpanded ? 'rotate-90' : ''}`}
                          />
                          <span className="min-w-0 flex-1 truncate">{sess.name}</span>
                          <span className="tabular shrink-0 text-[12px] text-muted">{sess.files.length} tệp</span>
                        </button>
                        {isExpanded && sess.files.length > 0 && (
                          <div className="ml-4 border-l border-line pl-2">
                            {sess.files.map((f) => (
                              <FileRow key={f.fullPath} name={f.relativePath} onOpen={() => openFile(f.fullPath)} />
                            ))}
                          </div>
                        )}
                      </div>
                    )
                  })
                )}
              </section>
              <FileGroup title="Quy tắc" files={workDir.rulesFiles} onOpen={openFile} />
              <FileGroup title="Kiến thức" files={workDir.knowledgeFiles} onOpen={openFile} />
            </div>
          </div>
        ))}

      {subTab === 'files' && (
        <div className="flex min-h-0 flex-1 flex-col">
          <div className="flex shrink-0 gap-2 px-3 py-3">
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm tên tệp"
              aria-label="Tìm tên tệp trong dự án"
              className="pane-input min-w-0 flex-1"
            />
            <Select
              aria-label="Loại tệp"
              value={typeFilter}
              onChange={setTypeFilter}
              options={[
                { value: 'all', label: 'Mọi loại tệp' },
                { value: 'docx', label: 'Word' },
                { value: 'excel', label: 'Bảng tính' },
                { value: 'text', label: 'Văn bản thuần' }
              ]}
              className="w-36 shrink-0"
            />
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-3">
            {filteredFiles.length === 0 ? (
              <p className="px-2 text-[13px] text-muted">Không có tệp nào khớp.</p>
            ) : (
              filteredFiles.map((entry) => (
                <FileRow
                  key={entry.fullPath}
                  name={entry.name}
                  detail={entry.relativePath !== entry.name ? entry.relativePath : undefined}
                  onOpen={() => openFile(entry.fullPath)}
                />
              ))
            )}
          </div>
        </div>
      )}

      {subTab === 'diff' &&
        (gitChanges.length === 0 ? (
          <PaneEmpty title="Chưa có tệp nào thay đổi">
            Khi AI sửa hoặc tạo tệp trong kho Git của dự án, danh sách thay đổi hiện ở đây.
          </PaneEmpty>
        ) : (
          <>
            <div className="max-h-48 shrink-0 overflow-y-auto border-b border-line px-2 py-2">
              {gitChanges.map((change) => {
                const active = selectedDiffPath === change.path
                const removed = change.status.includes('D')
                const added = change.status.includes('?') || change.status.includes('A')
                return (
                  <button
                    key={change.path}
                    type="button"
                    aria-pressed={active}
                    onClick={() => void handleSelectDiff(change)}
                    className={`press flex h-8 w-full items-center gap-2 rounded-md px-2 text-left text-[13px] text-ink ${
                      active ? 'bg-sunken' : 'hover:bg-sunken'
                    }`}
                  >
                    <FileIcon name={change.path} />
                    <span className="min-w-0 flex-1 truncate">{change.path}</span>
                    <span className={`shrink-0 text-[12px] ${added ? 'text-ok' : removed ? 'text-danger' : 'text-muted'}`}>
                      {change.label}
                    </span>
                  </button>
                )
              })}
            </div>
            {!selectedDiffPath ? (
              <p className="p-4 text-[13px] text-muted">Chọn một tệp ở trên để xem phần đã thay đổi.</p>
            ) : (
              <>
                <div className="flex shrink-0 items-center gap-2 px-3 py-2">
                  <span className="min-w-0 flex-1 truncate text-[12px] text-muted">{selectedDiffPath}</span>
                  <OutlineButton
                    onClick={() => {
                      const hit = gitChanges.find((c) => c.path === selectedDiffPath)
                      if (hit) openFile(hit.fullPath)
                    }}
                  >
                    Mở tệp
                  </OutlineButton>
                </div>
                <div className="min-h-0 flex-1 overflow-auto border-t border-line bg-surface py-2 font-mono text-[12px] leading-relaxed">
                  {diffText
                    .split(/\r?\n/)
                    .filter((line) => !/^(diff --git|index |--- |\+\+\+ |@@)/.test(line))
                    .map((line, i) => (
                    <div
                      key={i}
                      className={`whitespace-pre-wrap break-all px-3 ${
                        line.startsWith('+')
                          ? 'bg-ok-soft text-ok'
                          : line.startsWith('-')
                            ? 'bg-danger-soft text-danger'
                            : 'text-muted'
                      }`}
                    >
                      {line || ' '}
                    </div>
                  ))}
                </div>
              </>
            )}
          </>
        ))}
    </div>
  )
}
