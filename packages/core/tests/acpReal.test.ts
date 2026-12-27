/**
 * Chạy thật với `agy` cài trên máy (bỏ qua nếu không đặt EGOVAI_ACP_REAL=1):
 *   set EGOVAI_ACP_REAL=1 && pnpm vitest run packages/core/tests/acpReal.test.ts
 * Tốn một vài lượt rất ngắn của hạn mức; kết quả (các sự kiện thật gặp) in ra màn hình.
 */
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterAll, describe, expect, it } from 'vitest'
import { AcpAgyAdapter } from '../src/main/services/agent/acpAdapter'
import { AgentRouter } from '../src/main/services/agent/agentRouter'
import { AgyCliAdapter } from '../src/main/services/agent/agyAdapter'
import { deniedActionsNote } from '../src/renderer/utils/conversationTools'
import { editApprovedPrompt, editPermissionNeeded } from '../src/renderer/utils/editPermission'
import type { AgyStreamEvent, SendPromptPayload, ToolCallBlock } from '@ehub/shared/types'

const real = process.env.EGOVAI_ACP_REAL === '1'
const dir = real ? mkdtempSync(join(tmpdir(), 'egovai-acp-real-')) : ''
afterAll(() => {
  try {
    if (dir) rmSync(dir, { recursive: true, force: true })
  } catch {
    // agy còn giữ thư mục một lúc: bỏ qua
  }
})

const waitFor = async (cond: () => boolean, ms: number): Promise<void> => {
  const start = Date.now()
  while (!cond()) {
    if (Date.now() - start > ms) throw new Error('hết thời gian chờ')
    await new Promise((r) => setTimeout(r, 100))
  }
}
const done = (ev: AgyStreamEvent[]): boolean => ev.some((e) => e.type === 'result' || e.type === 'error')

