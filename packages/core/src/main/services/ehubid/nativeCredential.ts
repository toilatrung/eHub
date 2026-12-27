import { AGY_CREDENTIAL, type CredentialStore } from './winCredential'

const GENERIC = 1
const PERSIST_LOCAL_MACHINE = 2
const ERROR_NOT_FOUND = 1168

/** Gọi thẳng advapi32: PowerShell mã hoá (-EncodedCommand) bị Bkav Pro chặn vì giống mã độc fileless. */
async function bind() {
  const { load, struct, pointer, out, decode } = await import('koffi')
  const credential = struct({
    Flags: 'uint32',
    Type: 'uint32',
    TargetName: 'str16',
    Comment: 'str16',
    LastWritten: 'int64',
    CredentialBlobSize: 'uint32',
    CredentialBlob: 'uint8 *',
    Persist: 'uint32',
    AttributeCount: 'uint32',
    Attributes: 'void *',
    TargetAlias: 'str16',
    UserName: 'str16'
  })
  const advapi32 = load('advapi32.dll')
  const lastError = load('kernel32.dll').func('GetLastError', 'uint32', [])
  const credRead = advapi32.func('CredReadW', 'bool', ['str16', 'uint32', 'uint32', out(pointer('void *'))])
  const credWrite = advapi32.func('CredWriteW', 'bool', [pointer(credential), 'uint32'])
  const credDelete = advapi32.func('CredDeleteW', 'bool', ['str16', 'uint32', 'uint32'])
  const credFree = advapi32.func('CredFree', 'void', ['void *'])

  const fail = (code: number): never => {
    throw new Error(`Không truy cập được Windows Credential Manager (mã lỗi ${code}).`)
  }

  return {
    read(target: string): string | null {
      const result: unknown[] = [null]
      if (!credRead(target, GENERIC, 0, result)) {
        const code = lastError()
        return code === ERROR_NOT_FOUND ? null : fail(code)
      }
      try {
        const { CredentialBlob: blob, CredentialBlobSize: size } = decode(result[0], credential)
        if (!size) return null
        return Buffer.from(decode(blob, 'uint8', size)).toString('base64')
      } finally {
        credFree(result[0])
      }
    },
    write(target: string, user: string, base64: string): void {
      const blob = Buffer.from(base64, 'base64')
      const entry = {
        Flags: 0,
        Type: GENERIC,
        TargetName: target,
        Comment: null,
        LastWritten: 0,
        CredentialBlobSize: blob.length,
        CredentialBlob: blob,
        Persist: PERSIST_LOCAL_MACHINE,
        AttributeCount: 0,
        Attributes: null,
        TargetAlias: null,
        UserName: user
      }
      if (!credWrite(entry, 0)) fail(lastError())
    },
    delete(target: string): void {
      if (credDelete(target, GENERIC, 0)) return
      const code = lastError()
      if (code !== ERROR_NOT_FOUND) fail(code)
    }
  }
}

let api: ReturnType<typeof bind> | undefined
const native = (): ReturnType<typeof bind> => (api ??= bind())

export function nativeCredentialStore(entry = AGY_CREDENTIAL): CredentialStore {
  return {
    read: async () => (await native()).read(entry.target),
    write: async (blob) => (await native()).write(entry.target, entry.user, blob),
    delete: async () => (await native()).delete(entry.target)
  }
}
