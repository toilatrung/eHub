import type { RuleFileEntry } from '@ehub/shared/types'

interface RuleFilesProps {
  /** null = đang đọc. */
  files: RuleFileEntry[] | null
  hasProject: boolean
  active: RuleFileEntry | null
  text: string
  onSelect: (rule: RuleFileEntry) => void
  onChange: (text: string) => void
}

/** Tiêu đề nhóm đã nói đây là tệp dùng chung nên bỏ đuôi "(Toàn cục)". */
const shortName = (name: string): string => name.replace(/\s*\(Toàn cục\)$/, '')

/** Danh sách tệp bên trái, trình sửa bên phải; khung hẹp thì xếp chồng. */
export function RuleFiles({ files, hasProject, active, text, onSelect, onChange }: RuleFilesProps): React.JSX.Element {
  if (!files) {
    return <p className="p-4 text-[13px] text-muted">Đang đọc tệp quy tắc</p>
  }

  const group = (scope: RuleFileEntry['scope'], title: string, empty?: string): React.JSX.Element | null => {
    const rows = files.filter((f) => f.scope === scope)
    if (rows.length === 0 && !empty) return null
    return (
      <div className="mb-4 last:mb-0">
        <h2 className="px-2 pb-1 text-[12px] text-muted">{title}</h2>
        {rows.length === 0 && <p className="px-2 text-[12px] leading-relaxed text-muted">{empty}</p>}
        <ul className="space-y-0.5">
          {rows.map((rule) => {
            const on = rule.path === active?.path
            return (
              <li key={rule.path}>
                <button
                  type="button"
                  title={rule.path}
                  aria-current={on || undefined}
                  onClick={() => onSelect(rule)}
                  className={`press flex h-8 w-full items-center gap-2 rounded-md px-2 text-left text-[13px] hover:bg-sunken ${
                    on ? 'bg-sunken text-ink' : 'text-muted hover:text-ink'
                  }`}
                >
                  <span className="min-w-0 flex-1 truncate">{shortName(rule.name)}</span>
                  {!rule.exists && <span className="shrink-0 text-[12px] text-muted">chưa tạo</span>}
                </button>
              </li>
            )
          })}
        </ul>
      </div>
    )
  }

  return (
    <div className="@container flex min-h-0 flex-1">
      <div className="flex min-h-0 min-w-0 flex-1 flex-col @xl:flex-row">
        <nav
          aria-label="Tệp quy tắc"
          className="max-h-48 shrink-0 overflow-y-auto border-b border-line bg-surface p-3 @xl:max-h-none @xl:w-52 @5xl:w-72 @xl:border-b-0 @xl:border-r"
        >
          {group(
            'workspace',
            'Trong dự án',
            hasProject ? undefined : 'Chưa chọn dự án. Mở một dự án để sửa tệp quy tắc riêng của dự án đó.'
          )}
          {group('global', 'Dùng chung trên máy')}
        </nav>

        {active && (
          <div className="flex min-h-0 min-w-0 flex-1 flex-col">
            <div className="flex h-9 shrink-0 items-center border-b border-line px-4">
              <span title={active.path} className="min-w-0 truncate font-mono text-[12px] text-muted">
                {active.path}
              </span>
            </div>
            <textarea
              aria-label={`Nội dung ${active.name}`}
              value={text}
              onChange={(e) => onChange(e.target.value)}
              spellCheck={false}
              className="min-h-0 w-full flex-1 resize-none bg-surface px-4 py-3 font-mono text-[13px] leading-relaxed text-ink focus-visible:-outline-offset-2"
            />
          </div>
        )}
      </div>
    </div>
  )
}
