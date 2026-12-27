import type { ChatMessage } from '@ehub/shared/types'
import { isFileWriteTool } from './liveDraft'

/** Lời báo của lõi khi luật chặn một công cụ ("Matches user-configured deny rule"), khác với lỗi ghi tệp thường. */
const DENIED = /deny rule|permission denied|not permitted by|từ chối quyền|bị chặn/i

/** Tên thao tác ghi tệp trong ghi chú "Đã chặn thao tác chưa được phép (…)". */
const DENIED_NOTE = /^Đã chặn thao tác chưa được phép \([^)]*(write|edit|replace|create_file|save_file)/i

/** AI không thử ghi mà nhắc người dùng tự đổi cách làm (theo hướng dẫn của ứng dụng). */
const REMINDER = /Tự sửa tệp/i

export interface EditPermissionRequest {
  /** Các tệp AI định ghi, nếu biết. */
  files: string[]
}

/**
 * Lượt trả lời này có dừng vì chế độ Trò chuyện không cho ghi tệp không?
 * Chỉ dùng cho lượt chạy ở chế độ Trò chuyện; lượt đang chạy hoặc bị dừng thì không xét.
 */
export function editPermissionNeeded(message: ChatMessage): EditPermissionRequest | null {
  if (message.role !== 'assistant' || (message.status !== 'done' && message.status !== 'error')) return null
  const denied = (message.toolCalls ?? []).filter(
    (c) => c.state === 'ERROR' && isFileWriteTool(c.toolName) && (!c.output || DENIED.test(c.output))
  )
  if (denied.length === 0 && !isDeniedEditNote(message.statusNote) && !REMINDER.test(message.content)) return null
  const files = denied.flatMap((c) => {
    const p = c.parameters ?? {}
    const path = p.Path ?? p.TargetFile ?? p.path ?? p.file_path ?? p.filePath
    return typeof path === 'string' && path.trim() ? [path.trim()] : []
  })
  return { files: [...new Set(files)] }
}

/** Ghi chú chặn thao tác ghi tệp: khung xin phép đã nói thay nên không cần hiện thêm. */
export function isDeniedEditNote(note: string | undefined): boolean {
  return Boolean(note && DENIED_NOTE.test(note))
}

/** Tin nhắn hiện trong hội thoại khi người dùng đồng ý. */
export const EDIT_APPROVED_TEXT = 'Đồng ý cho sửa tệp. Hãy làm tiếp.'

/** Nội dung thực gửi cho AI khi người dùng đồng ý. */
export function editApprovedPrompt(files: string[]): string {
  const which = files.length > 0 ? ` Tệp bị chặn ở lượt trước: ${files.join(', ')}.` : ''
  return `[Người dùng vừa đồng ý chuyển sang "Tự sửa tệp": công cụ ghi và sửa tệp trong thư mục dự án nay dùng được.${which}] Hãy làm nốt đúng việc sửa tệp đã yêu cầu ở trên, không sửa tệp khác, rồi báo ngắn gọn đã sửa những gì.`
}
