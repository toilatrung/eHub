import { existsSync } from 'fs'
import { delimiter, join } from 'path'

/**
 * PATH cho lõi AI và cửa sổ lệnh. Máy cán bộ thường không có Python: khi đó `python` là lối tắt của
 * Windows chỉ mở Microsoft Store. Bộ cài kèm sẵn Python tại resources\python để dùng thay; máy đã cài
 * Python thật thì giữ nguyên Python (và thư viện) của người dùng.
 */
export function buildToolPath(
  binDir: string | null = null,
  currentPath = process.env.PATH ?? process.env.Path ?? '',
  pythonDir = process.resourcesPath ? join(process.resourcesPath, 'python') : '',
  exists: (path: string) => boolean = existsSync
): string {
  const hasPython = currentPath
    .split(delimiter)
    .some((dir) => dir && !/\\WindowsApps\\?$/i.test(dir) && exists(join(dir, 'python.exe')))
  const bundled = !hasPython && pythonDir && exists(join(pythonDir, 'python.exe')) ? pythonDir : null
  return [binDir, bundled, currentPath].filter(Boolean).join(delimiter)
}
