import { createHash, randomBytes } from 'crypto'
import type { EhubIdStatus } from '@ehub/shared/types'
import { profileFromClaims, readProfileClaims, sameProfileClaims, type EhubProfileClaims } from '@ehub/shared/ehubProfile'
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
  /** Thông tin cơ quan đã đồng bộ từ eHub ID lần gần nhất (để chỉ ghi lại khi quản trị viên đổi). */
  profile?: EhubProfileClaims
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
  /** Claim cơ quan/cán bộ khác lần đồng bộ trước. `previous` là bản đã đồng bộ trước đó. */
  onProfileChanged?: (claims: EhubProfileClaims, previous: EhubProfileClaims) => void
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

  /** Đã được cấp phiên AI hay chưa, theo phiên lưu trên máy (không gọi mạng). */
  activated(): boolean {
    return Boolean(this.deps.loadSession()?.googleEmail)
  }

  status(): Promise<EhubIdStatus> {
    return this.serial(async () => {
      const server = normalizeServerUrl(this.deps.serverUrl())
      let session = this.deps.loadSession()
      if (session && session.server !== server) {
        await this.clear(session)
        session = null
      }
      if (!server) return { enabled: false, user: null, activated: false }
      if (!session) return { enabled: true, user: null, activated: false }
      try {
        const accessToken = await this.refresh(session)
        await this.syncCredential(session, accessToken)
        await this.syncProfile(session, accessToken)
      } catch (error) {
        if (error instanceof SessionRejected) {
          await this.clear(session)
          return { enabled: true, user: null, activated: false, error: error.message }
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
      if (!callback) return { enabled: true, user: null, activated: false }
      const params = new URL(callback).searchParams
      const code = params.get('code')
      if (!code || params.get('state') !== state) throw new Error('Đăng nhập eHub ID không thành công.')

      const tokens = await this.token(server, {
        grant_type: 'authorization_code',
        code,
        redirect_uri: REDIRECT_URI,
        code_verifier: verifier
      })
      const claims = await this.json<{ email?: string; name?: string } & Record<string, unknown>>(`${server}/userinfo`, {
        headers: { Authorization: `Bearer ${tokens.access_token}` }
      })
      const previous = this.deps.loadSession()
      const session: EhubSession = {
        server,
        refreshToken: tokens.refresh_token,
        user: { email: claims.email ?? '', name: claims.name ?? claims.email ?? '', isAdmin: false },
        googleEmail: previous?.googleEmail,
        // Cùng một người đăng nhập lại thì giữ bản đã đồng bộ, để chỗ sửa tay không bị ghi đè.
        profile: previous?.user.email === (claims.email ?? '') ? previous?.profile : undefined
      }
      this.deps.saveSession(session)
      this.applyProfile(session, readProfileClaims(claims))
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
      return { enabled: Boolean(this.deps.serverUrl().trim()), user: null, activated: false }
    })
  }

  private describe(session: EhubSession, error?: unknown): EhubIdStatus {
    return {
      enabled: true,
      user: session.user,
      activated: Boolean(session.googleEmail),
      ...(session.profile ? { profile: session.profile } : {}),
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

  /** Đọc lại claim cơ quan/cán bộ; mất mạng hay lỗi máy chủ thì bỏ qua, không làm hỏng việc làm mới phiên. */
  private async syncProfile(session: EhubSession, accessToken: string): Promise<void> {
    try {
      const raw = await this.json<unknown>(`${session.server}/userinfo`, {
        headers: { Authorization: `Bearer ${accessToken}` }
      })
      this.applyProfile(session, readProfileClaims(raw))
    } catch {
      // giữ nguyên bản đã đồng bộ
    }
  }

  private applyProfile(session: EhubSession, claims: EhubProfileClaims): void {
    // Phiên đã lưu có thể còn tên cũ (hoặc email) dù quản trị viên đã đổi họ tên.
    if (claims.name && claims.name !== session.user.name) {
      session.user.name = claims.name
      this.deps.saveSession(session)
    }
    const previous = session.profile ?? {}
    if (sameProfileClaims(claims, previous)) return
    if (Object.keys(profileFromClaims(claims, previous)).length > 0) {
      this.deps.onProfileChanged?.(claims, previous)
    }
    session.profile = claims
    this.deps.saveSession(session)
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
