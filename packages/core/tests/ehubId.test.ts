import { describe, expect, it, vi } from 'vitest'
import { EhubIdService, normalizeServerUrl, type EhubSession } from '../src/main/services/ehubid/ehubIdService'

const server = 'https://id.example.com'
const reply = (status: number, body: unknown): Response => new Response(JSON.stringify(body), { status })

function setup(routes: (url: string) => Response, initial: Partial<EhubSession> = {}) {
  let session: EhubSession | null = {
    server,
    refreshToken: 'r1',
    user: { email: 'u@x', name: 'U', isAdmin: false },
    ...initial
  }
  const profileChanged = vi.fn()
  let blob: string | null = null
  const changed = vi.fn()
  const service = new EhubIdService({
    serverUrl: () => server,
    credentials: {
      read: async () => blob,
      write: async (value) => void (blob = value),
      delete: async () => void (blob = null)
    },
    loadSession: () => session,
    saveSession: (value) => void (session = value),
    authorize: async () => null,
    onCredentialChanged: changed,
    onProfileChanged: profileChanged,
    fetch: (async (url: string) => routes(url)) as typeof fetch
  })
  return { service, changed, profileChanged, blob: () => blob, session: () => session }
}

describe('eHub ID', () => {
  it('chỉ cho HTTP trên chính máy này', () => {
    expect(normalizeServerUrl(' http://localhost:3010/ ')).toBe('http://localhost:3010')
    expect(() => normalizeServerUrl('http://10.0.0.5')).toThrow()
  })

  it('ghi phiên agy được cấp, rồi xoá khi đăng xuất', async () => {
    const t = setup((url) =>
      url.endsWith('/token')
        ? reply(200, { access_token: 'a', refresh_token: 'r2' })
        : url.endsWith('/revoke')
          ? reply(200, {})
          : reply(200, { data: { email: 'g@x', credential: 'QkxPQg==' }, isAdmin: false })
    )
    const status = await t.service.status()
    expect(status.activated).toBe(true)
    expect(t.service.activated()).toBe(true)
    expect(JSON.stringify(status)).not.toContain('g@x')
    expect(t.blob()).toBe('QkxPQg==')
    expect(t.session()?.refreshToken).toBe('r2')
    await t.service.logout()
    expect(t.blob()).toBeNull()
    expect(t.session()).toBeNull()
    expect(t.changed).toHaveBeenLastCalledWith('')
  })

  it('giữ phiên khi mất mạng, bỏ phiên khi máy chủ từ chối', async () => {
    const offline = setup(() => {
      throw new Error('offline')
    })
    expect((await offline.service.status()).user?.email).toBe('u@x')

    const rejected = setup(() => reply(400, { error: { message: 'invalid_grant' } }))
    expect((await rejected.service.status()).user).toBeNull()
    expect(rejected.session()).toBeNull()
  })

  describe('thông tin cơ quan từ /userinfo', () => {
    const claims = {
      name: 'Nguyễn Văn A',
      agency_name: 'UBND XÃ THIỆU TOÁN',
      location: 'Thiệu Toán',
      job_title: 'Công chức'
    }
    const routes =
      (userinfo: () => Response) =>
      (url: string): Response =>
        url.endsWith('/token')
          ? reply(200, { access_token: 'a', refresh_token: 'r2' })
          : url.endsWith('/userinfo')
            ? userinfo()
            : reply(200, { data: null, isAdmin: false })

    it('lần đầu: bản chụp rỗng nên áp dụng mọi claim không rỗng', async () => {
      const t = setup(routes(() => reply(200, { sub: 's', email: 'u@x', ...claims })))
      const status = await t.service.status()
      expect(t.profileChanged).toHaveBeenCalledTimes(1)
      expect(t.profileChanged).toHaveBeenCalledWith(claims, {})
      expect(t.session()?.profile).toEqual(claims)
      expect(status.profile).toEqual(claims)
    })

    it('phiên cũ lưu email làm tên: thay bằng họ tên thật từ claim', async () => {
      const t = setup(routes(() => reply(200, { sub: 's', ...claims })), {
        user: { email: 'u@x', name: 'u@x', isAdmin: false },
        profile: claims
      })
      expect((await t.service.status()).user?.name).toBe('Nguyễn Văn A')
      expect(t.session()?.user.name).toBe('Nguyễn Văn A')
    })

    it('claim không đổi: không gọi lại', async () => {
      const t = setup(routes(() => reply(200, { sub: 's', ...claims })), { profile: claims })
      await t.service.status()
      expect(t.profileChanged).not.toHaveBeenCalled()
    })

    it('claim đổi: gọi với bản mới và bản trước', async () => {
      const t = setup(routes(() => reply(200, { sub: 's', ...claims, location: 'Thiệu Hóa' })), {
        profile: claims
      })
      await t.service.status()
      expect(t.profileChanged).toHaveBeenCalledWith({ ...claims, location: 'Thiệu Hóa' }, claims)
      expect(t.session()?.profile?.location).toBe('Thiệu Hóa')
    })

    it('/userinfo lỗi: bỏ qua, phiên và bản chụp cũ vẫn còn', async () => {
      const t = setup(routes(() => reply(500, { error: { message: 'boom' } })), { profile: claims })
      const status = await t.service.status()
      expect(status.user?.email).toBe('u@x')
      expect(t.profileChanged).not.toHaveBeenCalled()
      expect(t.session()?.profile).toEqual(claims)
    })

    it('/userinfo mất mạng: bỏ qua', async () => {
      const t = setup((url) => {
        if (url.endsWith('/userinfo')) throw new Error('offline')
        return routes(() => reply(200, {}))(url)
      })
      expect((await t.service.status()).user?.email).toBe('u@x')
      expect(t.profileChanged).not.toHaveBeenCalled()
    })

    it('đăng nhập: áp dụng claim lần đầu, đăng nhập lại cùng người thì giữ bản đã đồng bộ', async () => {
      const email = 'u@x'
      let current: EhubSession | null = null
      const profileChanged = vi.fn()
      const make = (userinfo: Record<string, unknown>): EhubIdService =>
        new EhubIdService({
          serverUrl: () => server,
          credentials: { read: async () => null, write: async () => {}, delete: async () => {} },
          loadSession: () => current,
          saveSession: (value) => void (current = value),
          authorize: async (url) => {
            const state = new URL(url).searchParams.get('state')
            return `http://127.0.0.1:47831/callback?code=c&state=${state}`
          },
          onCredentialChanged: () => {},
          onProfileChanged: profileChanged,
          fetch: (async (url: string) =>
            url.endsWith('/token')
              ? reply(200, { access_token: 'a', refresh_token: 'r' })
              : url.endsWith('/userinfo')
                ? reply(200, { sub: 's', email, ...userinfo })
                : reply(200, { data: null, isAdmin: false })) as typeof fetch
        })
      await make(claims).login()
      expect(profileChanged).toHaveBeenCalledWith(claims, {})
      profileChanged.mockClear()
      await make(claims).login()
      expect(profileChanged).not.toHaveBeenCalled()
    })
  })
})
