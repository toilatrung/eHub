import type { AgentProtocol, AgyStreamEvent, SendPromptPayload } from '@ehub/shared/types'

/** Giao diện chung của hai adapter (stream-json và ACP). */
export interface AgentAdapterLike {
  sendPrompt(
    payload: SendPromptPayload,
    overrideBinaryPath: string | undefined,
    onEvent: (event: AgyStreamEvent) => void
  ): Promise<void>
  abort(conversationId: string): boolean
  abortAll(): void
}

/**
 * Chọn adapter theo cờ trong Cài đặt cho từng lượt gửi. Lượt không người duyệt (tác vụ định kỳ)
 * luôn đi đường stream-json vì có sẵn luật chặn ghi/lệnh theo phiên.
 * Một hội thoại đang chạy ở giao thức nào thì Dừng được chuyển đúng tới giao thức đó.
 */
export class AgentRouter {
  private active = new Map<string, AgentProtocol>()

  constructor(
    private readonly streamJson: AgentAdapterLike,
    private readonly acp: AgentAdapterLike,
    private readonly getProtocol: () => AgentProtocol
  ) {}

  protocolFor(payload: Pick<SendPromptPayload, 'unattended'>): AgentProtocol {
    return payload.unattended ? 'stream-json' : this.getProtocol()
  }

  async sendPrompt(
    payload: SendPromptPayload,
    overrideBinaryPath: string | undefined,
    onEvent: (event: AgyStreamEvent) => void
  ): Promise<void> {
    const protocol = this.protocolFor(payload)
    const other = protocol === 'acp' ? this.streamJson : this.acp
    // Đổi giao thức giữa hai lượt: đóng phiên bên kia để không giữ tiến trình thừa.
    const previous = this.active.get(payload.conversationId)
    if (previous && previous !== protocol) other.abort(payload.conversationId)
    this.active.set(payload.conversationId, protocol)
    const adapter = protocol === 'acp' ? this.acp : this.streamJson
    await adapter.sendPrompt(payload, overrideBinaryPath, onEvent)
  }

  abort(conversationId: string): boolean {
    const a = this.streamJson.abort(conversationId)
    const b = this.acp.abort(conversationId)
    return a || b
  }

  abortAll(): void {
    this.streamJson.abortAll()
    this.acp.abortAll()
  }
}
