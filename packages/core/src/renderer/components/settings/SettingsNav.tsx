import { useCallback, useEffect, useRef, useState } from 'react'
import { Select } from '../ui/Select'

export interface SettingsEntry {
  id: string
  label: string
}

/** Theo dõi mục đang xem khi cuộn, và nhảy tới một mục khi bấm trong mục lục. */
export function useSectionIndex(entries: readonly SettingsEntry[]): {
  scrollRef: React.RefObject<HTMLDivElement | null>
  current: string
  goTo: (id: string) => void
} {
  const scrollRef = useRef<HTMLDivElement | null>(null)
  // Mục cuối trang có thể không cuộn lên tới đỉnh: giữ mục vừa bấm cho tới khi người dùng tự cuộn.
  const picked = useRef(false)
  const [current, setCurrent] = useState(entries[0]?.id ?? '')
  const ids = entries.map((e) => e.id).join(' ')

  useEffect(() => {
    const box = scrollRef.current
    if (!box) return
    const onScroll = (): void => {
      if (picked.current || box.clientHeight === 0) return
      const line = box.getBoundingClientRect().top + 72
      const atEnd = box.scrollTop > 0 && box.scrollTop + box.clientHeight >= box.scrollHeight - 2
      const list = ids.split(' ')
      const passed = list.filter((id) => {
        const el = document.getElementById(id)
        return el !== null && el.getBoundingClientRect().top <= line
      })
      setCurrent((atEnd ? list[list.length - 1] : passed[passed.length - 1]) ?? list[0])
    }
    const release = (): void => {
      picked.current = false
    }
    box.addEventListener('scroll', onScroll, { passive: true })
    box.addEventListener('wheel', release, { passive: true })
    box.addEventListener('pointerdown', release)
    box.addEventListener('keydown', release)
    return () => {
      box.removeEventListener('scroll', onScroll)
      box.removeEventListener('wheel', release)
      box.removeEventListener('pointerdown', release)
      box.removeEventListener('keydown', release)
    }
  }, [ids])

  const goTo = useCallback((id: string) => {
    picked.current = true
    setCurrent(id)
    document.getElementById(id)?.scrollIntoView({ block: 'start' })
  }, [])

  return { scrollRef, current, goTo }
}

/** Mục lục: cột dọc bên trái, khung hẹp thì thành một ô chọn phía trên nội dung. */
export function SettingsNav({
  label,
  common,
  technical,
  current,
  onSelect
}: {
  label: string
  common: readonly SettingsEntry[]
  technical: readonly SettingsEntry[]
  current: string
  onSelect: (id: string) => void
}): React.JSX.Element {
  const item = (e: SettingsEntry): React.JSX.Element => (
    <li key={e.id}>
      <button
        type="button"
        aria-current={e.id === current ? 'true' : undefined}
        onClick={() => onSelect(e.id)}
        className={`press flex min-h-8 w-full items-center rounded-md px-2.5 py-1 text-left leading-5 text-[13px] ${
          e.id === current ? 'bg-sunken text-ink' : 'text-muted hover:bg-sunken hover:text-ink'
        }`}
      >
        {e.label}
      </button>
    </li>
  )

  return (
    <>
      <nav
        aria-label={label}
        className="hidden w-48 shrink-0 overflow-y-auto border-r border-line px-2 py-6 @xl:block @5xl:w-64 @5xl:px-3"
      >
        <ul className="space-y-0.5">{common.map(item)}</ul>
        <h2 className="mb-2 mt-6 px-2.5 text-[12px] text-faint">Kỹ thuật</h2>
        <ul className="space-y-0.5">{technical.map(item)}</ul>
      </nav>
      <div className="shrink-0 border-b border-line bg-surface px-4 py-2 @xl:hidden">
        <Select
          aria-label="Đi tới mục cài đặt"
          value={current}
          onChange={onSelect}
          options={[
            ...common.map((e) => ({ value: e.id, label: e.label })),
            ...technical.map((e) => ({ value: e.id, label: e.label, group: 'Kỹ thuật' }))
          ]}
        />
      </div>
    </>
  )
}
