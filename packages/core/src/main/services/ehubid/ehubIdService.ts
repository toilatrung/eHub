import { createHash, randomBytes } from 'crypto'
import type { EhubIdStatus } from '@ehub/shared/types'
import type { CredentialStore } from './winCredential'

export const CLIENT_ID = 'ehub-desktop'
export const REDIRECT_URI = 'http://127.0.0.1:47831/callback'

export interface EhubSession {
  server: string
  refreshToken: string
  user: { email: string; name: string; isAdmin: boolean }
  /** Tài khoản Google do eHub ID cấp đang nằm trên máy (nếu có). */
  googleEmail?: string
  credentialHash?: string
}

export interface EhubIdDeps {
  serverUrl: () => string
  credentials: CredentialStore
  loadSession: () => EhubSession | null
  saveSession: (session: EhubSession | null) => void
  /** Mở trang đăng nhập, trả về URL callback; null nếu người dùng đóng cửa sổ. */
  authorize: (url: string) => Promise<string | null>
  /** Phiên agy trên máy vừa đổi: dừng tiến trình agy cũ, cập nhật tài khoản hiển thị. */
  onCredentialChanged: (googleEmail: string) => void
  fetch: typeof fetch
}

/** Chỉ nhận HTTPS; HTTP dành riêng cho máy chủ chạy thử trên chính máy này. */
export function normalizeServerUrl(raw: string): string {
  const value = raw.trim().replace(/\/+$/, '')
  if (!value) return ''
  const url = new URL(value)
  const loopback = url.hostname === 'localhost' || url.hostname === '127.0.0.1'
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && loopback)) {
    throw new Error('Máy chủ eHub ID phải dùng https://.')
  }
  return value
}

const sha256 = (value: string, encoding: 'hex' | 'base64url'): string =>
  createHash('sha256').update(value).digest(encoding)

/** Máy chủ từ chối phiên (khác với mất mạng): phải đăng nhập lại. */
class SessionRejected extends Error {}

export class EhubIdService {
  private queue: Promise<unknown> = Promise.resolve()

  constructor(private readonly deps: EhubIdDeps) {}

  // Refresh token xoay vòng sau mỗi lần dùng nên mọi thao tác phải chạy lần lượt.
  private serial<T>(task: () => Promise<T>): Promise<T> {
    const next = this.queue.then(task, task)
    this.queue = next.catch(() => {})
    return next
  }

  status(): Promise<EhubIdStatus> {
    return this.serial(async () => {
      const server = normalizeServerUrl(this.deps.serverUrl())
      let session = this.deps.loadSession()
      if (session && session.server !== server) {
        await this.clear(session)
        session = null
      }
      if (!server) return { enabled: false, user: null, googleEmail: null }
      if (!session) return { enabled: true, user: null, googleEmail: null }
      try {
        const accessToken = await this.refresh(session)
        await this.syncCredential(session, accessToken)
      } catch (error) {
        if (error instanceof SessionRejected) {
          await this.clear(session)
          return { enabled: true, user: null, googleEmail: null, error: error.message }
        }
        return this.describe(session, error)
      }
      return this.describe(session)
    })
  }

  login(): Promise<EhubIdStatus> {
    return this.serial(async () => {
      const server = normalizeServerUrl(this.deps.serverUrl())
      if (!server) throw new Error('Chưa đặt địa chỉ máy chủ eHub ID.')
      const verifier = randomBytes(48).toString('base64url')
      const state = randomBytes(16).toString('base64url')
      const query = new URLSearchParams({
        client_id: CLIENT_ID,
        redirect_uri: REDIRECT_URI,
        response_type: 'code',
        scope: 'openid profile email',
        state,
        nonce: randomBytes(16).toString('base64url'),
        code_challenge: sha256(verifier, 'base64url'),
        code_challenge_method: 'S256'
      })
      const callback = await this.deps.authorize(`${server}/authorize?${query}`)
      if (!callback) return { enabled: true, user: null, googleEmail: null }
      const params = new URL(callback).searchParams
      const code = params.get('code')
      if (!code || params.get('state') !== state) throw new Error('Đăng nhập eHub ID không thành công.')

      const tokens = await this.token(server, {
        grant_type: 'authorization_code',
        code,
        redirect_uri: REDIRECT_URI,
        code_verifier: verifier
      })
      const claims = await this.json<{ email?: string; name?: string }>(`${server}/userinfo`, {
        headers: { Authorization: `Bearer ${tokens.access_token}` }
      })
      const previous = this.deps.loadSession()
      const session: EhubSession = {
        server,
        refreshToken: tokens.refresh_token,
        user: { email: claims.email ?? '', name: claims.name ?? claims.email ?? '', isAdmin: false },
        googleEmail: previous?.googleEmail
      }
      this.deps.saveSession(session)
      try {
        await this.syncCredential(session, tokens.access_token)
      } catch (error) {
        return this.describe(session, error)
      }
      return this.describe(session)
    })
  }

