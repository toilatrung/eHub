import { randomBytes, randomUUID } from 'crypto'
import { afterEach, describe, expect, it } from 'vitest'
import { nativeCredentialStore } from '../src/main/services/ehubid/nativeCredential'
import { windowsCredentialStore } from '../src/main/services/ehubid/winCredential'

// Mục thử có tên ngẫu nhiên, không đụng phiên agy thật trên máy.
describe.runIf(process.platform === 'win32')('Credential Manager gọi thẳng API', () => {
  const entry = { target: `ehub-test:${randomUUID()}`, user: 'thử nghiệm' }
  const store = nativeCredentialStore(entry)
  afterEach(() => store.delete())

  it('đọc, ghi, ghi đè, xoá', async () => {
    expect(await store.read()).toBeNull()
    await store.delete()
    const first = randomBytes(2560).toString('base64')
    await store.write(first)
    expect(await store.read()).toBe(first)
    await store.write('AAEC/w==')
    expect(await store.read()).toBe('AAEC/w==')
    await store.delete()
    expect(await store.read()).toBeNull()
  })

  it('báo lỗi khi Windows từ chối ghi', async () => {
    await expect(store.write(randomBytes(2561).toString('base64'))).rejects.toThrow('Credential Manager')
  })

  it('đọc được phiên do bản cũ (PowerShell) ghi và ngược lại', async () => {
    const old = windowsCredentialStore(entry)
    await old.write('QkxPQg==')
    expect(await store.read()).toBe('QkxPQg==')
    await store.write('TU9J')
    expect(await old.read()).toBe('TU9J')
  }, 60_000)
})
