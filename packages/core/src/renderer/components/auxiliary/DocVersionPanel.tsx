import { useMemo, useState } from 'react'
import { addDocVersion, diffLines } from '@ehub/shared/docVersions'
import { useAppStore } from '../../stores/useAppStore'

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
    <div className="border-b border-line bg-sunken px-4 py-3 text-[12px]">
      <div className="mb-2 flex items-center justify-between">
        <span className="font-medium text-ink">Phiên bản của văn bản</span>
        <button type="button" onClick={onClose} className="text-muted hover:text-ink">
          Đóng
        </button>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {versions.map((v, i) => (
          <button
            key={v.id}
            type="button"
            onClick={() => setSelectedId(v.id)}
            className={`rounded-md border px-2 py-1 ${
              v.id === selectedId ? 'border-brand text-brand' : 'border-line text-muted hover:text-ink'
            }`}
          >
            v{i + 1} · {new Date(v.createdAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}
          </button>
        ))}
        <span className="rounded-md bg-brand/10 px-2 py-1 text-brand">v{versions.length + 1} · hiện tại</span>
      </div>
      {selected && (
        <>
          <div className="mt-2 max-h-56 overflow-auto rounded-md border border-line bg-canvas p-2 font-mono text-[11.5px] leading-5">
            {diff.every((d) => d.type === 'same') ? (
              <div className="text-muted">Giống bản hiện tại.</div>
            ) : (
              diff.map((d, i) => (
                <div
                  key={i}
                  className={
                    d.type === 'add'
                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                      : d.type === 'del'
                        ? 'bg-red-500/15 text-red-700 line-through dark:text-red-300'
                        : 'text-muted'
                  }
                >
                  {d.type === 'add' ? '+ ' : d.type === 'del' ? '− ' : '  '}
                  {d.text || ' '}
                </div>
              ))
            )}
          </div>
          <div className="mt-1 text-[11px] text-faint">Dòng xanh là phần mới thêm, dòng đỏ là phần bản này có mà bản hiện tại không còn.</div>
          <button
            type="button"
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
            className="mt-2 rounded-md bg-brand px-2.5 py-1 font-medium text-white hover:opacity-90"
          >
            Quay lại phiên bản này
          </button>
        </>
      )}
    </div>
  )
}
