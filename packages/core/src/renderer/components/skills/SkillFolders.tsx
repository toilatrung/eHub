import { useState } from 'react'
import { ChevronDown } from 'lucide-react'
import type { GlobalSkillSource } from '@ehub/shared/types'
import { BarButton, OutlineButton, popoverClass, useDismiss } from '../ui/controls'

/** Các thư mục đang cấp kỹ năng dùng chung: mở, gỡ, thêm thư mục khác. */
export function SkillFolders({
  sources,
  adding,
  onAdd,
  onRemove
}: {
  sources: readonly GlobalSkillSource[]
  adding: boolean
  onAdd: () => void
  onRemove: (id: string) => void
}): React.JSX.Element {
  const [open, setOpen] = useState(false)
  const ref = useDismiss(open, () => setOpen(false))

  return (
    <div ref={ref} className="relative">
      <OutlineButton
        aria-expanded={open}
        aria-haspopup="dialog"
        className="aria-expanded:bg-sunken"
        onClick={() => setOpen((v) => !v)}
      >
        Thư mục kỹ năng
        <span className="tabular text-[12px] text-muted">{sources.length}</span>
        <ChevronDown aria-hidden="true" className="h-4 w-4 text-muted" />
      </OutlineButton>
      {open && (
        <div
          role="dialog"
          aria-label="Thư mục kỹ năng dùng chung"
          className={`${popoverClass} right-0 top-full mt-1 w-80 origin-top-right`}
        >
          <ul className="max-h-72 overflow-y-auto">
            {sources.map((src) => (
              <li key={src.id} className="flex items-center gap-1 border-b border-line py-2 pl-3 pr-1.5">
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline gap-2">
                    <span className="truncate" title={src.name}>
                      {src.name}
                    </span>
                    <span className="tabular shrink-0 text-[12px] text-muted">{src.skillCount} kỹ năng</span>
                  </div>
                  <div className="truncate text-[12px] text-muted" title={src.path}>
                    {src.path}
                  </div>
                </div>
                <BarButton
                  aria-label={`Mở thư mục ${src.name}`}
                  onClick={() => void window.googleAI.openPath(src.path)}
                >
                  Mở
                </BarButton>
                <BarButton
                  aria-label={`Gỡ ${src.name}`}
                  title="Chỉ gỡ khỏi danh sách, thư mục trên máy vẫn giữ nguyên"
                  className="enabled:hover:text-danger"
                  onClick={() => onRemove(src.id)}
                >
                  Gỡ
                </BarButton>
              </li>
            ))}
          </ul>
          <div className="p-2">
            <OutlineButton
              disabled={adding}
              className="w-full"
              onClick={() => {
                setOpen(false)
                onAdd()
              }}
            >
              Thêm thư mục
            </OutlineButton>
          </div>
        </div>
      )}
    </div>
  )
}
