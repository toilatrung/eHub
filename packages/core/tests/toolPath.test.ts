import { delimiter, join } from 'path'
import { describe, expect, it } from 'vitest'
import { buildToolPath } from '../src/main/services/agent/toolPath'

const apps = 'C:\\Users\\a\\AppData\\Local\\Microsoft\\WindowsApps'
const has = (...dirs: string[]) => (p: string) => dirs.some((d) => join(d, 'python.exe') === p)

describe('buildToolPath', () => {
  it('đặt Python kèm theo trước lối tắt Microsoft Store', () => {
    expect(buildToolPath('C:\\bin', apps, 'C:\\py', has(apps, 'C:\\py'))).toBe(['C:\\bin', 'C:\\py', apps].join(delimiter))
  })
  it('giữ Python người dùng đã cài', () => {
    expect(buildToolPath(null, 'D:\\Python', 'C:\\py', has('D:\\Python', 'C:\\py'))).toBe('D:\\Python')
  })
  it('bản chạy thử không kèm Python thì không đổi PATH', () => {
    expect(buildToolPath(null, apps, 'C:\\py', has(apps))).toBe(apps)
  })
})