describe.runIf(real)('ACP với agy thật', () => {
  it('lượt ngắn, rồi mở lại bằng session/load ở tiến trình mới', async () => {
    const payload = (over: Partial<SendPromptPayload>): SendPromptPayload => ({
      conversationId: 'real-1',
      messageId: 'm1',
      projectPath: dir,
      prompt: 'Trả lời đúng một từ: xin chào',
      mode: 'default',
      computerUseEnabled: false,
      ...over
    })
    const a = new AcpAgyAdapter()
    const ev1: AgyStreamEvent[] = []
    await a.sendPrompt(payload({}), undefined, (e) => ev1.push(e))
    await waitFor(() => done(ev1), 90000)
    console.log('LẦN 1', JSON.stringify(ev1.map((e) => e.type)))
    const result = ev1.find((e) => e.type === 'result')
    expect(result).toBeTruthy()
    const sid = (ev1.find((e) => e.type === 'init') as { agyConversationId: string }).agyConversationId
    console.log('PHIÊN', sid, 'TIÊU ĐỀ', JSON.stringify(ev1.find((e) => e.type === 'session_title')))
    a.abortAll()

    const b = new AcpAgyAdapter()
    const ev2: AgyStreamEvent[] = []
    await b.sendPrompt(
      payload({ messageId: 'm2', agyConversationId: sid, prompt: 'Từ bạn vừa trả lời là gì? Chỉ nêu đúng từ đó.' }),
      undefined,
      (e) => ev2.push(e)
    )
    await waitFor(() => done(ev2), 90000)
    console.log('LẦN 2 (session/load)', JSON.stringify(ev2.map((e) => e.type)))
    const text = ev2.filter((e) => e.type === 'text_delta').map((e) => (e as { delta: string }).delta).join('')
    console.log('TRẢ LỜI SAU KHI MỞ LẠI:', text)
    expect(ev2.some((e) => e.type === 'error')).toBe(false)
    b.abortAll()
  }, 200000)

  it('hỏi quyền khi chạy lệnh, rồi Dừng giữa chừng và chạy tiếp cùng phiên', async () => {
    const asks: Array<{ toolName: string; kind: string; title: string }> = []
    const a = new AcpAgyAdapter({
      requestPermission: async (ask) => {
        asks.push({ toolName: ask.toolName, kind: ask.kind, title: ask.title })
        return { allow: true }
      }
    })
    const base: SendPromptPayload = {
      conversationId: 'real-2',
      messageId: 'p1',
      projectPath: dir,
      prompt: 'Chạy lệnh shell: echo xin-chao > c.txt rồi trả lời OK.',
      mode: 'default',
      computerUseEnabled: false
    }
    const ev1: AgyStreamEvent[] = []
    await a.sendPrompt(base, undefined, (e) => ev1.push(e))
    await waitFor(() => done(ev1), 90000)
    console.log('QUYỀN', JSON.stringify(asks), 'SỰ KIỆN', JSON.stringify(ev1.map((e) => e.type)))
    expect(asks.length).toBeGreaterThan(0)
    expect(ev1.some((e) => e.type === 'result')).toBe(true)

    const sid = (ev1.find((e) => e.type === 'init') as { agyConversationId: string }).agyConversationId
    const ev2: AgyStreamEvent[] = []
    await a.sendPrompt(
      { ...base, messageId: 'p2', agyConversationId: sid, prompt: 'Viết bài văn 1500 từ về lịch sử Hà Nội.' },
      undefined,
      (e) => ev2.push(e)
    )
    await waitFor(() => ev2.some((e) => e.type === 'text_delta' || e.type === 'tool_update') || done(ev2), 60000).catch(() => undefined)
    const t0 = Date.now()
    a.abort('real-2')
    const ev3: AgyStreamEvent[] = []
    await a.sendPrompt(
      { ...base, messageId: 'p3', agyConversationId: sid, prompt: 'Trả lời đúng một từ: ổn' },
      undefined,
      (e) => ev3.push(e)
    )
    await waitFor(() => done(ev3), 90000)
    console.log('DỪNG→LƯỢT MỚI', Date.now() - t0, 'ms', JSON.stringify(ev3.map((e) => e.type)), JSON.stringify(ev3.filter((e) => e.type === 'error')), 'LƯỢT BỊ HUỶ CÓ KẾT QUẢ?', ev2.some((e) => e.type === 'result' || e.type === 'error'))
    expect(ev3.some((e) => e.type === 'result')).toBe(true)
    a.abortAll()
  }, 300000)

  it('Trò chuyện không ghi được tệp và xin phép; đồng ý thì sửa tiếp trong cùng hội thoại', async () => {
    const file = join(dir, 'ghi-chu.md')
    writeFileSync(file, 'Mau: do\n')
    const router = new AgentRouter(new AgyCliAdapter(), new AcpAgyAdapter(), () => 'acp')
    const run = async (over: Partial<SendPromptPayload>): Promise<AgyStreamEvent[]> => {
      const ev: AgyStreamEvent[] = []
      await router.sendPrompt(
        { conversationId: 'real-3', messageId: 'q', projectPath: dir, prompt: '', effort: 'low', computerUseEnabled: false, ...over },
        undefined,
        (e) => ev.push(e)
      )
      await waitFor(() => done(ev), 100000)
      return ev
    }
    const textOf = (ev: AgyStreamEvent[]): string =>
      ev.filter((e) => e.type === 'text_delta').map((e) => (e as { delta: string }).delta).join('')

    const ev1 = await run({ messageId: 'q1', mode: 'default', prompt: 'Sửa tệp ghi-chu.md: đổi chữ "do" thành "xanh".' })
    const tools = new Map<number, ToolCallBlock>()
    for (const e of ev1) if (e.type === 'tool_update') tools.set(e.toolCall.stepIndex, { ...tools.get(e.toolCall.stepIndex), ...e.toolCall })
    const result = ev1.find((e) => e.type === 'result') as Extract<AgyStreamEvent, { type: 'result' }>
    console.log('LẦN 1', JSON.stringify([...tools.values()]), JSON.stringify(result.deniedActions), textOf(ev1))
    expect(readFileSync(file, 'utf8')).toBe('Mau: do\n')
    const need = editPermissionNeeded({
      id: 'q1', role: 'assistant', createdAt: 1, status: 'done', content: textOf(ev1) || (result.response ?? ''),
      toolCalls: [...tools.values()],
      statusNote: result.deniedActions?.length ? deniedActionsNote(result.deniedActions) : undefined
    })
    console.log('XIN PHÉP', JSON.stringify(need))
    expect(need).not.toBeNull()

    const ev2 = await run({
      messageId: 'q2', mode: 'accept-edits', agyConversationId: result.agyConversationId, prompt: editApprovedPrompt(need!.files)
    })
    console.log('LẦN 2', JSON.stringify(ev2.map((e) => e.type)), textOf(ev2))
    expect(ev2.some((e) => e.type === 'error')).toBe(false)
    expect(readFileSync(file, 'utf8')).toBe('Mau: xanh\n')
    router.abortAll()
  }, 220000)
})
