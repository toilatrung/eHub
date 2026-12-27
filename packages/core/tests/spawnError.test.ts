import { describe, expect, it } from 'vitest'
import { describeSpawnError } from '../src/main/services/agent/spawnError'

const exe = 'C:\\agy\\agy.exe'
const cwd = 'C:\\du-an'
const error = (code: string): NodeJS.ErrnoException => Object.assign(new Error(`spawn ${exe} ${code}`), { code })

describe('describeSpawnError', () => {
  it('chỉ ra thư mục dự án đã mất thay vì đổ lỗi cho agy.exe', () => {
    const text = describeSpawnError(error('ENOENT'), exe, cwd, (p) => p === exe)
    expect(text).toContain(cwd)
    expect(text).not.toContain('agy.exe')
  })
  it('báo lõi AI bị mất hoặc bị chặn', () => {
    expect(describeSpawnError(error('ENOENT'), exe, cwd, (p) => p === cwd)).toContain('cách ly')
    expect(describeSpawnError(error('EPERM'), exe, cwd, () => true)).toContain('chặn')
    expect(describeSpawnError(error('EMFILE'), exe, cwd, () => true)).toContain('EMFILE')
  })
})
