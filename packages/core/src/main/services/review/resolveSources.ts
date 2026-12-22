/**
 * Giải link chuyển hướng của công cụ tìm kiếm về địa chỉ trang gốc.
 *
 * Đo ngày 22/12/2026 với `agy` 1.6.2: `search_web` chỉ trả `https://vertexaisearch.cloud.google.com/grounding-api-redirect/...`
 * (kèm tên miền để hiển thị), không bao giờ trả trang gốc. Máy chủ chuyển hướng đó trả 302 với `Location` là trang gốc,
 * nên ứng dụng tự đọc `Location` (không đi theo, không tải nội dung trang). Giải không được thì bỏ `sourceUrl`,
 * góp ý pháp lý vẫn bị hạ "chưa kiểm chứng" như trước.
 */
import { isSearchRedirectUrl, type RawFinding } from '@ehub/shared/review'

export interface RedirectResponse {
  status: number
  headers: { get(name: string): string | null }
}

export type RedirectFetch = (
  url: string,
  init: { method: 'GET'; redirect: 'manual'; signal: AbortSignal }
) => Promise<RedirectResponse>

const REDIRECT_STATUS = new Set([301, 302, 303, 307, 308])

/** Trả địa chỉ trang gốc (https, không phải link chuyển hướng) hoặc undefined. */
export async function resolveSearchRedirect(
  url: string,
  fetchFn: RedirectFetch = fetch as unknown as RedirectFetch,
  timeoutMs = 8000
): Promise<string | undefined> {
  if (!isSearchRedirectUrl(url)) return undefined
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const res = await fetchFn(url, { method: 'GET', redirect: 'manual', signal: controller.signal })
    if (!REDIRECT_STATUS.has(res.status)) return undefined
    const location = res.headers.get('location')
    if (!location) return undefined
    const target = new URL(location, url)
    if (target.protocol !== 'https:' || isSearchRedirectUrl(target.href)) return undefined
    return target.href
  } catch {
    return undefined
  } finally {
    clearTimeout(timer)
  }
}

/** Thay `sourceUrl` dạng chuyển hướng bằng trang gốc; không giải được thì bỏ trường này. */
export async function resolveLegalSources(
  findings: readonly RawFinding[],
  fetchFn?: RedirectFetch
): Promise<RawFinding[]> {
  const cache = new Map<string, Promise<string | undefined>>()
  return Promise.all(
    findings.map(async (f) => {
      if (!f.sourceUrl || !isSearchRedirectUrl(f.sourceUrl)) return f
      const key = f.sourceUrl
      if (!cache.has(key)) cache.set(key, resolveSearchRedirect(key, fetchFn))
      const resolved = await cache.get(key)
      const { sourceUrl: _drop, ...rest } = f
      void _drop
      return resolved ? { ...rest, sourceUrl: resolved } : rest
    })
  )
}
