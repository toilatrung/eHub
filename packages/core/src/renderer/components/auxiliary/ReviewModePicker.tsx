import { useState } from 'react'
import { INCIDENT_PRESETS, MAX_INCIDENTS, normalizeIncidents, type ReviewDepth } from '@ehub/shared/review'
import { OutlineButton } from '../ui/controls'

export const DEPTH_LABELS: Record<ReviewDepth, string> = {
  quick: 'Nhanh',
  event: 'Sự kiện',
  full: 'Đầy đủ',
  incident: 'Mô phỏng sự cố'
}

const MODES: readonly { depth: ReviewDepth; hint: string }[] = [
  { depth: 'quick', hint: 'Hai tác nhân: thể thức và văn phong. Không lập biên bản.' },
  { depth: 'event', hint: 'Cho kế hoạch, dự toán sự kiện. Bốn tác nhân và Chủ tọa.' },
  { depth: 'full', hint: 'Sáu tác nhân và Chủ tọa, có tra cứu web về căn cứ pháp lý.' },
  { depth: 'incident', hint: `Đối chiếu kế hoạch với 1 đến ${MAX_INCIDENTS} sự cố.` }
]

/** Chọn chế độ thẩm định; chế độ mô phỏng sự cố cần chọn hoặc nhập 1 đến 3 sự cố. */
export function ReviewModePicker({
  depth,
  incidents,
  onDepth,
  onIncidents
}: {
  depth: ReviewDepth
  incidents: readonly string[]
  onDepth: (depth: ReviewDepth) => void
  onIncidents: (incidents: string[]) => void
}): React.JSX.Element {
  return (
    <fieldset>
      <legend className="mb-2 text-[13px] font-semibold text-ink">Chế độ thẩm định</legend>
      <div className="border-b border-line">
        {MODES.map((m) => {
          const on = depth === m.depth
          return (
            <div key={m.depth} className={`border-t border-line ${on ? 'bg-sunken' : ''}`}>
              <label className="flex cursor-pointer gap-2.5 px-3 py-2.5 hover:bg-sunken">
                <input
                  type="radio"
                  name="review-depth"
                  checked={on}
                  onChange={() => onDepth(m.depth)}
                  className="choice mt-0.5"
                />
                <span className="min-w-0">
                  <span className="block text-[13px] text-ink">{DEPTH_LABELS[m.depth]}</span>
                  <span className="mt-0.5 block text-[12px] leading-snug text-muted">{m.hint}</span>
                </span>
              </label>
              {on && m.depth === 'incident' && <IncidentPicker incidents={incidents} onChange={onIncidents} />}
            </div>
          )
        })}
      </div>
    </fieldset>
  )
}

function IncidentPicker({
  incidents,
  onChange
}: {
  incidents: readonly string[]
  onChange: (incidents: string[]) => void
}): React.JSX.Element {
  const [custom, setCustom] = useState('')
  const full = incidents.length >= MAX_INCIDENTS
  const options = [...INCIDENT_PRESETS, ...incidents.filter((x) => !INCIDENT_PRESETS.includes(x))]
  const toggle = (text: string): void =>
    onChange(incidents.includes(text) ? incidents.filter((x) => x !== text) : normalizeIncidents([...incidents, text]))
  const addCustom = (): void => {
    if (custom.trim()) onChange(normalizeIncidents([...incidents, custom]))
    setCustom('')
  }

  return (
    <div className="pb-3 pl-[38px] pr-3">
      <div className="mb-1.5 flex items-baseline justify-between gap-3 text-[12px] text-muted">
        <span>Sự cố cần đối chiếu</span>
        <span aria-live="polite" className="tabular shrink-0">
          {full ? `Đã đủ ${MAX_INCIDENTS} sự cố` : `Đã chọn ${incidents.length} trên ${MAX_INCIDENTS}`}
        </span>
      </div>
      <ul className="overflow-hidden rounded-md border border-line-strong bg-surface">
        {options.map((text) => {
          const on = incidents.includes(text)
          return (
            <li key={text} className="border-t border-line first:border-t-0">
              <label
                className={`flex min-h-9 items-center gap-2.5 px-3 py-1.5 text-[13px] leading-snug transition-colors duration-150 ${
                  !on && full ? 'cursor-not-allowed text-faint' : 'cursor-pointer text-ink hover:bg-sunken'
                }`}
              >
                <input
                  type="checkbox"
                  checked={on}
                  disabled={!on && full}
                  onChange={() => toggle(text)}
                  className="choice"
                />
                <span className="min-w-0 break-words">{text}</span>
              </label>
            </li>
          )
        })}
      </ul>
      <label className="mt-3 block">
        <span className="mb-1.5 block text-[12px] text-muted">Sự cố khác</span>
        <span className="flex gap-2">
          <input
            value={custom}
            maxLength={200}
            disabled={full}
            onChange={(e) => setCustom(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.nativeEvent.isComposing) addCustom()
            }}
            placeholder="Nhà tài trợ rút vốn"
            className="pane-input min-w-0 flex-1"
          />
          <OutlineButton disabled={full || !custom.trim()} onClick={addCustom}>
            Thêm
          </OutlineButton>
        </span>
      </label>
      {full && <p className="mt-1.5 text-[12px] text-muted">Bỏ bớt một sự cố để chọn sự cố khác.</p>}
    </div>
  )
}
