import { createHash } from 'crypto'
import { mkdtemp, readFile, readdir, rm, writeFile, mkdir } from 'fs/promises'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ensureLatestAgy } from '../src/main/services/agent/installAgy'

const { fetch, execFile } = vi.hoisted(() => ({ fetch: vi.fn(), execFile: vi.fn() }))
vi.mock('electron', () => ({ net: { fetch } }))
vi.mock('child_process', () => ({ execFile }))

const contents = Buffer.from('fixture executable')
const officialUrl = 'https://storage.googleapis.com/antigravity-public/antigravity-cli/release/agy.exe'
const version = '1.5.19'
const sha512 = createHash('sha512').update(contents).digest('hex')

describe('ensureLatestAgy', () => {
  const originalPlatform = Object.getOwnPropertyDescriptor(process, 'platform')!
  const originalArch = Object.getOwnPropertyDescriptor(process, 'arch')!
  let root: string
  let target: string

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'egovai-agy-test-'))
    target = join(root, 'agy', 'bin', 'agy.exe')
    vi.stubEnv('LOCALAPPDATA', root)
    Object.defineProperty(process, 'platform', { ...originalPlatform, value: 'win32' })
    Object.defineProperty(process, 'arch', { ...originalArch, value: 'x64' })
    fetch.mockReset()
    execFile.mockReset()
  })

  afterEach(async () => {
    Object.defineProperty(process, 'platform', originalPlatform)
    Object.defineProperty(process, 'arch', originalArch)
    vi.unstubAllEnvs()
    await rm(root, { recursive: true, force: true })
  })

  function offer(url = officialUrl, digest = sha512): void {
    fetch.mockResolvedValueOnce(Response.json({ url, sha512: digest, version }))
    fetch.mockResolvedValueOnce(new Response(contents))
  }

  function allowSignatureAndVersion(): void {
    execFile.mockImplementation((_path, args: string[], _options, done) => {
      done(null, { stdout: args[0] === '--version' ? version : '', stderr: '' })
    })
  }

  it('checks the binary and installs it in the per-user directory', async () => {
    offer()
    allowSignatureAndVersion()
    await ensureLatestAgy()
    expect(await readFile(target)).toEqual(contents)
    expect(await readdir(join(root, 'agy', 'bin'))).toEqual(['agy.exe'])
    expect(execFile.mock.calls.map((call) => call[1][0])).toEqual(['-NoProfile', '--version'])
  })

  it('rejects download locations outside the Google bucket', async () => {
    offer('https://storage.googleapis.com/other-bucket/agy.exe')
    await expect(ensureLatestAgy()).rejects.toThrow('ngoài kho')
    expect(fetch).toHaveBeenCalledTimes(1)
    expect(execFile).not.toHaveBeenCalled()
  })

  it('rejects a checksum mismatch before running a process and cleans up staging', async () => {
    offer(officialUrl, '0'.repeat(128))
    await expect(ensureLatestAgy()).rejects.toThrow('SHA-512')
    expect(execFile).not.toHaveBeenCalled()
    expect(await readdir(join(root, 'agy', 'bin'))).toEqual([])
  })

  it('rejects a failed signature check before executing agy', async () => {
    offer()
    execFile.mockImplementation((_path, _args, _options, done) => done(new Error('invalid signature')))
    await expect(ensureLatestAgy()).rejects.toThrow('Authenticode Google LLC')
    expect(execFile).toHaveBeenCalledTimes(1)
    expect(await readdir(join(root, 'agy', 'bin'))).toEqual([])
  })

  async function installExisting(installedVersion: string): Promise<void> {
    await mkdir(join(root, 'agy', 'bin'), { recursive: true })
    await writeFile(target, 'existing agy')
    offer()
    execFile.mockImplementation((path, args: string[], _options, done) => {
      const stdout = args[0] !== '--version' ? '' : path === target ? installedVersion : version
      done(null, { stdout, stderr: '' })
    })
  }

  it('keeps an installation that is already the latest without downloading', async () => {
    await installExisting(version)
    expect(await ensureLatestAgy()).toBe('current')
    expect(fetch).toHaveBeenCalledTimes(1)
    expect(await readFile(target, 'utf8')).toBe('existing agy')
  })

  it('removes a partial download left by an interrupted run', async () => {
    await mkdir(join(root, 'agy', 'bin', '.egovai-stale'), { recursive: true })
    await writeFile(join(root, 'agy', 'bin', '.egovai-stale', 'agy.exe'), 'partial')
    offer()
    allowSignatureAndVersion()
    await ensureLatestAgy()
    expect(await readdir(join(root, 'agy', 'bin'))).toEqual(['agy.exe'])
  })

  it('replaces an older installation', async () => {
    await installExisting('1.0.0')
    expect(await ensureLatestAgy()).toBe('updated')
    expect(await readFile(target)).toEqual(contents)
    expect(await readdir(join(root, 'agy', 'bin'))).toEqual(['agy.exe'])
  })
})
