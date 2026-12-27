import edition from '@ehub/edition'
import { lazy, Suspense, useState } from 'react'
import { File, FileCode2, FileSpreadsheet, FileText, FolderOpen, Image as ImageIcon, Loader2, PenLine, X } from 'lucide-react'
import type { DocKind } from '@ehub/shared/types'
import { useAppStore } from '../../stores/useAppStore'
import { DocxViewer } from './DocxViewer'
import { ExcelEditor } from './ExcelEditor'

// Univer nặng (~vài MB) → chỉ nạp khi mở bảng tính.
const UniverSheetEditor = lazy(() =>
  import('./UniverSheetEditor').then((m) => ({ default: m.UniverSheetEditor }))
)
import { TextMarkdownEditor } from './TextMarkdownEditor'
import { LiveDraftView } from './LiveDraftView'
import { LIVE_DRAFT_TAB_ID } from '../../utils/liveDraft'
import { BarButton, BarMeta, OutlineButton, PaneBar, PaneEmpty, PaneNotice, PrimaryButton } from '../ui/controls'

interface DocumentStudioTabProps {
  isLight: boolean
}

function KindIcon({ kind }: { kind: DocKind }): React.JSX.Element {
  const Icon =
    kind === 'excel'
      ? FileSpreadsheet
      : kind === 'image'
        ? ImageIcon
        : kind === 'json'
          ? FileCode2
          : kind === 'unknown'
            ? File
            : FileText
  return <Icon className="h-4 w-4 shrink-0 text-muted" />
}

/** Một tệp đang mở: chọn để xem, dấu × để đóng. */
function DocTab({
  title,
  hint,
  icon,
  selected,
  onSelect,
  onClose
}: {
  title: string
  hint: string
  icon: React.JSX.Element
  selected: boolean
  onSelect: () => void
  onClose: () => void
}): React.JSX.Element {
  return (
    <div
      ref={(el) => {
        // Tệp vừa mở có thể nằm ngoài khung khi có nhiều tệp.
        if (el && selected) el.scrollIntoView({ block: 'nearest', inline: 'nearest' })
      }}
      className={`group flex h-full max-w-60 shrink-0 items-center gap-1 border-b border-r border-r-line pl-3 pr-1.5 text-[13px] transition-colors ${
        selected
          ? 'border-b-surface bg-surface font-medium text-ink'
          : 'border-b-line text-muted hover:bg-canvas hover:text-ink'
      }`}
    >
      <button
        type="button"
        role="tab"
        aria-selected={selected}
        title={hint}
        onClick={onSelect}
        className={`flex h-full min-w-0 items-center gap-2 transition-opacity ${
          selected ? '' : 'opacity-60 group-hover:opacity-100 focus-visible:opacity-100'
        }`}
      >
        {icon}
        <span className="truncate">{title}</span>
      </button>
      <button
        type="button"
        aria-label={`Đóng ${title}`}
        onClick={onClose}
        className={`press flex h-6 w-6 shrink-0 items-center justify-center rounded-[4px] text-muted hover:bg-sunken hover:text-ink focus-visible:opacity-100 group-hover:opacity-100 ${
          selected ? '' : 'opacity-0'
        }`}
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  )
}

