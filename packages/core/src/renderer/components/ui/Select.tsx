import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { Check, ChevronDown } from 'lucide-react'

export interface SelectOption<T extends string | number> {
  value: T
  label: string
  /** Các mục liền nhau có cùng tên nhóm nằm dưới một tiêu đề. */
  group?: string
}

/** Bỏ dấu để gõ "tai" cũng tới được "Tài chính". */
const plain = (s: string): string =>
  s.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/gi, 'd').toLowerCase()

/**
 * Ô chọn một giá trị, thay cho <select> của trình duyệt.
 * Danh sách nằm ở lớp trên cùng (popover) nên không bị khung cuộn cắt; hết chỗ bên dưới thì mở lên trên.
 * Bàn phím: Enter, dấu cách, mũi tên để mở; mũi tên, Home, End, gõ chữ để tìm; Enter để chọn; Esc để đóng.
 */
export function Select<T extends string | number>({
  value,
  options,
  onChange,
  id,
  disabled,
  className = '',
  'aria-label': ariaLabel,
  'aria-describedby': describedBy
}: {
  value: T
  options: readonly SelectOption<T>[]
  onChange: (value: T) => void
  id?: string
  disabled?: boolean
  /** Bề rộng và vị trí của ô. */
  className?: string
  'aria-label'?: string
  'aria-describedby'?: string
}): React.JSX.Element {
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const buttonRef = useRef<HTMLButtonElement | null>(null)
  const listRef = useRef<HTMLDivElement | null>(null)
  const typed = useRef({ text: '', at: 0 })
  const listId = useId()

  const selected = options.findIndex((o) => o.value === value)

  const show = (): void => {
    setActive(Math.max(0, selected))
    setOpen(true)
  }

  const pick = (i: number): void => {
    const option = options[i]
    setOpen(false)
    buttonRef.current?.focus()
    if (option && option.value !== value) onChange(option.value)
  }

  useLayoutEffect(() => {
    const button = buttonRef.current
    const list = listRef.current
    if (!open || !button || !list) return
    list.showPopover()
    const r = button.getBoundingClientRect()
    const gap = 4
    const edge = 8
    list.style.minWidth = `${r.width}px`
    list.style.maxWidth = `${Math.min(Math.max(r.width, 360), window.innerWidth - edge * 2)}px`
    const below = window.innerHeight - r.bottom - gap - edge
    const above = r.top - gap - edge
    const wanted = Math.min(list.scrollHeight + 2, 320)
    const up = below < wanted && above > below
    list.style.maxHeight = `${Math.min(320, up ? above : below)}px`
    list.style.left = `${Math.max(edge, Math.min(r.left, window.innerWidth - list.offsetWidth - edge))}px`
    if (up) list.style.bottom = `${window.innerHeight - r.top + gap}px`
    else list.style.top = `${r.bottom + gap}px`
    list.style.transformOrigin = up ? 'bottom left' : 'top left'

    const close = (): void => setOpen(false)
    const onDown = (e: MouseEvent): void => {
      const target = e.target as Node
      if (!button.contains(target) && !list.contains(target)) close()
    }
    const onScroll = (): void => {
      // Chỉ đóng khi ô chọn thật sự dịch chỗ; khung khác cuộn (chat đang chạy chữ) không liên quan.
      const now = button.getBoundingClientRect()
      if (Math.abs(now.top - r.top) > 1 || Math.abs(now.left - r.left) > 1) close()
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('scroll', onScroll, true)
    window.addEventListener('resize', close)
    window.addEventListener('blur', close)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('scroll', onScroll, true)
      window.removeEventListener('resize', close)
      window.removeEventListener('blur', close)
    }
  }, [open])

  // Mục đang trỏ tới luôn nằm trong phần nhìn thấy của danh sách.
  useEffect(() => {
    if (open) document.getElementById(`${listId}-${active}`)?.scrollIntoView({ block: 'nearest' })
  }, [open, active, listId])

  const onKeyDown = (e: React.KeyboardEvent): void => {
    if (e.ctrlKey || e.metaKey || e.altKey) return
    const last = options.length - 1
    if (!open) {
      if (['Enter', ' ', 'ArrowDown', 'ArrowUp'].includes(e.key)) {
        e.preventDefault()
        show()
      }
      return
    }
    if (e.key === 'Tab') {
      setOpen(false)
      return
    }
    if (e.key === 'Escape') {
      e.stopPropagation()
      setOpen(false)
    } else if (e.key === 'ArrowDown') setActive((i) => Math.min(last, i + 1))
    else if (e.key === 'ArrowUp') setActive((i) => Math.max(0, i - 1))
    else if (e.key === 'Home') setActive(0)
    else if (e.key === 'End') setActive(last)
    else if (e.key === 'Enter' || e.key === ' ') pick(active)
    else if (e.key.length === 1) {
      const now = Date.now()
      typed.current = { text: (now - typed.current.at < 700 ? typed.current.text : '') + plain(e.key), at: now }
      const hit = options.findIndex((o) => plain(o.label).startsWith(typed.current.text))
      if (hit >= 0) setActive(hit)
    } else return
    e.preventDefault()
  }

  return (
    <div className={`min-w-0 ${className}`}>
      <button
        ref={buttonRef}
        id={id}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-activedescendant={open ? `${listId}-${active}` : undefined}
        aria-label={ariaLabel}
        aria-describedby={describedBy}
        disabled={disabled}
        onClick={() => (open ? setOpen(false) : show())}
        onKeyDown={onKeyDown}
        className="pane-input flex cursor-default items-center gap-2 pr-2! text-left enabled:hover:border-muted aria-expanded:border-muted"
      >
        <span className="min-w-0 flex-1 truncate">{options[selected]?.label ?? ''}</span>
        <ChevronDown
          aria-hidden="true"
          className={`h-4 w-4 shrink-0 text-muted transition-transform duration-150 ${open ? 'rotate-180' : ''}`}
        />
      </button>
      {open && (
        <div
          ref={listRef}
          id={listId}
          popover="manual"
          role="listbox"
          aria-label={ariaLabel}
          // Ô chọn có thể nằm trong <label>: chặn để bấm một mục không bấm lại vào nút.
          onClick={(e) => e.preventDefault()}
          onMouseDown={(e) => e.preventDefault()}
          className="egov-pop fixed inset-auto m-0 overflow-y-auto overscroll-contain rounded-lg border border-line-strong bg-surface p-1 text-[13px] text-ink shadow-float"
        >
          {options.map((o, i) => (
            <div key={o.value} role="presentation">
              {o.group && o.group !== options[i - 1]?.group && (
                <div role="presentation" className="px-2.5 pb-1 pt-2.5 text-[12px] text-faint">
                  {o.group}
                </div>
              )}
              <div
                id={`${listId}-${i}`}
                role="option"
                aria-selected={i === selected}
                onMouseMove={() => setActive(i)}
                onClick={() => pick(i)}
                className={`flex h-8 cursor-default items-center gap-3 rounded-[4px] pl-2.5 pr-2 ${
                  i === active ? 'bg-sunken' : ''
                } ${i === selected ? 'font-medium' : ''}`}
              >
                <span className="min-w-0 flex-1 truncate">{o.label}</span>
                <Check
                  aria-hidden="true"
                  className={`h-4 w-4 shrink-0 text-brand ${i === selected ? '' : 'invisible'}`}
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
