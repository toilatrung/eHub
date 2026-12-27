import { describe, expect, it } from 'vitest'
import type { ChatMessage, ToolCallBlock } from '@ehub/shared/types'
import { editApprovedPrompt, editPermissionNeeded, isDeniedEditNote } from '../src/renderer/utils/editPermission'
import { deniedActionsNote } from '../src/renderer/utils/conversationTools'

const msg = (m: Partial<ChatMessage>): ChatMessage => ({ id: 'a', role: 'assistant', content: 'Xong.', createdAt: 1, status: 'done', ...m })
const call = (c: Partial<ToolCallBlock>): ToolCallBlock => ({ stepIndex: 1, toolName: 'replace_file_content', state: 'ERROR', parameters: { TargetFile: 'D:\\x\\a.md' }, ...c })

describe('xin phép sửa tệp ở chế độ Trò chuyện', () => {
  it('nhận ra công cụ ghi tệp bị chặn và nêu tên tệp, không lặp', () => {
    const toolCalls = [call({ output: 'Matches user-configured deny rule' }), call({ stepIndex: 2 })]
    expect(editPermissionNeeded(msg({ toolCalls }))).toEqual({ files: ['D:\\x\\a.md'] })
  })
  it('lỗi ghi tệp thông thường, công cụ khác và lượt ghi được thì không hỏi', () => {
    expect(editPermissionNeeded(msg({ toolCalls: [call({ output: 'target content not matched' })] }))).toBeNull()
    expect(editPermissionNeeded(msg({ toolCalls: [call({ toolName: 'run_command', output: 'permission denied' })] }))).toBeNull()
    expect(editPermissionNeeded(msg({ toolCalls: [call({ state: 'DONE' })] }))).toBeNull()
  })
  it('nhận ra ghi chú chặn thao tác của ứng dụng, chỉ với thao tác ghi tệp', () => {
    expect(editPermissionNeeded(msg({ statusNote: deniedActionsNote(['write_file']) }))).toEqual({ files: [] })
    expect(isDeniedEditNote(deniedActionsNote(['command', 'edit_file']))).toBe(true)
    expect(editPermissionNeeded(msg({ statusNote: deniedActionsNote(['command']) }))).toBeNull()
  })
  it('nhận ra khi AI chỉ nhắc đổi sang Tự sửa tệp', () => {
    expect(editPermissionNeeded(msg({ content: 'Hãy chọn "Tự sửa tệp" ở mục "Cách làm".' }))).toEqual({ files: [] })
  })
  it('lượt đang chạy, bị dừng hoặc tin của người dùng thì không hỏi', () => {
    const content = 'Tự sửa tệp'
    expect(editPermissionNeeded(msg({ content, status: 'streaming' }))).toBeNull()
    expect(editPermissionNeeded(msg({ content, status: 'aborted' }))).toBeNull()
    expect(editPermissionNeeded(msg({ content, role: 'user' }))).toBeNull()
  })
  it('lời gửi cho AI nêu tệp bị chặn', () => {
    expect(editApprovedPrompt(['a.md'])).toContain('a.md')
  })
})
