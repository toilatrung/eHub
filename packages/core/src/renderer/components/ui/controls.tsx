import { useEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { ArrowLeft, ChevronDown, Ellipsis } from 'lucide-react'

/**
 * Bộ điều khiển dùng chung của giao diện.
 * Quy ước một thanh công cụ: trái là cách xem và thông tin, phải là việc cần làm, nút chính ở
 * ngoài cùng; việc ít dùng nằm trong trình đơn "⋯". Mỗi vùng chỉ có một nút chính.
 */

const base =
  'press inline-flex h-8 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-md text-[13px] disabled:opacity-45'

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement>

/** Nút chữ, không viền: việc phụ trên thanh công cụ. */
export function BarButton({ className = '', ...rest }: ButtonProps): React.JSX.Element {
  return (
    <button
      type="button"
      {...rest}
      className={`${base} px-2.5 text-muted enabled:hover:bg-sunken enabled:hover:text-ink aria-expanded:bg-sunken aria-expanded:text-ink ${className}`}
    />
  )
}

/** Nút chính, nền đỏ: mỗi vùng chỉ một. */
export function PrimaryButton({ className = '', ...rest }: ButtonProps): React.JSX.Element {
  return (
    <button
      type="button"
      {...rest}
      className={`${base} bg-brand-fill px-3 font-medium text-white enabled:hover:bg-brand-fill-hover ${className}`}
    />
  )
}

/** Nút viền: việc phụ đứng cạnh nút chính, ngoài thanh công cụ. */
export function OutlineButton({ className = '', ...rest }: ButtonProps): React.JSX.Element {
  return (
    <button
      type="button"
      {...rest}
      className={`${base} border border-line-strong bg-surface px-3 text-ink enabled:hover:bg-sunken ${className}`}
    />
  )
}

/** Nút chỉ có biểu tượng; `label` vừa là chú thích vừa là tên đọc cho trình đọc màn hình. */
export function IconButton({ label, className = '', ...rest }: ButtonProps & { label: string }): React.JSX.Element {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      {...rest}
      className={`${base} w-8 text-muted enabled:hover:bg-sunken enabled:hover:text-ink aria-expanded:bg-sunken aria-expanded:text-ink ${className}`}
    />
  )
}

/** Chọn một trong vài cách xem. Mục đang chọn nổi lên bằng nền, không dùng màu đỏ. */
export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange
}: {
  label: string
  value: T
  options: readonly { value: T; label: string; count?: number }[]
  onChange: (value: T) => void
}): React.JSX.Element {
  return (
    <div role="group" aria-label={label} className="flex h-8 shrink-0 items-center rounded-md bg-sunken p-0.5">
      {options.map((o) => {
        const on = o.value === value
        return (
          <button
            key={o.value}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(o.value)}
            className={`press h-7 whitespace-nowrap rounded-[4px] px-2.5 text-[13px] ${
              on ? 'bg-surface text-ink shadow-xs dark:bg-line-strong' : 'text-muted hover:text-ink'
            }`}
          >
            {o.label}
            {o.count ? <span className="tabular ml-1.5 text-[12px] text-muted">{o.count}</span> : null}
          </button>
        )
      })}
    </div>
  )
}

/** Đóng khi bấm ra ngoài hoặc nhấn Escape. Phần tử có `data-popover-trigger` tự lo việc bật tắt. */
export function useDismiss(open: boolean, close: () => void): React.RefObject<HTMLDivElement | null> {
  const ref = useRef<HTMLDivElement | null>(null)
  const closeRef = useRef(close)
  closeRef.current = close
  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent): void => {
      const target = e.target as HTMLElement
      if (ref.current?.contains(target) || target.closest?.('[data-popover-trigger]')) return
      closeRef.current()
    }
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') closeRef.current()
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])
  return ref
}

export const popoverClass =
  'egov-pop absolute z-30 rounded-lg border border-line-strong bg-surface text-[13px] text-ink shadow-float'

