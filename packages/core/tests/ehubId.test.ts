import { describe, expect, it, vi } from 'vitest'
import { EhubIdService, normalizeServerUrl, type EhubSession } from '../src/main/services/ehubid/ehubIdService'

const server = 'https://id.example.com'
const reply = (status: number, body: unknown): Response => new Response(JSON.stringify(body), { status })

function setup(routes: (url: string) => Response) {
  let session: EhubSession | null = {
    server,
    refreshToken: 'r1',
    user: { email: 'u@x', name: 'U', isAdmin: false }
  }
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
    fetch: (async (url: string) => routes(url)) as typeof fetch
  })
  return {
    service,
    changed,
    blob: () => blob,
    setBlob: (value: string | null) => void (blob = value),
    session: () => session
  }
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
    expect((await t.service.status()).googleEmail).toBe('g@x')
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

  it('nạp phiên: buộc đăng nhập Google mới, sai email thì không gửi, trả lại phiên cũ', async () => {
    const sent: string[] = []
    const t = setup((url) => {
      sent.push(url)
      return reply(200, { access_token: 'a', refresh_token: 'r2' })
    })
    t.session()!.user.isAdmin = true
    t.setBlob('Q1U=')
    const signIn = (email: string) => async () => {
      expect(t.blob()).toBeNull()
      t.setBlob('TU9J')
      return email
    }

    await expect(t.service.uploadCredential('g@x', signIn('khac@x'))).rejects.toThrow('khac@x')
    expect(sent).toEqual([])
    expect(t.blob()).toBe('Q1U=')

    await t.service.uploadCredential('g@x', signIn('G@x'))
    expect(sent.at(-1)).toContain('/api/v1/agy/credential')
    expect(t.blob()).toBe('Q1U=')
  })
})
