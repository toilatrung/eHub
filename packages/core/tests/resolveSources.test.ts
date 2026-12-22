import { describe, expect, it } from 'vitest'
import { isSearchRedirectUrl, mergeFindings, type RawFinding } from '@ehub/shared/review'
import { resolveLegalSources, resolveSearchRedirect, type RedirectFetch } from '../src/main/services/review/resolveSources'

const REDIRECT = 'https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQabc=='
const REAL = 'https://vanban.chinhphu.vn/default.aspx?pageid=27160&docid=199378'

const reply = (status: number, location?: string): RedirectFetch => async () => ({
  status,
  headers: { get: (n) => (n.toLowerCase() === 'location' ? (location ?? null) : null) }
})

describe('resolveSearchRedirect', () => {
  it('nhận ra link chuyển hướng của tìm kiếm', () => {
    expect(isSearchRedirectUrl(REDIRECT)).toBe(true)
    expect(isSearchRedirectUrl(REAL)).toBe(false)
    expect(isSearchRedirectUrl('không phải url')).toBe(false)
  })

  it('đọc Location của 302 và không đi theo', async () => {
    let init: Parameters<RedirectFetch>[1] | undefined
    const fetchFn: RedirectFetch = async (url, i) => {
      init = i
      return reply(302, REAL)(url, i)
    }
    expect(await resolveSearchRedirect(REDIRECT, fetchFn)).toBe(REAL)
    expect(init?.redirect).toBe('manual')
  })

  it.each([
    ['không phải chuyển hướng (200)', reply(200)],
    ['302 không có Location', reply(302)],
    ['Location không phải https', reply(302, 'http://vanban.chinhphu.vn/x')],
    ['Location lại là link chuyển hướng', reply(302, REDIRECT)],
    ['mạng lỗi', (async () => { throw new Error('mạng') }) as RedirectFetch]
  ])('không giải được: %s', async (_name, fetchFn) => {
    expect(await resolveSearchRedirect(REDIRECT, fetchFn)).toBeUndefined()
  })

  it('không gọi mạng cho địa chỉ lạ (chỉ giải link của dịch vụ tìm kiếm)', async () => {
    let called = false
    const fetchFn: RedirectFetch = async () => {
      called = true
      return { status: 302, headers: { get: () => REAL } }
    }
    expect(await resolveSearchRedirect('https://evil.example/grounding-api-redirect/x', fetchFn)).toBeUndefined()
    expect(called).toBe(false)
  })
})

describe('resolveLegalSources', () => {
  const f = (sourceUrl?: string): RawFinding => ({ severity: 'must_fix', quote: 'Nghị định 30', problem: 'sai', ...(sourceUrl ? { sourceUrl } : {}) })

  it('thay link chuyển hướng bằng trang gốc, giữ nguyên góp ý khác, chỉ giải một lần cho cùng link', async () => {
    let calls = 0
    const fetchFn: RedirectFetch = async (url, i) => {
      calls++
      return reply(302, REAL)(url, i)
    }
    const out = await resolveLegalSources([f(REDIRECT), f(REDIRECT), f(REAL), f()], fetchFn)
    expect(out.map((x) => x.sourceUrl)).toEqual([REAL, REAL, REAL, undefined])
    expect(calls).toBe(1)
  })

  it('giải không được thì bỏ sourceUrl và góp ý pháp lý bị hạ "chưa kiểm chứng"', async () => {
    const [raw] = await resolveLegalSources([f(REDIRECT)], reply(500))
    expect(raw.sourceUrl).toBeUndefined()
    const merged = mergeFindings('Căn cứ Nghị định 30/2020/NĐ-CP', [{ reviewer: 'legal', findings: [{ ...raw, quote: 'Nghị định 30/2020/NĐ-CP' }] }])
    expect(merged.findings[0]).toMatchObject({ unverified: true, severity: 'note' })
  })

  it('có trang gốc sau khi giải thì góp ý pháp lý được giữ mức độ', async () => {
    const [raw] = await resolveLegalSources([f(REDIRECT)], reply(302, REAL))
    const merged = mergeFindings('Căn cứ Nghị định 30/2020/NĐ-CP', [{ reviewer: 'legal', findings: [{ ...raw, quote: 'Nghị định 30/2020/NĐ-CP' }] }])
    expect(merged.findings[0]).toMatchObject({ severity: 'must_fix', sourceUrl: REAL })
    expect(merged.findings[0].unverified).toBeFalsy()
  })
})