  logout(): Promise<EhubIdStatus> {
    return this.serial(async () => {
      const session = this.deps.loadSession()
      if (session) {
        await this.deps
          .fetch(`${session.server}/revoke`, this.form({ token: session.refreshToken, client_id: CLIENT_ID }))
          .catch(() => {})
        await this.clear(session)
      }
      return { enabled: Boolean(this.deps.serverUrl().trim()), user: null, googleEmail: null }
    })
  }

  /**
   * Quản trị viên: đăng nhập Google (OAuth) rồi gửi phiên vừa tạo lên eHub ID. Phiên đang có trên
   * máy được cất đi để buộc đăng nhập lại, xong việc thì trả về như cũ.
   * `signIn` trả về email do agy báo, nếu có.
   */
  uploadCredential(email: string, signIn: () => Promise<string | undefined>): Promise<void> {
    return this.serial(async () => {
      const session = this.deps.loadSession()
      if (!session?.user.isAdmin) throw new Error('Chỉ quản trị viên eHub ID được nạp phiên Google.')
      const previous = await this.deps.credentials.read()
      await this.deps.credentials.delete()
      try {
        const signedIn = await signIn()
        if (signedIn && signedIn.toLowerCase() !== email.toLowerCase()) {
          throw new Error(`Bạn vừa đăng nhập ${signedIn}, không phải ${email}. Chưa nạp gì.`)
        }
        const credential = await this.deps.credentials.read()
        if (!credential) throw new Error('Đăng nhập Google chưa hoàn tất.')
        const accessToken = await this.refresh(session)
        await this.json(`${session.server}/api/v1/agy/credential`, {
          method: 'PUT',
          headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, credential })
        })
      } finally {
        if (previous) await this.deps.credentials.write(previous)
        else await this.deps.credentials.delete()
      }
    })
  }

  private describe(session: EhubSession, error?: unknown): EhubIdStatus {
    return {
      enabled: true,
      user: session.user,
      googleEmail: session.googleEmail ?? null,
      ...(error ? { error: error instanceof Error ? error.message : String(error) } : {})
    }
  }

  private async refresh(session: EhubSession): Promise<string> {
    const tokens = await this.token(session.server, {
      grant_type: 'refresh_token',
      refresh_token: session.refreshToken
    })
    session.refreshToken = tokens.refresh_token
    this.deps.saveSession(session)
    return tokens.access_token
  }

  private async syncCredential(session: EhubSession, accessToken: string): Promise<void> {
    const { data, isAdmin } = await this.json<{
      data: { email: string; credential: string } | null
      isAdmin: boolean
    }>(`${session.server}/api/v1/agy/credential`, { headers: { Authorization: `Bearer ${accessToken}` } })
    session.user.isAdmin = isAdmin
    if (data) {
      const hash = sha256(data.credential, 'hex')
      if (hash !== session.credentialHash || !(await this.deps.credentials.read())) {
        await this.deps.credentials.write(data.credential)
        session.credentialHash = hash
        session.googleEmail = data.email
        this.deps.onCredentialChanged(data.email)
      }
    } else if (session.googleEmail) {
      await this.removeCredential()
      delete session.googleEmail
      delete session.credentialHash
    }
    this.deps.saveSession(session)
  }

  private async removeCredential(): Promise<void> {
    await this.deps.credentials.delete()
    this.deps.onCredentialChanged('')
  }

  private async clear(session: EhubSession): Promise<void> {
    // Xoá phiên Google trước: nếu lỗi thì còn giữ phiên eHub để lần sau dọn tiếp.
    if (session.googleEmail) await this.removeCredential()
    this.deps.saveSession(null)
  }

  private form(body: Record<string, string>): RequestInit {
    return { method: 'POST', body: new URLSearchParams(body) }
  }

  private token(
    server: string,
    body: Record<string, string>
  ): Promise<{ access_token: string; refresh_token: string }> {
    return this.json(`${server}/token`, this.form({ ...body, client_id: CLIENT_ID }))
  }

  private async json<T = unknown>(url: string, init: RequestInit): Promise<T> {
    const response = await this.deps.fetch(url, { ...init, signal: AbortSignal.timeout(15_000) })
    if (response.ok) return (await response.json()) as T
    const body = (await response.json().catch(() => null)) as { error?: { message?: string } } | null
    const message = body?.error?.message ?? `eHub ID trả lỗi HTTP ${response.status}.`
    if ([400, 401].includes(response.status) && !url.endsWith('/api/v1/agy/credential')) {
      throw new SessionRejected(message)
    }
    throw new Error(message)
  }
}
