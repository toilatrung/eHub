import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterAll, describe, expect, it, vi } from 'vitest'
import type { AgyStreamEvent, ScheduledTask, SendPromptPayload } from '@ehub/shared/types'

vi.mock('electron', () => ({
  app: { getPath: () => tmpdir(), getAppPath: () => tmpdir(), isPackaged: false },
  BrowserWindow: class {},
  Notification: { isSupported: () => false },
  dialog: {},
  shell: {},
  ipcMain: {},
  screen: {},
  safeStorage: {}
}))

import { buildAgyCliArgs, buildComposedPrompt } from '../src/main/services/agent/agyAdapter'
import { parseAgyNdjsonLine } from '../src/main/services/agent/ndjsonParser'
import { listProjectFiles } from '../src/main/services/agent/unattended'
import { SchedulerService } from '../src/main/services/scheduler/schedulerService'

const root = mkdtempSync(join(tmpdir(), 'ehub-unattended-'))
mkdirSync(join(root, 'ho-so'))
mkdirSync(join(root, 'node_modules'))
writeFileSync(join(root, 'viec.txt'), 'abc')
writeFileSync(join(root, 'ho-so', 'bien-ban.txt'), 'abc')
writeFileSync(join(root, 'node_modules', 'bo-qua.js'), '')
writeFileSync(join(root, '.env'), 'SECRET=1')

afterAll(() => rmSync(root, { recursive: true, force: true }))

const payload: SendPromptPayload = {
  conversationId: 'c',
  messageId: 'm',
  projectPath: root,
  prompt: 'Tổng hợp việc trong tuần',
  unattended: true,
  // Cố ý truyền cấu hình "mạnh tay" để chắc chắn lượt không người duyệt bỏ qua.
  mode: 'accept-edits',
  computerUseEnabled: true,
  eofficeAvailable: true
}

function permissions(p: SendPromptPayload): { allow: string[]; deny?: string[] } {
  const args = buildAgyCliArgs(p)
  return JSON.parse(args[args.indexOf('--settings') + 1]).permissions
}

describe('lượt không người duyệt', () => {
  it('không dùng --mode hay bỏ qua quyền, chặn lệnh và ghi tệp', () => {
    const args = buildAgyCliArgs(payload)
    expect(args).not.toContain('--mode')
    expect(args).not.toContain('--dangerously-skip-permissions')

    const { allow, deny } = permissions(payload)
    expect(deny).toEqual(
      expect.arrayContaining(['command(*)', 'unsandboxed(*)', 'write_file(*)', 'execute_url(*)'])
    )
    for (const tool of ['xlsx_write_cells', 'xlsx_create', 'docs_apply', 'desktop_ask_user']) {
      expect(allow.some((rule) => rule.endsWith(`/${tool})`))).toBe(false)
      expect(deny!.some((rule) => rule.endsWith(`/${tool})`))).toBe(true)
    }
    expect(allow).toContain('mcp(eoffice/docs_read)')
  })

  it('lượt có người dùng chỉ bị chặn theo luật trò chuyện, không chặn công cụ MCP', () => {
    const { deny } = permissions({ ...payload, unattended: false })
    expect(deny!.some((rule) => rule.startsWith('mcp('))).toBe(false)
  })

  it('lời nhắc có quy tắc chỉ đọc và danh sách tệp, không mời hỏi lại', () => {
    const prompt = buildComposedPrompt(payload)
    expect(prompt).toContain('KHÔNG có người duyệt')
    expect(prompt).toContain('viec.txt')
    expect(prompt).not.toContain('desktop_ask_user')
    expect(prompt).not.toContain('desktop_batch')
  })

  it('danh sách tệp bỏ qua tệp ẩn, thư mục phụ thuộc và có giới hạn', () => {
    const listing = listProjectFiles(root)
    expect(listing).toContain('ho-so/bien-ban.txt')
    expect(listing).not.toContain('bo-qua.js')
    expect(listing).not.toContain('.env')
    expect(listProjectFiles(root, 1)).toContain('rút gọn')
  })

  it('đọc denied_actions của agy', () => {
    const event = parseAgyNdjsonLine(
      JSON.stringify({
        event: 'result',
        result: {
          status: 'SUCCESS',
          response: '',
          denied_actions: [{ action: 'command', display_name: 'Bash' }]
        }
      }),
      'c',
      'm'
    )
    expect(event).toMatchObject({ type: 'result', deniedActions: ['command'] })
  })
})

async function runScheduled(
  events: Array<Record<string, unknown>>
): Promise<{ task: ScheduledTask; sent: SendPromptPayload }> {
  let task: ScheduledTask = {
    id: 't1',
    name: 'Báo cáo tuần',
    prompt: 'Tổng hợp',
    projectPath: root,
    intervalMinutes: 60,
    enabled: true,
    createdAt: 0
  } as ScheduledTask
  let sent!: SendPromptPayload
  const storage = {
    getState: () => ({ scheduledTasks: [task], settings: {} }),
    upsertScheduledTask: (next: ScheduledTask) => {
      task = next
    }
  }
  const adapter = {
    sendPrompt: async (
      p: SendPromptPayload,
      _path: string | undefined,
      onEvent: (e: AgyStreamEvent) => void
    ) => {
      sent = p
      for (const e of events) onEvent(e as AgyStreamEvent)
    },
    abortAll: () => {}
  }
  const service = new SchedulerService(storage as never, () => {}, adapter as never)
  await service.runTaskNow('t1')
  return { task, sent }
}

describe('SchedulerService', () => {
  const result = { type: 'result', status: 'SUCCESS' }

  it('chạy ở chế độ không người duyệt và lưu nội dung trả về', async () => {
    const { task, sent } = await runScheduled([
      { type: 'text_delta', delta: 'Có 2 việc đến hạn.' },
      result
    ])
    expect(sent.unattended).toBe(true)
    expect(sent.computerUseEnabled).toBe(false)
    expect(task.lastStatus).toBe('success')
    expect(task.lastOutput).toBe('Có 2 việc đến hạn.')
  })

  it('kết quả rỗng không được báo thành công', async () => {
    const { task } = await runScheduled([{ ...result, response: '  \n' }])
    expect(task.lastStatus).toBe('error')
    expect(task.lastOutput).toContain('không trả về nội dung')
  })

  it('bị từ chối quyền giữa chừng là lỗi, vẫn giữ phần đã viết', async () => {
    const { task } = await runScheduled([
      { type: 'text_delta', delta: 'Tôi sẽ kiểm tra thư mục.' },
      { ...result, deniedActions: ['command'] }
    ])
    expect(task.lastStatus).toBe('error')
    expect(task.lastOutput).toContain('command')
    expect(task.lastOutput).toContain('Tôi sẽ kiểm tra thư mục.')
  })
})
