import { useMemo } from 'react'
import { useAppStore } from '../../stores/useAppStore'
import { computeTokenStats, type TokenTotals } from '../../utils/tokenStats'
import { PageSection } from '../ui/controls'

type TokenKind = 'inputTokens' | 'outputTokens' | 'thinkingTokens' | 'cacheReadTokens'

/** Thanh chia: ba bậc xám, riêng phần trợ lý viết ra mang màu nhấn. */
const KINDS: readonly { key: TokenKind; label: string; fill: string }[] = [
  { key: 'inputTokens', label: 'Đầu vào', fill: 'bg-muted' },
  { key: 'outputTokens', label: 'Đầu ra', fill: 'bg-brand' },
  { key: 'thinkingTokens', label: 'Suy luận', fill: 'bg-control' },
  { key: 'cacheReadTokens', label: 'Bộ nhớ đệm', fill: 'bg-control/50' }
]

const num = (n: number): string => n.toLocaleString('vi-VN')
const cell = 'tabular py-2 pl-3 text-right font-normal'

export function TokenUsageSection({ id }: { id: string }): React.JSX.Element {
  const { conversations, activeConversationId, agyStatus } = useAppStore()
  const stats = useMemo(
    () => computeTokenStats(conversations, activeConversationId, agyStatus?.models ?? []),
    [conversations, activeConversationId, agyStatus?.models]
  )
  const columns: readonly TokenTotals[] = [stats.today, stats.activeConversation, stats.allTime]
  const sum = KINDS.reduce((n, k) => n + stats.allTime[k.key], 0)

  if (stats.allTime.turns === 0) {
    return (
      <PageSection id={id} title="Token đã dùng">
        <p className="text-[13px] text-muted">Chưa có lượt phản hồi nào để thống kê.</p>
      </PageSection>
    )
  }

  return (
    <PageSection
      id={id}
      title="Token đã dùng"
      description={`Tính từ ${conversations.length} hội thoại đang lưu. Bộ nhớ đệm đáp ứng ${stats.cacheHitPercent}% phần đầu vào.`}
    >
      {sum > 0 && (
        <div aria-hidden="true" className="mb-3 flex h-2 gap-0.5 overflow-hidden rounded-[2px]">
          {KINDS.map((k) =>
            stats.allTime[k.key] > 0 ? (
              <div
                key={k.key}
                title={k.label}
                style={{ flexGrow: stats.allTime[k.key], flexBasis: 0 }}
                className={`min-w-0.5 ${k.fill}`}
              />
            ) : null
          )}
        </div>
      )}
      <table className="w-full text-[13px] text-ink">
        <thead>
          <tr className="text-[12px] text-muted">
            <th scope="col" className="py-2 text-left font-normal">
              Loại token
            </th>
            <th scope="col" className={cell}>
              Hôm nay
            </th>
            <th scope="col" className={cell}>
              Hội thoại này
            </th>
            <th scope="col" className={cell}>
              Tất cả
            </th>
          </tr>
        </thead>
        <tbody>
          {KINDS.map((k) => (
            <tr key={k.key} className="border-t border-line">
              <th scope="row" className="py-2 text-left font-normal">
                <span aria-hidden="true" className={`mr-2 inline-block h-2 w-2 rounded-[2px] ${k.fill}`} />
                {k.label}
              </th>
              {columns.map((c, i) => (
                <td key={i} className={cell}>
                  {num(c[k.key])}
                </td>
              ))}
            </tr>
          ))}
          <tr className="border-t border-line-strong">
            <th scope="row" className="py-2 text-left font-medium">
              Tổng token
            </th>
            {columns.map((c, i) => (
              <td key={i} className={`${cell} !font-medium`}>
                {num(c.totalTokens)}
              </td>
            ))}
          </tr>
          <tr className="border-t border-line text-muted">
            <th scope="row" className="py-2 text-left font-normal">
              Lượt phản hồi
            </th>
            {columns.map((c, i) => (
              <td key={i} className={cell}>
                {num(c.turns)}
              </td>
            ))}
          </tr>
        </tbody>
      </table>

      {stats.byModel.length > 0 && (
        <table className="mt-6 w-full text-[13px] text-ink">
          <thead>
            <tr className="text-[12px] text-muted">
              <th scope="col" className="py-2 text-left font-normal">
                Mô hình đã dùng
              </th>
              <th scope="col" className={cell}>
                Lượt
              </th>
              <th scope="col" className={cell}>
                Token
              </th>
            </tr>
          </thead>
          <tbody>
            {stats.byModel.slice(0, 5).map((m) => (
              <tr key={m.modelId} className="border-t border-line">
                <th scope="row" className="py-2 text-left font-normal [overflow-wrap:anywhere]">
                  {m.modelName}
                </th>
                <td className={cell}>{num(m.turns)}</td>
                <td className={cell}>{num(m.totalTokens)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </PageSection>
  )
}
