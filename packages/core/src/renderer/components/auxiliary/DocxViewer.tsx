import { useEffect, useState } from 'react'
import { Loader2 } from 'lucide-react'
import type { OpenedDocument } from '@ehub/shared/types'
import { useAppStore } from '../../stores/useAppStore'
import { ActionMenu, BarButton, BarMeta, PaneBar, PaneNotice, PrimaryButton, Segmented } from '../ui/controls'

interface DocxViewerProps {
  doc: OpenedDocument
}

export function DocxViewer({ doc }: DocxViewerProps): React.JSX.Element {
  const { refreshActiveDoc, openFileInStudio, sendFileToChatComposer } = useAppStore()
  const [mode, setMode] = useState<'preview' | 'quick-edit'>('preview')
  const [draftText, setDraftText] = useState(doc.docxPlainText ?? '')
  const [exporting, setExporting] = useState(false)
  const [exportedNotice, setExportedNotice] = useState<string | null>(null)

  useEffect(() => {
    setDraftText(doc.docxPlainText ?? '')
    setMode('preview')
  }, [doc.path, doc.mtimeMs, doc.docxPlainText])

  const wordCount = draftText.trim() ? draftText.trim().split(/\s+/).length : 0

  const handleExportNewDocx = async (): Promise<void> => {
    setExporting(true)
    try {
      const dir = doc.path.replace(/[\\/][^\\/]+$/, '')
      const base = doc.name.replace(/\.docx$/i, '')
      const res = await window.googleAI.exportDocx(`${base}-ban-sua.docx`, dir, draftText)
      if (res) {
        setExportedNotice(`Đã xuất: ${res.path.split(/[\\/]/).pop()}`)
        setTimeout(() => setExportedNotice(null), 2500)
        await openFileInStudio(res.path)
      }
    } finally {
      setExporting(false)
    }
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <PaneBar label="Công cụ Word">
        <Segmented
          label="Cách xem"
          value={mode}
          onChange={setMode}
          options={[
            { value: 'preview', label: 'Bản in' },
            { value: 'quick-edit', label: 'Sửa nhanh' }
          ]}
        />
        <BarMeta className="ml-2 @max-[440px]:hidden">{wordCount.toLocaleString('vi-VN')} từ</BarMeta>
        <span className="flex-1" />
        {mode === 'preview' && (
          <BarButton
            onClick={() =>
              sendFileToChatComposer(
                { type: 'file', path: doc.path, name: doc.name },
                `Hãy rà soát nội dung, văn phong, căn cứ pháp lý và thể thức Nghị định 30/2020/NĐ-CP của văn bản "${doc.name}".`
              )
            }
            title="Đưa văn bản vào khung chat để AI rà soát"
          >
            Hỏi AI
          </BarButton>
        )}
        <ActionMenu
          label="Việc khác với tệp này"
          items={[
            { label: 'Tải lại tệp', hint: 'Tải lại sau khi chỉnh sửa trong Word', onSelect: () => void refreshActiveDoc() },
            { label: 'Mở thư mục chứa tệp', onSelect: () => void window.googleAI.revealInExplorer(doc.path) },
            ...(mode === 'quick-edit'
              ? [{ label: 'Mở bằng Word', onSelect: () => void window.googleAI.openPath(doc.path) }]
              : [])
          ]}
        />
        {mode === 'preview' ? (
          <PrimaryButton
            onClick={() => void window.googleAI.openPath(doc.path)}
            title="Mở tệp bằng Microsoft Word, giữ nguyên định dạng"
          >
            Mở bằng Word
          </PrimaryButton>
        ) : (
          <PrimaryButton onClick={() => void handleExportNewDocx()} disabled={exporting}>
            {exporting && <Loader2 className="h-4 w-4 animate-spin" />}
            Lưu bản mới
          </PrimaryButton>
        )}
      </PaneBar>

      {exportedNotice && <PaneNotice>{exportedNotice}</PaneNotice>}

      {mode === 'preview' ? (
        <div className="min-h-0 flex-1 overflow-y-auto bg-sunken px-4 py-5">
          <div className="mx-auto min-h-[620px] max-w-[740px] rounded-[2px] bg-white px-10 py-9 shadow-card">
            <div
              className="docx-paper"
              dangerouslySetInnerHTML={{
                __html:
                  doc.htmlPreview ||
                  '<p style="color:#667085">Tệp Word chưa có nội dung văn bản.</p>'
              }}
            />
          </div>
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col">
          <PaneNotice>
            Lưu thành tệp Word mới theo thể thức Nghị định 30. Tệp có bảng hoặc bố cục phức tạp thì nên mở bằng Word để
            giữ nguyên định dạng.
          </PaneNotice>
          <textarea
            value={draftText}
            onChange={(e) => setDraftText(e.target.value)}
            aria-label="Nội dung văn bản"
            className="min-h-0 flex-1 resize-none bg-surface p-5 font-serif text-[15px] leading-relaxed text-ink outline-none"
          />
        </div>
      )}

      <div className="shrink-0 truncate border-t border-line bg-surface px-3 py-1.5 text-[12px] text-muted" title={doc.path}>
        {doc.path}
      </div>
    </div>
  )
}
