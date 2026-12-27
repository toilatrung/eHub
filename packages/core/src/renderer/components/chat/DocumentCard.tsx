import { useState } from 'react'
import { Loader2 } from 'lucide-react'
import { useAppStore } from '../../stores/useAppStore'
import { LIVE_DRAFT_TAB_ID, countVietnameseWords } from '../../utils/liveDraft'
import { markdownToPlainText } from '../../utils/markdownBreaks'
import { BarButton, OutlineButton } from '../ui/controls'

interface DocumentCardProps {
  conversationId: string
  messageId: string
  /** Thứ tự khối egov-doc; undefined = cả câu trả lời là văn bản. */
  docIndex?: number
  title: string
  body: string
  streaming: boolean
  /** Lượt sửa từng chỗ đang chạy: `body` là văn bản đang được áp các chỗ sửa. */
  editing?: boolean
}

/**
 * Thẻ gọn thay cho toàn văn trong chat: văn bản đầy đủ nằm ở tab Tài liệu
 * (góp ý: không lặp lại văn bản ở cả hai nơi).
 */
export function DocumentCard({
  conversationId,
  messageId,
  docIndex,
  title,
  body,
  streaming,
  editing
}: DocumentCardProps): React.JSX.Element {
  const openMessageDocument = useAppStore((s) => s.openMessageDocument)
  const openFileInStudio = useAppStore((s) => s.openFileInStudio)
  const projectPath = useAppStore((s) => s.projects.find((p) => p.id === s.activeProjectId)?.path)
  const isShown = useAppStore(
    (s) =>
      s.auxOpen &&
      s.auxTab === 'doc' &&
      s.liveDraft?.messageId === messageId &&
      (docIndex === undefined || s.liveDraft?.docIndex === docIndex)
  )
  const [copied, setCopied] = useState(false)
  const [saving, setSaving] = useState(false)
  const [note, setNote] = useState<string | null>(null)
  const words = countVietnameseWords(markdownToPlainText(body))

  const handleCopy = (): void => {
    void navigator.clipboard.writeText(markdownToPlainText(body))
    setCopied(true)
    setTimeout(() => setCopied(false), 1600)
  }

  const handleSave = async (): Promise<void> => {
    if (!projectPath || saving) return
    setSaving(true)
    setNote(null)
    try {
      const saved = await window.googleAI.saveDraftDocx(projectPath, title || 'Van ban', body)
      setNote(`Đã lưu: ${saved.path}`)
      await openFileInStudio(saved.path)
    } catch (err) {
      setNote(err instanceof Error ? err.message : 'Không lưu được tệp Word.')
    } finally {
      setSaving(false)
    }
  }

  const status = streaming ? (editing ? 'Đang sửa' : 'Đang soạn') : 'Đã soạn xong'

  return (
    <div className="rounded-lg border border-line-strong bg-surface py-3 pl-4 pr-3">
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <div className="truncate text-[15px] font-medium text-ink" title={title}>
            {title || 'Văn bản'}
          </div>
          <div className="tabular mt-0.5 flex items-center gap-1.5 text-[12px] text-muted">
            {streaming && <Loader2 className="h-3.5 w-3.5 animate-spin text-brand" />}
            {status}, {words.toLocaleString('vi-VN')} từ
          </div>
        </div>
        <OutlineButton
          disabled={isShown}
          onClick={() =>
            editing
              ? useAppStore.setState({ auxOpen: true, auxTab: 'doc', activeDocPath: LIVE_DRAFT_TAB_ID })
              : openMessageDocument(conversationId, messageId, docIndex)
          }
        >
          {isShown ? 'Đang mở' : 'Mở văn bản'}
        </OutlineButton>
      </div>
      {!streaming && (
        <div className="-ml-2.5 mt-1 flex items-center gap-1">
          <BarButton
            disabled={saving || !projectPath}
            onClick={() => void handleSave()}
            title="Lưu thành tệp Word trong thư mục Van-ban của dự án"
          >
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            Lưu Word
          </BarButton>
          <BarButton onClick={handleCopy}>{copied ? 'Đã chép' : 'Sao chép'}</BarButton>
        </div>
      )}
      {note && <div className="mt-1 break-words text-[12px] text-muted">{note}</div>}
    </div>
  )
}
