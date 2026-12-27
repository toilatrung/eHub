import { PanelLeft, PanelRight, AlertCircle, Loader2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useAppStore } from '../../stores/useAppStore'
import edition from '@ehub/edition'
import { useEhubIdStore } from '../../stores/useEhubIdStore'
import { EditionMark as EgovMark, EditionWordmark as EgovWordmark } from '../brand/EditionMark'

function getInitials(name?: string, email?: string): string {
  const source = (name || email || 'E').trim()
  const parts = source.split(/\s+/).filter(Boolean)
  if (parts.length >= 2) {
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
  }
  return source.slice(0, 1).toUpperCase()
}

const iconBtn =
  'press flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-muted hover:bg-sunken hover:text-ink'

export function TitleBar(): React.JSX.Element {
  const { t } = useTranslation()
  const {
    agyStatus,
    checkingStatus,
    projects,
    activeProjectId,
    auxOpen,
    activeView,
    toggleSidebar,
    toggleAuxPane,
    setActiveView
  } = useAppStore()

  // Trang toàn màn hình không có hai khung bên nên không cần nút ẩn, hiện chúng.
  const inChat = activeView === 'chat'
  const activeProject = projects.find((p) => p.id === activeProjectId)
  const ready = Boolean(agyStatus?.installed && agyStatus?.authenticated)
  const ehubUser = useEhubIdStore((s) => s.status?.user)
  const account = edition.requiresEhubId
    ? { displayName: ehubUser?.name, email: ehubUser?.email }
    : { displayName: agyStatus?.account?.displayName, email: agyStatus?.account?.email }
  const accountTitle = `${account.displayName ?? (edition.requiresEhubId ? '' : 'Tài khoản Google')}${account.email ? ` (${account.email})` : ''}`

  return (
    <header className="app-drag flex h-11 shrink-0 select-none items-center gap-2.5 border-b border-line bg-surface px-3 pr-36 text-ink">
      <div className="app-no-drag flex min-w-0 items-center gap-2.5">
        {inChat && (
          <button onClick={toggleSidebar} title="Ẩn hoặc hiện thanh bên" className={iconBtn}>
            <PanelLeft className="h-4 w-4" />
          </button>
        )}

        <div className="flex items-center gap-2">
          <EgovMark size={22} />
          <EgovWordmark className="text-[14px]" />
        </div>

        {activeProject && (
          <div className="hidden min-w-0 items-center gap-2 text-[13px] text-faint md:flex" title={activeProject.path}>
            <span>/</span>
            <span className="max-w-[260px] truncate font-medium text-muted">{activeProject.name}</span>
          </div>
        )}
      </div>

      <div className="flex-1" />

      <div className="app-no-drag flex items-center gap-2">
        <button
          onClick={() => setActiveView('settings')}
          title={
            ready
              ? `${accountTitle}, ${agyStatus?.models.length ?? 0} mô hình`
              : undefined
          }
          className={`press flex h-8 items-center gap-2 rounded-md text-[13px] ${
            checkingStatus
              ? 'px-2 text-muted'
              : ready
                ? 'px-2 text-muted hover:bg-sunken hover:text-ink'
                : 'px-2 text-warn hover:bg-sunken'
          }`}
        >
          {checkingStatus ? (
            <>
              <Loader2 className="h-3 w-3 animate-spin" />
              <span>{t('app.checking')}</span>
            </>
          ) : ready ? (
            <>
              <span className="relative flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-line-strong bg-sunken text-[10px] font-medium text-ink">
                {getInitials(account.displayName, account.email)}
                <span className="absolute -bottom-0.5 -right-0.5 h-2 w-2 rounded-full bg-ok ring-2 ring-surface" />
              </span>
              <span className="max-w-[190px] truncate">
                {account.displayName || account.email || t('app.connected')}
              </span>
            </>
          ) : (
            <>
              <AlertCircle className="h-3 w-3" />
              <span>
                {!agyStatus?.installed
                  ? t('app.notInstalled')
                  : t(edition.requiresEhubId ? 'ehubid.aiNotReady' : 'app.notAuthenticated')}
              </span>
            </>
          )}
        </button>

        {inChat && (
          <button
            onClick={toggleAuxPane}
            title="Ẩn hoặc hiện bảng Tài liệu"
            aria-pressed={auxOpen}
            className={`press flex h-8 items-center gap-1.5 rounded-md px-2 text-[13px] ${
              auxOpen ? 'bg-sunken text-ink' : 'text-muted hover:bg-sunken hover:text-ink'
            }`}
          >
            <PanelRight className="h-4 w-4" />
            <span className="hidden lg:inline">Tài liệu</span>
          </button>
        )}
      </div>
    </header>
  )
}
