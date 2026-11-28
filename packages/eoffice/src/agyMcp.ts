/** Dùng chung giữa máy chủ MCP desktop (core) và lớp kết nối eOffice (@ehub/eoffice). */

export interface AgyMcpListEntry {
  name: string
  type: string
  status: string
  target: string
}

/** Phân tích bảng kết quả của lệnh `agy mcp list`. */
export function parseAgyMcpList(stdout: string): AgyMcpListEntry[] {
  const entries: AgyMcpListEntry[] = []
  const lines = stdout.split(/\r?\n/)
  for (const raw of lines) {
    const line = raw.trim()
    if (!line || /^NAME\s+TYPE\s+STATUS/i.test(line) || /^[-=]+$/.test(line)) continue
    const parts = line.split(/\s+/)
    if (parts.length < 4) continue
    entries.push({
      name: parts[0],
      type: parts[1].toLowerCase(),
      status: parts[2].toLowerCase(),
      target: parts.slice(3).join(' ')
    })
  }
  return entries
}

export interface AgyMcpRunner {
  execAgy: (args: string[]) => Promise<{ stdout: string; stderr: string }>
  readConfigFile?: () => string | null
}