export interface MenuAction {
  label: string
  onSelect: () => void
  hint?: string
  disabled?: boolean
  danger?: boolean
}

/** Trình đơn việc phụ. Mặc định là nút "⋯"; `split` gắn liền vào bên phải nút chính. */
export function ActionMenu({
  label,
  items,
  split = false,
  disabled = false
}: {
  label: string
  items: readonly MenuAction[]
  split?: boolean
  disabled?: boolean
}): React.JSX.Element {
  const [open, setOpen] = useState(false)
  const triggerRef = useRef<HTMLButtonElement | null>(null)
  const ref = useDismiss(open, () => setOpen(false))

  useEffect(() => {
    if (open) ref.current?.querySelector<HTMLButtonElement>('[role=menuitem]:not(:disabled)')?.focus()
  }, [open, ref])

  const onKeyDown = (e: React.KeyboardEvent): void => {
    if (e.key === 'Escape') {
      triggerRef.current?.focus()
      return
    }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
    e.preventDefault()
    const list = Array.from(
      e.currentTarget.querySelectorAll<HTMLButtonElement>('[role=menuitem]:not(:disabled)')
    )
    const at = list.indexOf(document.activeElement as HTMLButtonElement)
    list[(at + (e.key === 'ArrowDown' ? 1 : -1) + list.length) % list.length]?.focus()
  }

  return (
    <div ref={ref} className="relative shrink-0" onKeyDown={onKeyDown}>
      <button
        ref={triggerRef}
        type="button"
        title={label}
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        disabled={disabled}
        onClick={() => setOpen((v) => !v)}
        className={
          split
            ? `${base} w-7 rounded-l-none border-l border-white/25 bg-brand-fill text-white enabled:hover:bg-brand-fill-hover`
            : `${base} w-8 text-muted enabled:hover:bg-sunken enabled:hover:text-ink aria-expanded:bg-sunken aria-expanded:text-ink`
        }
      >
        {split ? <ChevronDown className="h-4 w-4" /> : <Ellipsis className="h-4 w-4" />}
      </button>
      {open && (
        <div role="menu" aria-label={label} className={`${popoverClass} right-0 top-full mt-1 min-w-52 p-1`}>
          {items.map((item) => (
            <button
              key={item.label}
              type="button"
              role="menuitem"
              disabled={item.disabled}
              title={item.hint}
              onClick={() => {
                setOpen(false)
                item.onSelect()
              }}
              className={`flex h-8 w-full items-center whitespace-nowrap rounded-[4px] px-2.5 text-left hover:bg-sunken focus-visible:bg-sunken disabled:opacity-45 ${
                item.danger ? 'text-danger' : ''
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

/* ---------- Bảng bên phải ---------- */

export function PaneBar({ children, label }: { children: ReactNode; label?: string }): React.JSX.Element {
  return (
    <div
      role="toolbar"
      aria-label={label}
      className="@container relative z-10 flex h-12 shrink-0 items-center gap-1 border-b border-line bg-surface px-3"
    >
      {children}
    </div>
  )
}

/** Chữ thông tin ở đầu thanh (số từ, trạng thái). */
export function BarMeta({ children, className = '' }: { children: ReactNode; className?: string }): React.JSX.Element {
  return <span className={`tabular min-w-0 truncate text-[12px] text-muted ${className}`}>{children}</span>
}

/** Dòng báo ngắn ngay dưới thanh công cụ. */
export function PaneNotice({
  children,
  tone = 'plain'
}: {
  children: ReactNode
  tone?: 'plain' | 'error'
}): React.JSX.Element {
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={`flex shrink-0 items-start gap-2 border-b border-line bg-sunken px-3 py-2 text-[12px] ${
        tone === 'error' ? 'text-danger' : 'text-muted'
      }`}
    >
      {children}
    </div>
  )
}

/** Trang trống hoặc trang báo lỗi: một câu nêu tình trạng, một câu chỉ việc, rồi các nút. */
export function PaneEmpty({
  title,
  children,
  actions
}: {
  title: string
  children?: ReactNode
  actions?: ReactNode
}): React.JSX.Element {
  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto bg-canvas px-6 pb-10 pt-[14vh]">
      <div className="mx-auto w-full max-w-sm">
        <h3 className="text-[15px] font-semibold text-ink">{title}</h3>
        {children && <div className="mt-1.5 text-[13px] leading-relaxed text-muted">{children}</div>}
        {actions && <div className="mt-5 flex flex-wrap gap-2">{actions}</div>}
      </div>
    </div>
  )
}

/* ---------- Trang đầy (Kho kỹ năng, Quy tắc & Cấu hình, Cài đặt) ---------- */

/** Đầu trang: nút quay lại, tên trang, và tối đa một nút chính bên phải. */
export function PageHeader({
  title,
  onBack,
  actions
}: {
  title: string
  onBack?: () => void
  actions?: ReactNode
}): React.JSX.Element {
  return (
    <header className="flex h-14 shrink-0 items-center gap-2 border-b border-line bg-surface px-4">
      {onBack && (
        <BarButton onClick={onBack} title="Quay lại hội thoại" className="-ml-1 mr-1">
          <ArrowLeft className="h-4 w-4" />
          Hội thoại
        </BarButton>
      )}
      <h1 className="min-w-0 flex-1 truncate text-[17px] font-semibold text-ink">{title}</h1>
      {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
    </header>
  )
}

/** Một nhóm nội dung trong trang: không đóng khung, cách nhóm trước bằng một đường kẻ mảnh. */
export function PageSection({
  id,
  title,
  description,
  actions,
  children
}: {
  id?: string
  title: string
  description?: ReactNode
  actions?: ReactNode
  children: ReactNode
}): React.JSX.Element {
  return (
    <section id={id} className="border-t border-line py-8 first:border-t-0 first:pt-0">
      <div className="mb-4 flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-[15px] font-semibold text-ink">{title}</h2>
          {description && (
            <p className="mt-1 max-w-[62ch] text-[13px] leading-relaxed text-muted">{description}</p>
          )}
        </div>
        {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
      </div>
      {children}
    </section>
  )
}

/** Nhãn trên, ô nhập giữa, lời giải thích dưới. */
export function Field({
  label,
  hint,
  children,
  className = ''
}: {
  label: string
  hint?: ReactNode
  children: ReactNode
  className?: string
}): React.JSX.Element {
  return (
    <label className={`block text-[13px] ${className}`}>
      <span className="mb-1.5 block text-ink">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-[12px] text-muted">{hint}</span>}
    </label>
  )
}

/** Dòng cài đặt: tên và giải thích bên trái, điều khiển bên phải. */
export function SettingRow({
  title,
  description,
  children
}: {
  title: string
  description?: ReactNode
  children: ReactNode
}): React.JSX.Element {
  return (
    <div className="flex items-center justify-between gap-6 border-t border-line py-3 first:border-t-0">
      <div className="min-w-0">
        <div className="text-[13px] text-ink">{title}</div>
        {description && <div className="mt-0.5 max-w-[56ch] text-[12px] leading-snug text-muted">{description}</div>}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  )
}

export function Switch({
  label,
  checked,
  onChange,
  disabled
}: {
  label: string
  checked: boolean
  onChange: (checked: boolean) => void
  disabled?: boolean
}): React.JSX.Element {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative h-5 w-9 shrink-0 rounded-full transition-colors duration-150 disabled:opacity-45 ${
        checked ? 'bg-brand-fill' : 'bg-control'
      }`}
    >
      <span
        aria-hidden="true"
        className={`absolute left-0.5 top-0.5 h-4 w-4 rounded-full bg-white transition-transform duration-150 ${
          checked ? 'translate-x-4' : ''
        }`}
      />
    </button>
  )
}
