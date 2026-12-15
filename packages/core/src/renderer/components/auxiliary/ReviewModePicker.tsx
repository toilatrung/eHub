import { useState } from 'react'
import {
  INCIDENT_PRESETS,
  MAX_INCIDENTS,
  normalizeIncidents,
  type ReviewDepth
} from '@ehub/shared/review'

const MODES: readonly { depth: Exclude<ReviewDepth, 'incident'>; label: string; hint: string }[] = [
  { depth: 'quick', label: 'Nhanh', hint: '2 tác nhân: thể thức, văn phong' },
  { depth: 'event', label: 'Sự kiện', hint: '4 tác nhân + Chủ tọa: thể thức, ngân sách, rủi ro, nội dung' },
  { depth: 'full', label: 'Đầy đủ', hint: '6 tác nhân + Chủ tọa, có tra cứu web' }
]

/** Chọn chế độ thẩm định; chế độ mô phỏng sự cố cần chọn hoặc nhập 1 đến 3 sự cố. */
export function ReviewModePicker({
  buttonClass,
  onStart,
  onCancel
}: {
  buttonClass: string
  onStart: (depth: ReviewDepth, incidents?: string[]) => void
  onCancel: () => void
}): React.JSX.Element {
  const [simulating, setSimulating] = useState(false)
  const [incidents, setIncidents] = useState<string[]>([])
  const [custom, setCustom] = useState('')

  const toggle = (text: string): void =>
    setIncidents((list) =>
      list.includes(text) ? list.filter((x) => x !== text) : normalizeIncidents([...list, text])
    )
  const addCustom = (): void => {
    if (custom.trim()) setIncidents((list) => normalizeIncidents([...list, custom]))
    setCustom('')
  }
  const full = incidents.length >= MAX_INCIDENTS

  return (
    <div className="shrink-0 border-b border-line bg-sunken px-3 py-2 text-[11.5px] text-muted">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="min-w-0 flex-1">
          Văn bản và tệp đính kèm của hội thoại sẽ được gửi lên dịch vụ AI. Không dùng cho tài liệu mật.
        </span>
        {MODES.map((m) => (
          <button
            key={m.depth}
            type="button"
            title={m.hint}
            className={buttonClass}
            onClick={() => onStart(m.depth)}
          >
            <span>{m.label}</span>
          </button>
        ))}
        <button
          type="button"
          title="Chọn 1 đến 3 sự cố, tác nhân đối chiếu kế hoạch với từng sự cố"
          aria-pressed={simulating}
          className={buttonClass}
          onClick={() => setSimulating((v) => !v)}
        >
          <span>Mô phỏng sự cố…</span>
        </button>
        <button type="button" className={buttonClass} onClick={onCancel}>
          <span>Hủy</span>
        </button>
      </div>

      {simulating && (
        <div className="mt-2 space-y-1.5">
          <div className="flex flex-wrap gap-1.5">
            {INCIDENT_PRESETS.map((text) => {
              const on = incidents.includes(text)
              return (
                <button
                  key={text}
                  type="button"
                  aria-pressed={on}
                  disabled={!on && full}
                  onClick={() => toggle(text)}
                  className={`${buttonClass} ${on ? 'border-brand text-ink' : ''}`}
                >
                  <span>{text}</span>
                </button>
              )
            })}
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <input
              value={custom}
              maxLength={200}
              disabled={full}
              onChange={(e) => setCustom(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && addCustom()}
              placeholder="Nhập sự cố khác (ví dụ: nhà tài trợ rút vốn)"
              aria-label="Sự cố khác"
              className="h-7 min-w-0 flex-1 rounded-md border border-line bg-canvas px-2 text-[11.5px] text-ink disabled:opacity-45"
            />
            <button type="button" className={buttonClass} disabled={full || !custom.trim()} onClick={addCustom}>
              <span>Thêm</span>
            </button>
            <button
              type="button"
              className={buttonClass}
              disabled={incidents.length === 0}
              onClick={() => onStart('incident', incidents)}
            >
              <span>Chạy mô phỏng ({incidents.length}/{MAX_INCIDENTS})</span>
            </button>
          </div>
          {incidents.filter((x) => !INCIDENT_PRESETS.includes(x)).length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {incidents
                .filter((x) => !INCIDENT_PRESETS.includes(x))
                .map((x) => (
                  <button
                    key={x}
                    type="button"
                    aria-label={`Bỏ sự cố ${x}`}
                    onClick={() => toggle(x)}
                    className={`${buttonClass} border-brand text-ink`}
                  >
                    <span>{x} ×</span>
                  </button>
                ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
