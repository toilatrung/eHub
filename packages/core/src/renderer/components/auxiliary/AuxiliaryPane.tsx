import { useRef } from 'react'
import { FileText, Globe, Folder, Terminal, Clock, X, ListChecks, ShieldCheck, Loader2 } from 'lucide-react'
import { useAppStore, type AuxTab } from '../../stores/useAppStore'
import { DocumentStudioTab } from './DocumentStudioTab'
import { WebBrowserTab } from './WebBrowserTab'
import { FilesDiffTab } from './FilesDiffTab'
import { TerminalTab } from './TerminalTab'
import { ScheduledTasksTab } from './ScheduledTasksTab'
import { PlanTab } from './PlanTab'
import { ReviewTab } from './ReviewTab'
import { IconButton } from '../ui/controls'
import { useReviewStore } from '../../stores/useReviewStore'
import { usePlanStore } from '../../stores/usePlanStore'

export function AuxiliaryPane(): React.JSX.Element {
  const { auxTab, auxWidth, settings, setAuxTab, setAuxOpen, setAuxWidth } =
    useAppStore()
  const isLight = settings.theme === 'light'
  const runningPlan = usePlanStore((s) => s.runningPlanId !== null)
  const runningReview = useReviewStore((s) => s.run?.status === 'running')
  // B11: bảng hẹp thì chỉ tab đang mở hiện chữ, các tab khác chỉ hiện biểu tượng.
  const compactTabs = auxWidth < 540
  const draggingRef = useRef(false)

  const handleResizeMouseDown = (e: React.MouseEvent): void => {
    e.preventDefault()
    draggingRef.current = true
    const startX = e.clientX
    const startWidth = auxWidth

    const onMove = (moveEvent: MouseEvent): void => {
      if (!draggingRef.current) return
      const delta = startX - moveEvent.clientX
      setAuxWidth(startWidth + delta)
    }

    const onUp = (): void => {
      draggingRef.current = false
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('mouseup', onUp)
    }

    window.addEventListener('mousemove', onMove)
    window.addEventListener('mouseup', onUp)
  }

  const tabs: { id: AuxTab; label: string; icon: React.JSX.Element; running?: boolean }[] = [
    {
      id: 'doc',
      label: 'Tài liệu',
      icon: <FileText className="h-4 w-4" />
    },
    {
      id: 'review',
      label: 'Thẩm định',
      icon: <ShieldCheck className="h-4 w-4" />,
      running: runningReview
    },
    {
      id: 'plan',
      label: 'Kế hoạch',
      icon: <ListChecks className="h-4 w-4" />,
      running: runningPlan
    },
    {
      id: 'browser',
      label: 'Trình duyệt',
      icon: <Globe className="h-4 w-4" />
    },
    {
      id: 'files',
      label: 'Hồ sơ',
      icon: <Folder className="h-4 w-4" />
    },
    {
      id: 'terminal',
      label: 'Lệnh',
      icon: <Terminal className="h-4 w-4" />
    },
    {
      id: 'tasks',
      label: 'Lịch chạy',
      icon: <Clock className="h-4 w-4" />
    }
  ]

  return (
    <aside
      style={{ width: `${auxWidth}px` }}
      className="relative flex h-full shrink-0 flex-col border-l border-line bg-surface text-ink"
    >
      {/* Left Drag Resize Handle */}
      <div
        onMouseDown={handleResizeMouseDown}
        title="Kéo để thay đổi độ rộng bảng phụ trợ"
        className="absolute bottom-0 left-0 top-0 z-20 w-1 cursor-col-resize transition-colors hover:bg-control"
      />

      {/* Top Tab Header */}
      <div
        className="flex h-11 shrink-0 items-stretch justify-between border-b border-line bg-surface px-2"
      >
        <div className="flex min-w-0 items-stretch overflow-x-auto [scrollbar-width:none]" role="tablist">
          {tabs.map((tab) => {
            const active = auxTab === tab.id
            return (
              <button
                key={tab.id}
                onClick={() => setAuxTab(tab.id)}
                role="tab"
                aria-selected={active}
                title={tab.label}
                className={`relative flex shrink-0 items-center gap-1.5 px-2.5 text-[13px] transition-colors duration-150 after:absolute after:inset-x-2.5 after:bottom-0 after:h-0.5 ${
                  active ? 'text-ink after:bg-brand' : 'text-muted after:bg-transparent hover:text-ink'
                }`}
              >
                {tab.running ? (
                  <Loader2 className="h-4 w-4 animate-spin text-brand" />
                ) : (
                  compactTabs && !active && tab.icon
                )}
                {(!compactTabs || active) && <span>{tab.label}</span>}
              </button>
            )
          })}
        </div>

        <IconButton label="Đóng bảng bên phải" onClick={() => setAuxOpen(false)} className="my-auto">
          <X className="h-4 w-4" />
        </IconButton>
      </div>

      {/* Active Tab Content */}
      {auxTab === 'doc' && <DocumentStudioTab isLight={isLight} />}
      {auxTab === 'review' && <ReviewTab />}
      {auxTab === 'plan' && <PlanTab />}
      <WebBrowserTab isLight={isLight} visible={auxTab === 'browser'} />
      {auxTab === 'files' && <FilesDiffTab />}
      {auxTab === 'terminal' && <TerminalTab />}
      {auxTab === 'tasks' && <ScheduledTasksTab />}
    </aside>
  )
}
