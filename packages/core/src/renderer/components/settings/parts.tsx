import type { ReactNode } from 'react'
import { ArrowLeft } from 'lucide-react'
import { BarButton } from '../ui/controls'
import { Select } from '../ui/Select'

/** Đầu trang Cài đặt: như PageHeader, nhưng nút quay lại đọc đúng nơi sẽ tới. */
export function SettingsHeader({
  title,
  backLabel,
  backText,
  onBack,
  actions
}: {
  title: string
  backLabel: string
  /** Chữ hiện trên nút quay lại. */
  backText: string
  onBack: () => void
  actions?: ReactNode
}): React.JSX.Element {
  return (
    <header className="flex h-14 shrink-0 items-center gap-2 border-b border-line bg-surface px-4">
      <BarButton onClick={onBack} title={backLabel} className="-ml-1 mr-1">
        <ArrowLeft className="h-4 w-4" />
        {backText}
      </BarButton>
      <h1 className="min-w-0 flex-1 truncate text-[17px] font-semibold text-ink">{title}</h1>
      {actions}
    </header>
  )
}

/** Dòng cài đặt có ô chọn: cùng dáng với SettingRow, khung hẹp thì ô chọn xuống dưới. */
export function SelectRow<T extends string | number>({
  id,
  title,
  description,
  value,
  options,
  onChange
}: {
  id: string
  title: string
  description?: ReactNode
  value: T
  options: readonly { value: T; label: string }[]
  onChange: (value: string) => void
}): React.JSX.Element {
  return (
    <div className="flex flex-col gap-2 border-t border-line py-3 first:border-t-0 @[22rem]:flex-row @[22rem]:items-center @[22rem]:justify-between @[22rem]:gap-6">
      <div className="min-w-0">
        <label htmlFor={id} className="text-[13px] text-ink">
          {title}
        </label>
        {description && (
          <div id={`${id}-hint`} className="mt-0.5 max-w-[56ch] text-[12px] leading-snug text-muted">
            {description}
          </div>
        )}
      </div>
      <div className="w-full shrink-0 @[22rem]:w-44 @lg:w-56">
        <Select
          id={id}
          aria-describedby={description ? `${id}-hint` : undefined}
          value={value}
          onChange={(v) => onChange(String(v))}
          options={options}
        />
      </div>
    </div>
  )
}

/** Chữ trạng thái ở cột phải của một dòng. */
export function StatusText({
  tone = 'plain',
  children
}: {
  tone?: 'plain' | 'ok' | 'warn'
  children: ReactNode
}): React.JSX.Element {
  const color = tone === 'ok' ? 'text-ok' : tone === 'warn' ? 'text-warn' : 'text-muted'
  return <span className={`tabular text-[13px] ${color}`}>{children}</span>
}
