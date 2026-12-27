import { useEffect, useState } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import type { OpenedDocument } from '@ehub/shared/types'
import { useAppStore } from '../../stores/useAppStore'
import { ActionMenu, BarButton, BarMeta, PaneBar, PaneNotice, PrimaryButton, Segmented } from '../ui/controls'

interface TextMarkdownEditorProps {
  doc: OpenedDocument
}

export function TextMarkdownEditor({ doc }: TextMarkdownEditorProps): React.JSX.Element {
  const { refreshActiveDoc, openFileInStudio, sendFileToChatComposer } = useAppStore()
  const [content, setContent] = useState(doc.textContent ?? '')
  const [viewMode, setViewMode] = useState<'edit' | 'preview' | 'split'>(
    doc.kind === 'markdown' ? 'split' : 'edit'
  )
  const [dirty, setDirty] = useState(false)
  const [saving, setSaving] = useState(false)
  const [savedToast, setSavedToast] = useState(false)
  const [jsonError, setJsonError] = useState<string | null>(null)

  useEffect(() => {
    setContent(doc.textContent ?? '')
    setDirty(false)
    setJsonError(null)
    setViewMode(doc.kind === 'markdown' ? 'split' : 'edit')
  }, [doc.path, doc.mtimeMs, doc.textContent, doc.kind])

  const handleChange = (val: string): void => {
    setContent(val)
    setDirty(true)
    if (doc.kind === 'json') {
      try {
        JSON.parse(val)
        setJsonError(null)
      } catch (err) {
        setJsonError(err instanceof Error ? err.message : 'JSON không hợp lệ')
      }
    }
  }

  const handleSave = async (): Promise<void> => {
    setSaving(true)
    try {
      await window.googleAI.saveTextDocument(doc.path, content)
      setDirty(false)
      setSavedToast(true)
      setTimeout(() => setSavedToast(false), 1800)
    } finally {
      setSaving(false)
    }
  }

  const handleExportDocx = async (): Promise<void> => {
    const dir = doc.path.replace(/[\\/][^\\/]+$/, '')
    const base = doc.name.replace(/\.[^.]+$/, '')
    const res = await window.googleAI.exportDocx(`${base}.docx`, dir, content)
    if (res) {
      await openFileInStudio(res.path)
    }
  }

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent): void => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault()
        void handleSave()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  })

  const wordCount = content.trim() ? content.trim().split(/\s+/).length : 0
  const lineCount = content.split(/\r?\n/).length

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <PaneBar label="Công cụ văn bản">
        {doc.kind === 'markdown' && (
          <Segmented
            label="Cách xem"
            value={viewMode}
            onChange={setViewMode}
            options={[
              { value: 'edit', label: 'Sửa' },
              { value: 'split', label: 'Song song' },
              { value: 'preview', label: 'Xem' }
            ]}
          />
        )}
        <BarMeta className={doc.kind === 'markdown' ? 'ml-2 @max-[440px]:hidden' : ''}>
          {savedToast ? 'Đã lưu' : dirty ? 'Chưa lưu' : `${wordCount.toLocaleString('vi-VN')} từ`}
        </BarMeta>
        <span className="flex-1" />
        <BarButton
          onClick={() =>
            sendFileToChatComposer(
              { type: 'file', path: doc.path, name: doc.name },
              `Hãy rà soát và góp ý chỉnh sửa cho tài liệu "${doc.name}" giúp tôi.`
            )
          }
        >
          Hỏi AI
        </BarButton>
        <ActionMenu
          label="Việc khác với tệp này"
          items={[
            ...(doc.kind === 'markdown' || doc.kind === 'text'
              ? [
                  {
                    label: 'Xuất tệp Word',
                    hint: 'Times New Roman cỡ 14, lề theo Nghị định 30',
                    onSelect: () => void handleExportDocx()
                  }
                ]
              : []),
            { label: 'Tải lại tệp', onSelect: () => void refreshActiveDoc() }
          ]}
        />
        <PrimaryButton onClick={() => void handleSave()} disabled={saving || !dirty} title="Lưu (Ctrl S)">
          Lưu
        </PrimaryButton>
      </PaneBar>

      {jsonError && <PaneNotice tone="error">Lỗi cú pháp JSON: {jsonError}</PaneNotice>}

      {/* Editor / Preview Area */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {(viewMode === 'edit' || viewMode === 'split') && (
          <textarea
            value={content}
            onChange={(e) => handleChange(e.target.value)}
            spellCheck={false}
            aria-label="Nội dung tệp"
            className={`min-h-0 flex-1 resize-none bg-surface p-4 text-[13px] leading-relaxed text-ink outline-none ${
              doc.kind === 'json' ? 'font-mono' : 'font-sans'
            } ${viewMode === 'split' ? 'border-r border-line' : ''}`}
          />
        )}

        {(viewMode === 'preview' || viewMode === 'split') && doc.kind === 'markdown' && (
          <div
            className="min-h-0 flex-1 overflow-y-auto bg-canvas p-4"
          >
            <div className="markdown-body text-sm">
              <ReactMarkdown remarkPlugins={[remarkGfm]}>{content}</ReactMarkdown>
            </div>
          </div>
        )}
      </div>

      <div className="flex shrink-0 items-center justify-between gap-3 border-t border-line bg-surface px-3 py-1.5 text-[12px] text-muted">
        <span className="truncate" title={doc.path}>
          {doc.path}
        </span>
        <span className="tabular shrink-0">{lineCount} dòng</span>
      </div>
    </div>
  )
}
