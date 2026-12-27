import { useMemo, useState } from 'react'
import { X } from 'lucide-react'
import { addDocVersion, diffLines } from '@ehub/shared/docVersions'
import { useAppStore } from '../../stores/useAppStore'
import { IconButton, OutlineButton } from '../ui/controls'

interface Props {
  conversationId: string
  /** Nội dung đang hiển thị (phiên bản hiện tại). */
  current: string
  onClose: () => void
}

/** Danh sách phiên bản cũ của văn bản trong hội thoại: xem thay đổi so với bản hiện tại, khôi phục. */
export function DocVersionPanel({ conversationId, current, onClose }: Props): React.JSX.Element {
  const versions = useAppStore((s) => s.conversations.find((c) => c.id === conversationId)?.docVersions ?? [])
  const updateLiveDraftContent = useAppStore((s) => s.updateLiveDraftContent)
  const [selectedId, setSelectedId] = useState<string | null>(versions[versions.length - 1]?.id ?? null)
  const selected = versions.find((v) => v.id === selectedId) ?? null
  const diff = useMemo(() => (selected ? diffLines(selected.content, current) : []), [selected, current])

  return (
    <section aria-label="Phiên bản của văn bản" className="shrink-0 border-b border-line bg-surface text-[13px]">
      <div className="flex items-center gap-1 px-3 py-2">
        <div className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto">
          {versions.map((v, i) => (
            <button
              key={v.id}
              type="button"
              aria-pressed={v.id === selectedId}
              onClick={() => setSelectedId(v.id)}
              className={`press tabular h-8 shrink-0 rounded-md px-2.5 ${
                v.id === selectedId ? 'bg-sunken text-ink' : 'text-muted hover:bg-sunken hover:text-ink'
              }`}
            >
              Bản {i + 1}, {new Date(v.createdAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}
            </button>
          ))}
          <span className="shrink-0 px-2 text-[12px] text-muted">so với bản {versions.length + 1} đang mở</span>
        </div>
        <IconButton label="Đóng phiên bản" onClick={onClose}>
          <X className="h-4 w-4" />
        </IconButton>
      </div>
      {selected && (
        <>
          <div className="max-h-56 overflow-auto border-y border-line bg-canvas px-3 py-2 leading-relaxed">
            {diff.every((d) => d.type === 'same') ? (
              <div className="text-muted">Giống bản đang mở.</div>
            ) : (
              diff.map((d, i) => (
                <div
                  key={i}
                  className={`flex gap-2 px-1 ${
                    d.type === 'add'
                      ? 'bg-ok-soft text-ok'
                      : d.type === 'del'
                        ? 'bg-danger-soft text-danger line-through'
                        : 'text-muted'
                  }`}
                >
                  <span aria-hidden="true" className="w-3 shrink-0 select-none text-center">
                    {d.type === 'add' ? '+' : d.type === 'del' ? '−' : ''}
                  </span>
                  <span className="min-w-0 break-words">{d.text || ' '}</span>
                </div>
              ))
            )}
          </div>
          <div className="flex items-center justify-between gap-3 px-3 py-2">
            <span className="text-[12px] text-muted">Xanh là phần mới thêm, đỏ là phần bản đang mở không còn.</span>
            <OutlineButton
              onClick={() => {
                // Giữ lại bản hiện tại trước khi quay lại, để không mất.
                useAppStore.setState((st) => ({
                  conversations: st.conversations.map((c) =>
                    c.id === conversationId
                      ? { ...c, docVersions: addDocVersion(c.docVersions, { title: selected.title, content: current }, Date.now()) }
                      : c
                  )
                }))
                updateLiveDraftContent(selected.content)
                onClose()
              }}
            >
              Quay lại bản này
            </OutlineButton>
          </div>
        </>
      )}
    </section>
  )
}
