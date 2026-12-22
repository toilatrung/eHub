import { useMemo } from 'react'
import { Globe } from 'lucide-react'
import { extractWebSources } from '@ehub/shared/browserTimeline'
import type { ToolCallBlock } from '@ehub/shared/types'
import { useAppStore } from '../../stores/useAppStore'

interface SourceChipsProps {
  toolCalls: ToolCallBlock[] | undefined
  content: string
}

/** Các trang web AI đã đọc hoặc dẫn trong câu trả lời; bấm để mở ở tab Trình duyệt. */
export function SourceChips({ toolCalls, content }: SourceChipsProps): React.JSX.Element | null {
  const sources = useMemo(() => extractWebSources(toolCalls, content), [toolCalls, content])
  const openInAppBrowser = useAppStore((s) => s.openInAppBrowser)
  if (sources.length === 0) return null
  return (
    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
      <span className="mr-0.5 inline-flex items-center gap-1 text-[12px] text-faint">
        <Globe className="h-3.5 w-3.5" />
        Nguồn
      </span>
      {sources.map((s) => (
        <button
          key={s.url}
          type="button"
          onClick={() => openInAppBrowser(s.url)}
          title={`${s.title} — ${s.url}`}
          className="press inline-flex h-6 max-w-[260px] items-center gap-1 rounded-md border border-line px-2 text-[12px] text-muted hover:border-line-strong hover:bg-sunken hover:text-ink"
        >
          <span className="shrink-0 font-medium text-ink">{s.host}</span>
          {s.title !== s.host && <span className="truncate">{s.title}</span>}
        </button>
      ))}
    </div>
  )
}
