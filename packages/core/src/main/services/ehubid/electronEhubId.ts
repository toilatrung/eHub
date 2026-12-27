import { app, BrowserWindow, net, safeStorage, session as electronSession } from 'electron'
import { readFileSync, rmSync, writeFileSync } from 'fs'
import { join } from 'path'
import { EhubIdService, REDIRECT_URI, type EhubSession, type EhubIdDeps } from './ehubIdService'
import { nativeCredentialStore } from './nativeCredential'

const sessionFile = (): string => join(app.getPath('userData'), 'ehubid-session.bin')

function loadSession(): EhubSession | null {
  try {
    return JSON.parse(safeStorage.decryptString(readFileSync(sessionFile()))) as EhubSession
  } catch {
    return null
  }
}

function saveSession(value: EhubSession | null): void {
  if (!value) return rmSync(sessionFile(), { force: true })
  if (!safeStorage.isEncryptionAvailable()) throw new Error('Máy không hỗ trợ mã hoá phiên đăng nhập.')
  writeFileSync(sessionFile(), safeStorage.encryptString(JSON.stringify(value)))
}

/** Cửa sổ đăng nhập dùng phiên trong bộ nhớ: đăng xuất xong không còn cookie nào sót lại. */
async function authorize(url: string, parent: BrowserWindow | null): Promise<string | null> {
  const partition = electronSession.fromPartition('ehubid-login')
  await partition.clearStorageData()
  const window = new BrowserWindow({
    width: 1000,
    height: 720,
    parent: parent ?? undefined,
    modal: Boolean(parent),
    autoHideMenuBar: true,
    title: 'Đăng nhập eHub ID',
    webPreferences: { partition: 'ehubid-login', nodeIntegration: false, contextIsolation: true, sandbox: true }
  })
  return new Promise((resolve, reject) => {
    let callback: string | null = null
    partition.webRequest.onBeforeRequest({ urls: ['http://127.0.0.1/*'] }, (details, done) => {
      if (!details.url.startsWith(`${REDIRECT_URI}?`)) return done({})
      callback = details.url
      done({ cancel: true })
      setImmediate(() => window.close())
    })
    window.on('closed', () => resolve(callback))
    window.loadURL(url).catch((error) => {
      if (callback || window.isDestroyed()) return
      reject(new Error(`Không mở được eHub ID: ${error.message}`))
      window.close()
    })
  })
}

export function createEhubIdService(options: {
  serverUrl: () => string
  parent: () => BrowserWindow | null
  onCredentialChanged: EhubIdDeps['onCredentialChanged']
  onProfileChanged?: EhubIdDeps['onProfileChanged']
}): EhubIdService {
  return new EhubIdService({
    serverUrl: () => process.env.EHUB_ID_URL || options.serverUrl(),
    credentials: nativeCredentialStore(),
    loadSession,
    saveSession,
    authorize: (url) => authorize(url, options.parent()),
    onCredentialChanged: options.onCredentialChanged,
    onProfileChanged: options.onProfileChanged,
    fetch: (input, init) => net.fetch(input as string, init)
  })
}
