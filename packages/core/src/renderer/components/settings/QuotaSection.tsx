import { useEffect, useRef } from 'react'
import { useAppStore } from '../../stores/useAppStore'
import { OutlineButton, PageSection } from '../ui/controls'

const GROUP_NAMES: Record<string, string> = {
  'Gemini Models': 'Nhóm mô hình Gemini',
  'Claude and GPT models': 'Nhóm mô hình Claude và GPT'
}
const WINDOW_NAMES: Record<string, string> = {
  '5h': 'Còn lại trong 5 giờ',
  weekly: 'Còn lại trong tuần'
}

const two = (n: number): string => String(n).padStart(2, '0')

function resetText(resetTime: string | null | undefined): string {
  const at = resetTime ? Date.parse(resetTime) : NaN
  if (Number.isNaN(at)) return ''
  const total = Math.max(0, Math.round((at - Date.now()) / 60000))
  const days = Math.floor(total / 1440)
  const hours = Math.floor((total % 1440) / 60)
  const rel =
    days > 0 ? `${days} ngày ${hours} giờ` : hours > 0 ? `${hours} giờ ${total % 60} phút` : `${total} phút`
  const d = new Date(at)
  return `Làm mới sau ${rel}, lúc ${two(d.getHours())}:${two(d.getMinutes())} ngày ${two(d.getDate())}/${two(d.getMonth() + 1)}`
}

export function QuotaSection({ id }: { id: string }): React.JSX.Element {
  const { agyStatus, quota, loadingQuota, refreshQuota } = useAppStore()
  const authenticated = Boolean(agyStatus?.authenticated)

  // Tự tải một lần; lỗi thì chờ người dùng bấm Làm mới, không gọi lại liên tục.
  const requested = useRef(false)
  useEffect(() => {
    if (!authenticated) requested.current = false
    else if (!quota && !loadingQuota && !requested.current) {
      requested.current = true
      void refreshQuota()
    }
  }, [authenticated, quota, loadingQuota, refreshQuota])

  return (
    <PageSection
      id={id}
      title="Hạn mức"
      description={authenticated ? `Tài khoản dùng được ${agyStatus?.models.length ?? 0} mô hình.` : undefined}
      actions={
        authenticated && (
          <OutlineButton onClick={() => void refreshQuota()} disabled={loadingQuota}>
            {loadingQuota ? 'Đang tải…' : 'Làm mới'}
          </OutlineButton>
        )
      }
    >
      {!authenticated ? (
        <p className="text-[13px] text-muted">Đăng nhập để xem hạn mức.</p>
      ) : quota && quota.groups.length > 0 ? (
        <>
          <div className="space-y-6">
            {quota.groups.map((group) => (
              <div key={group.name}>
                <h3 className="text-[13px] font-medium text-ink">{GROUP_NAMES[group.name] ?? group.name}</h3>
                {group.description && (
                  <p className="mt-0.5 text-[12px] text-muted">
                    {group.description.replace(/^Models within this group:\s*/i, 'Gồm các mô hình: ')}
                  </p>
                )}
                <div className="mt-1">
                  {group.buckets.map((bucket) => {
                    const pct = Math.round(bucket.remainingFraction * 100)
                    const label = WINDOW_NAMES[bucket.window ?? ''] ?? bucket.name
                    const reset = resetText(bucket.resetTime)
                    const fill = pct >= 50 ? 'bg-muted' : pct >= 20 ? 'bg-warn' : 'bg-danger'
                    return (
                      <div
                        key={bucket.id}
                        className="flex flex-col gap-2 border-t border-line py-3 first:border-t-0 @[22rem]:flex-row @[22rem]:items-center @[22rem]:justify-between @[22rem]:gap-6"
                      >
                        <div className="min-w-0">
                          <div className="text-[13px] text-ink">{label}</div>
                          {reset && <div className="tabular mt-0.5 text-[12px] text-muted">{reset}</div>}
                        </div>
                        <div className="flex w-full shrink-0 items-center gap-3 @[22rem]:w-44 @lg:w-56">
                          <div
                            role="meter"
                            aria-label={label}
                            aria-valuemin={0}
                            aria-valuemax={100}
                            aria-valuenow={pct}
                            className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-[2px] bg-line-strong"
                          >
                            <div style={{ width: `${pct}%` }} className={`h-full ${fill}`} />
                          </div>
                          <span className="tabular w-10 text-right text-[13px] text-ink">{pct}%</span>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>
            ))}
          </div>
          <p className="tabular mt-2 text-[12px] text-muted">
            Cập nhật lúc {new Date(quota.fetchedAt).toLocaleTimeString('vi-VN')}
          </p>
        </>
      ) : (
        <p role="status" className="text-[13px] text-muted">
          {loadingQuota
            ? 'Đang tải hạn mức từ máy chủ…'
            : 'Chưa lấy được hạn mức. Bấm Làm mới để thử lại.'}
        </p>
      )}
    </PageSection>
  )
}