export function DocumentStudioTab({ isLight }: DocumentStudioTabProps): React.JSX.Element {
  const {
    projects,
    activeProjectId,
    openedDocs,
    activeDocPath,
    liveDraft,
    dismissLiveDraft,
    docLoadingError,
    openLoadedDocInStudio,
    setActiveDocPath,
    setDocLoadingError,
    closeDocTab,
    openFileInStudio,
    refreshActiveDoc,
    sendFileToChatComposer
  } = useAppStore()

  const activeProject = projects.find((p) => p.id === activeProjectId)
  const isLiveDraftSelected = Boolean(liveDraft && activeDocPath === LIVE_DRAFT_TAB_ID)
  const activeDoc = isLiveDraftSelected
    ? null
    : (openedDocs.find((d) => d.path === activeDocPath) ?? null)

  const [opening, setOpening] = useState(false)
  const [isDragging, setIsDragging] = useState(false)
  const [creatingKind, setCreatingKind] = useState<'markdown' | 'docx' | 'excel' | null>(null)
  const [newFileName, setNewFileName] = useState('')
  const [createError, setCreateError] = useState<string | null>(null)

  const handlePickOpen = async (): Promise<void> => {
    setOpening(true)
    setDocLoadingError(null)
    try {
      const docs = await window.googleAI.pickOpenDocument(activeProject?.path)
      if (docs && docs.length > 0) {
        for (const doc of docs) {
          openLoadedDocInStudio(doc)
        }
      }
    } catch (err) {
      setDocLoadingError(
        err instanceof Error ? err.message : 'Không thể mở tệp đã chọn.'
      )
    } finally {
      setOpening(false)
    }
  }

  const handleDropFiles = async (e: React.DragEvent<HTMLDivElement>): Promise<void> => {
    e.preventDefault()
    setIsDragging(false)
    const files = Array.from(e.dataTransfer.files)
    for (const f of files) {
      const filePath = (f as File & { path?: string }).path
      if (filePath) {
        await openFileInStudio(filePath)
      }
    }
  }

  const handleCreateDoc = async (): Promise<void> => {
    if (!creatingKind || !activeProject || !newFileName.trim()) return
    setCreateError(null)
    try {
      const doc = await window.googleAI.createDocument(
        activeProject.path,
        newFileName.trim(),
        creatingKind
      )
      openLoadedDocInStudio(doc)
      setCreatingKind(null)
      setNewFileName('')
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : 'Không thể tạo tệp mới.')
    }
  }

  const askAi = (doc: { path: string; name: string }, text: string, type: 'file' | 'image' = 'file'): void =>
    sendFileToChatComposer({ type, path: doc.path, name: doc.name }, text)
  const startCreate = (kind: 'docx' | 'excel'): void => {
    setCreatingKind(kind)
    setNewFileName(kind === 'docx' ? 'bao-cao-moi.docx' : 'bang-tong-hop.xlsx')
    setCreateError(null)
  }
  const hasTabs = Boolean(liveDraft) || openedDocs.length > 0

  return (
    <div
      className="relative flex min-h-0 flex-1 flex-col"
      onDragOver={(e) => {
        e.preventDefault()
        setIsDragging(true)
      }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={(e) => void handleDropFiles(e)}
    >
      {isDragging && (
        <div className="pointer-events-none absolute inset-2 z-30 flex items-center justify-center rounded-lg border-2 border-dashed border-brand bg-surface/90 text-[13px] text-ink">
          Thả tệp vào đây để mở
        </div>
      )}

      {/* Các tệp đang mở */}
      {hasTabs && (
        <div className="flex h-10 shrink-0 items-stretch border-b border-line bg-sunken">
          <div role="tablist" aria-label="Tệp đang mở" className="-mb-px flex min-w-0 flex-1 items-stretch overflow-x-auto overflow-y-hidden [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {liveDraft && (
              <DocTab
                title={liveDraft.title}
                hint={`Bản nháp: ${liveDraft.title}`}
                icon={
                  liveDraft.streaming ? (
                    <Loader2 className="h-4 w-4 shrink-0 animate-spin text-brand" />
                  ) : (
                    <PenLine className="h-4 w-4 shrink-0 text-muted" />
                  )
                }
                selected={isLiveDraftSelected}
                onSelect={() => setActiveDocPath(LIVE_DRAFT_TAB_ID)}
                onClose={dismissLiveDraft}
              />
            )}
            {openedDocs.map((doc) => (
              <DocTab
                key={doc.path}
                title={doc.name}
                hint={doc.path}
                icon={<KindIcon kind={doc.kind} />}
                selected={doc.path === activeDocPath}
                onSelect={() => setActiveDocPath(doc.path)}
                onClose={() => closeDocTab(doc.path)}
              />
            ))}
          </div>
          <BarButton
            onClick={() => void handlePickOpen()}
            disabled={opening}
            title="Mở tệp Word, Excel, PDF hoặc văn bản"
            className="mx-1 self-center"
          >
            {opening ? <Loader2 className="h-4 w-4 animate-spin" /> : <FolderOpen className="h-4 w-4" />}
            Mở tệp
          </BarButton>
        </div>
      )}

      {docLoadingError && (
        <PaneNotice tone="error">
          <span className="min-w-0 flex-1 break-words">{docLoadingError}</span>
          <button
            type="button"
            aria-label="Ẩn thông báo"
            onClick={() => setDocLoadingError(null)}
            className="shrink-0 rounded-[4px]"
          >
            <X className="h-4 w-4" />
          </button>
        </PaneNotice>
      )}

      {isLiveDraftSelected && liveDraft ? (
        <LiveDraftView draft={liveDraft} />
      ) : !activeDoc ? (
        <PaneEmpty
          title="Chưa mở văn bản nào"
          actions={
            <>
              <PrimaryButton onClick={() => void handlePickOpen()} disabled={opening}>
                {opening && <Loader2 className="h-4 w-4 animate-spin" />}
                Mở tệp
              </PrimaryButton>
              {activeProject && (
                <>
                  <OutlineButton onClick={() => startCreate('docx')}>Tạo tệp Word</OutlineButton>
                  <OutlineButton onClick={() => startCreate('excel')}>Tạo bảng tính</OutlineButton>
                </>
              )}
              {creatingKind && (
                <form
                  className="mt-3 w-full"
                  onSubmit={(e) => {
                    e.preventDefault()
                    void handleCreateDoc()
                  }}
                >
                  <label className="block text-[13px]">
                    <span className="mb-1.5 block text-ink">Tên tệp mới</span>
                    <input
                      autoFocus
                      type="text"
                      value={newFileName}
                      onChange={(e) => setNewFileName(e.target.value)}
                      aria-invalid={Boolean(createError)}
                      className="pane-input"
                    />
                  </label>
                  {createError && <p className="mt-1 text-[12px] text-danger">{createError}</p>}
                  <div className="mt-2 flex justify-end gap-1">
                    <BarButton onClick={() => setCreatingKind(null)}>Hủy</BarButton>
                    <PrimaryButton type="submit" disabled={!newFileName.trim()}>
                      Tạo
                    </PrimaryButton>
                  </div>
                </form>
              )}
            </>
          }
        >
          Văn bản AI soạn sẽ hiện ở đây. Bạn cũng có thể kéo tệp Word, Excel, PDF vào khung này để xem và sửa.
        </PaneEmpty>
      ) : activeDoc.parseError ? (
        <PaneEmpty
          title={`Không đọc được ${activeDoc.name}`}
          actions={
            <>
              <PrimaryButton onClick={() => void window.googleAI.openPath(activeDoc.path)}>
                Mở bằng ứng dụng khác
              </PrimaryButton>
              <OutlineButton onClick={() => void refreshActiveDoc()}>Tải lại</OutlineButton>
              <OutlineButton
                onClick={() => askAi(activeDoc, `Hãy đọc và phân tích tệp "${activeDoc.name}" giúp tôi.`)}
              >
                Gửi {edition.productName} xử lý
              </OutlineButton>
            </>
          }
        >
          {activeDoc.parseError}
        </PaneEmpty>
      ) : activeDoc.kind === 'excel' && activeDoc.workbook ? (
        <Suspense
          fallback={
            <div className="flex flex-1 items-center justify-center text-[13px] text-muted">Đang mở bảng tính…</div>
          }
        >
          <UniverSheetEditor doc={activeDoc} workbook={activeDoc.workbook} isLight={isLight} />
        </Suspense>
      ) : activeDoc.kind === 'excel' ? (
        <ExcelEditor doc={activeDoc} />
      ) : activeDoc.kind === 'docx' ? (
        <DocxViewer doc={activeDoc} />
      ) : activeDoc.kind === 'pdf' && activeDoc.dataUrl ? (
        <div className="flex min-h-0 flex-1 flex-col">
          <PaneBar label="Công cụ PDF">
            <BarMeta>PDF, chỉ xem</BarMeta>
            <span className="flex-1" />
            <BarButton
              onClick={() => askAi(activeDoc, `Hãy đọc và tóm tắt tài liệu PDF "${activeDoc.name}" giúp tôi.`)}
            >
              Hỏi AI
            </BarButton>
            <BarButton onClick={() => void window.googleAI.openPath(activeDoc.path)}>Mở bằng ứng dụng khác</BarButton>
          </PaneBar>
          <iframe src={activeDoc.dataUrl} title={activeDoc.name} className="min-h-0 w-full flex-1 bg-surface" />
        </div>
      ) : activeDoc.kind === 'image' && activeDoc.dataUrl ? (
        <div className="flex min-h-0 flex-1 flex-col">
          <PaneBar label="Công cụ ảnh">
            <BarMeta>Ảnh, chỉ xem</BarMeta>
            <span className="flex-1" />
            <BarButton
              onClick={() => askAi(activeDoc, `Hãy phân tích nội dung hình ảnh "${activeDoc.name}" giúp tôi.`, 'image')}
            >
              Hỏi AI
            </BarButton>
          </PaneBar>
          <div className="flex min-h-0 flex-1 items-center justify-center overflow-auto bg-sunken p-4">
            <img src={activeDoc.dataUrl} alt={activeDoc.name} className="max-h-full max-w-full object-contain" />
          </div>
        </div>
      ) : activeDoc.kind === 'markdown' || activeDoc.kind === 'text' || activeDoc.kind === 'json' ? (
        <TextMarkdownEditor doc={activeDoc} />
      ) : (
        <PaneEmpty
          title={`Chưa xem được ${activeDoc.name} tại đây`}
          actions={
            <>
              <PrimaryButton onClick={() => void window.googleAI.openPath(activeDoc.path)}>
                Mở bằng ứng dụng khác
              </PrimaryButton>
              <OutlineButton onClick={() => askAi(activeDoc, `Hãy hỗ trợ xử lý tệp "${activeDoc.name}".`)}>
                Gửi {edition.productName} xử lý
              </OutlineButton>
            </>
          }
        >
          Định dạng {activeDoc.ext || 'này'} cần mở bằng ứng dụng trên máy.
        </PaneEmpty>
      )}
    </div>
  )
}
