import type { Conversation } from '@ehub/shared/types'
import { sanitizeSavedReview } from '@ehub/shared/review'
import { detectSecretStamp } from '../security/classificationGuard'

/**
 * Trước khi lưu hội thoại: kiểm tra kết quả thẩm định đi kèm (đúng khuôn, trong giới hạn kích
 * thước) và bỏ nó nếu có dấu độ mật. Dự thảo có dấu độ mật vốn đã bị chặn lúc thẩm định; quét lại
 * ở đây vì văn bản có thể đổi sau đó và vì dữ liệu từ renderer không được tin mặc định.
 */
export function withSanitizedReview(conversation: Conversation): Conversation {
  if (conversation.reviewResult === undefined) return conversation
  const clean = sanitizeSavedReview(conversation.reviewResult, {
    hasSecret: (text) => detectSecretStamp(text) !== null
  })
  const { reviewResult: _dropped, ...rest } = conversation
  void _dropped
  return clean ? { ...rest, reviewResult: clean } : rest
}
