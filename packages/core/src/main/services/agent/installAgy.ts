import { net } from 'electron'
import { execFile } from 'child_process'
import { createHash } from 'crypto'
import { createWriteStream } from 'fs'
import { link, mkdir, mkdtemp, readdir, rename, rm, rmdir, unlink } from 'fs/promises'
import { join } from 'path'
import { Readable, Transform } from 'stream'
import { pipeline } from 'stream/promises'
import type { ReadableStream } from 'stream/web'
import { promisify } from 'util'
import { isNewerVersion, parseVersion } from '../update/updateLogic'

const releaseService = 'https://antigravity-cli-auto-updater-974169037036.us-central1.run.app'
const execFileAsync = promisify(execFile)
const maxBinarySize = 1024 * 1024 * 1024

async function verifyGoogleSignature(path: string): Promise<void> {
  const command = [
    '$ErrorActionPreference = "Stop"',
    'Import-Module (Join-Path $PSHOME "Modules\\Microsoft.PowerShell.Security\\Microsoft.PowerShell.Security.psd1")',
    '$sig = Get-AuthenticodeSignature -LiteralPath $env:EGOVAI_AGY_VERIFY_PATH',
    'if ($sig.Status -ne "Valid" -or $sig.SignerCertificate.Subject -notmatch "(^|, )CN=Google LLC(,|$)" -or $sig.SignerCertificate.Subject -notmatch "(^|, )O=Google LLC(,|$)") { exit 1 }'
  ].join('; ')
  try {
    await execFileAsync(
      join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe'),
      ['-NoProfile', '-NonInteractive', '-Command', command],
      { env: { ...process.env, EGOVAI_AGY_VERIFY_PATH: path }, windowsHide: true, timeout: 30_000 }
    )
  } catch {
    throw new Error('Không xác minh được chữ ký Authenticode Google LLC của agy.exe.')
  }
}

async function runVersion(binary: string): Promise<string> {
  const { stdout } = await execFileAsync(binary, ['--version'], {
    env: { ...process.env, AGY_CLI_DISABLE_AUTO_UPDATE: 'true' },
    windowsHide: true,
    timeout: 15_000
  })
  return stdout.trim()
}

export type AgyProgress = (received: number, total: number) => void

/** Bảo đảm lõi agy trong %LOCALAPPDATA%\\agy\\bin là bản mới nhất của Google: cài nếu thiếu, thay nếu cũ. */
export async function ensureLatestAgy(onProgress?: AgyProgress): Promise<'installed' | 'updated' | 'current'> {
  const arch = { x64: 'amd64', arm64: 'arm64' }[process.arch as 'x64' | 'arm64']
  if (process.platform !== 'win32' || !arch || !process.env.LOCALAPPDATA) {
    throw new Error('Cài tự động cần tài khoản Windows x64 hoặc ARM64 có thư mục LocalAppData.')
  }

  const manifest = await net.fetch(`${releaseService}/manifests/windows_${arch}.json`, {
    redirect: 'error',
    signal: AbortSignal.timeout(30_000)
  })
  if (!manifest.ok) throw new Error(`Không đọc được thông tin bản phát hành từ Google (HTTP ${manifest.status}).`)
  const { url, sha512, version } = (await manifest.json()) as Record<string, unknown>
  if (typeof version !== 'string' || !parseVersion(version) || typeof url !== 'string' ||
      typeof sha512 !== 'string' || !/^[a-f\d]{128}$/i.test(sha512)) {
    throw new Error('Thông tin phiên bản hoặc SHA-512 từ Google không hợp lệ.')
  }
  const download = new URL(url)
  if (download.origin !== 'https://storage.googleapis.com' ||
      !download.pathname.startsWith('/antigravity-public/antigravity-cli/') ||
      download.username || download.password) {
    throw new Error('Địa chỉ tải nằm ngoài kho Antigravity của Google.')
  }

  const binDir = join(process.env.LOCALAPPDATA, 'agy', 'bin')
  await mkdir(binDir, { recursive: true })
  const target = join(binDir, 'agy.exe')
  const names = await readdir(binDir)
  // Bản cũ của lần cập nhật trước; xóa khi không còn tiến trình nào dùng.
  await Promise.all(names.filter((n) => n.startsWith('agy.exe.old-')).map((n) => unlink(join(binDir, n)).catch(() => {})))
  // Thư mục tải dở do ứng dụng bị tắt giữa chừng.
  await Promise.all(names.filter((n) => n.startsWith('.egovai-')).map((n) => rm(join(binDir, n), { recursive: true, force: true }).catch(() => {})))
  const exists = names.includes('agy.exe')
  if (exists) {
    // Bản đang cài không chạy được thì coi như cần cài lại.
    const installed = await runVersion(target).catch(() => null)
    if (installed && parseVersion(installed) && !isNewerVersion(version, installed)) return 'current'
  }
  const temporary = await mkdtemp(join(binDir, '.egovai-'))
  const binary = join(temporary, 'agy.exe')
  try {
    const response = await net.fetch(download.href, { redirect: 'error', signal: AbortSignal.timeout(10 * 60_000) })
    if (!response.ok || !response.body) throw new Error(`Tải agy.exe thất bại (HTTP ${response.status}).`)
    const hash = createHash('sha512')
    const total = Number(response.headers.get('content-length')) || 0
    let size = 0
    let lastEmit = 0
    const verifySizeAndHash = new Transform({
      transform(chunk: Buffer, _encoding, callback) {
        size += chunk.length
        if (size > maxBinarySize) return callback(new Error('Gói tải từ Google vượt giới hạn kích thước.'))
        hash.update(chunk)
        if (Date.now() - lastEmit > 200) {
          lastEmit = Date.now()
          onProgress?.(size, total)
        }
        callback(null, chunk)
      }
    })
    await pipeline(
      Readable.fromWeb(response.body as ReadableStream<Uint8Array>),
      verifySizeAndHash,
      createWriteStream(binary, { flags: 'wx' })
    )
    if (hash.digest('hex') !== sha512.toLowerCase()) throw new Error('SHA-512 của agy.exe không khớp.')
    await verifyGoogleSignature(binary)
    if ((await runVersion(binary)) !== version) throw new Error('Phiên bản thực thi không khớp manifest của Google.')
    if (!exists) {
      // Không ghi đè bản được cài song song trong lúc đang tải.
      await link(binary, target)
      return 'installed'
    }
    // Windows cho đổi tên tệp đang chạy nhưng không cho ghi đè.
    const old = `${target}.old-${Date.now()}`
    await rename(target, old)
    try {
      await link(binary, target)
    } catch (error) {
      await rename(old, target)
      throw error
    }
    await unlink(old).catch(() => {})
    return 'updated'
  } finally {
    await unlink(binary).catch(() => {})
    await rmdir(temporary).catch(() => {})
  }
}
