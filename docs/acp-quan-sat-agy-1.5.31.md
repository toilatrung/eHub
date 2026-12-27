# ACP của `agy` 1.5.31: dạng thông điệp quan sát từ bản chạy thật

Ghi lại ngày 22/12/2026 trên máy phát triển (`agy --version` = 1.5.31, Windows 11, đăng nhập Google AI Pro). Tài liệu chính thức chưa mô tả đầy đủ; mọi dạng dưới đây thấy trực tiếp khi chạy `agy acp`. Bản ghi rút gọn nằm ở `packages/core/tests/fixtures/acp/`.

## Khởi động
- `agy acp` nói JSON-RPC 2.0, mỗi thông điệp một dòng, qua stdio. Cờ đáng chú ý: `--add-dir`, `--sandbox`, `--dangerously-skip-permissions` (không dùng), `--process-per-session`.
- `initialize` (`protocolVersion: 1`) trả `agentInfo.name = "Antigravity ACP Server"`, `agentCapabilities.loadSession = true`, `sessionCapabilities` gồm `resume`, `close`, `load`, `list`, `fork`, `additionalDirectories`, `promptCapabilities` gồm `image`, `audio`, `embeddedContext`. `_meta.antigravity` có `turnUsage`, `systemPrompt.append`, `autoReview`.
- `session/new {cwd, mcpServers: []}` trả `sessionId` (UUID, dùng chung với `--conversation` của giao diện dòng lệnh), `models`, `modes` (default, accept-edits, auto, plan) và `configOptions` (`model`, `thought_level`, `mode`).
- Máy chủ MCP đã đăng ký bằng `agy mcp add` (egovai-desktop, eoffice) được dùng chung, không cần truyền qua `mcpServers`.

## Điều khiển phiên (đều trả `{}` hoặc `configOptions`)
- `session/set_mode {sessionId, modeId}`, `session/set_model {sessionId, modelId}` (cùng mã với `agy models`, ví dụ `claude-sonnet-5-5-low`), `session/set_config_option {sessionId, configId: "thought_level", value}`.
- `session/list {cwd}` liệt kê phiên (cả phiên tạo bằng dòng lệnh thường).
- `session/cancel {sessionId}` là thông báo (không có `id`). Lời nhắc đang chạy trả `stopReason: "cancelled"` kèm `usage`. Trong lúc huỷ chưa xong, `session/prompt` mới bị từ chối bằng lỗi "the running prompt is being cancelled; wait for it to finish": adapter phải giữ lời nhắc mới cho đến khi lượt huỷ kết thúc.
- `session/prompt` gửi khi lượt trước còn chạy KHÔNG ngắt lượt trước: lõi xếp hàng và chạy tuần tự (lượt sau chạy sau khi lượt trước trả `end_turn`).
- `session/load {sessionId, cwd, mcpServers: []}` phát lại lịch sử bằng `session/update` (`user_message_chunk`, `tool_call` với `status: "completed"`, `agent_message_chunk`) rồi mới trả kết quả. Sau khi mở lại ở tiến trình mới, mô hình nhớ nội dung hội thoại cũ.
- Lệnh `/goal`, `/compact`, `/schedule` gửi như văn bản của `session/prompt` (phải nằm đầu lời nhắc, không kèm lời mở đầu). `/goal` kết thúc câu trả lời bằng dấu `<!-- GOAL_COMPLETE -->`. `/compact` không phát văn bản, chỉ giảm token ngữ cảnh.

## `session/update` (params.update.sessionUpdate)
| Giá trị | Nội dung quan sát |
|---|---|
| `available_commands_update` | `availableCommands[{name, description}]`: goal, compact, schedule, browser, plan, grill-me, teamwork, learn… |
| `usage_update` | `used`, `size` (cửa sổ ngữ cảnh, khoảng 1.048.576); `_meta.antigravity.turnUsage {inputTokens, outputTokens, cachedReadTokens, cachedWriteTokens, thoughtTokens, totalTokens}` |
| `session_info_update` | `title`: lõi tự đặt theo toàn bộ lời nhắc đầu (kể cả phần hướng dẫn eGovAI gắn thêm) nên thường lệch nội dung |
| `agent_thought_chunk` | `content {type: "text", text}`, `messageId: "step-N"` |
| `agent_message_chunk` | như trên; chữ trả về từng đoạn |
| `tool_call` | `toolCallId`, `name` (read_file, write_file, run_command…), `args` (Path, Content…), `status: "in_progress"`, `kind` (read, edit, execute…), `title`, `locations`, `rawInput` |
| `tool_call_update` | như `tool_call` với `status` `in_progress` rồi `completed`; có `rawOutput` (chuỗi, hoặc `{output, exit_code}`) và `content` (`type: "content"` hoặc `type: "diff"` với `path`, `newText`) |
| `current_mode_update`, `config_option_update` | phát sau `set_mode`, `set_model` |

Kết quả `session/prompt`: `{stopReason: "end_turn" | "cancelled", usage {inputTokens, outputTokens, cachedReadTokens, cachedWriteTokens, thoughtTokens, totalTokens}}`.

## Cấp quyền
`session/request_permission` là yêu cầu từ lõi (`id` kiểu chuỗi, ví dụ `"1"`): `params.toolCall` (như `tool_call`, `status: "pending"`) và `options [{optionId: "allow", kind: "allow_once"}, {optionId: "deny", kind: "reject_once"}]`. Trả `{outcome: {outcome: "selected", optionId}}` hoặc `{outcome: {outcome: "cancelled"}}`.
Quan sát: ở chế độ `default`, `read_file` và `write_file` trong thư mục dự án KHÔNG hỏi quyền; `run_command` (kind `execute`) có hỏi.
Thử lại với agy 1.6.4 (27/12/2026): vẫn vậy, và `agy --settings {permissions: ask/deny} acp` bị bỏ qua. Vì thế `AgentRouter` chỉ dùng ACP khi người dùng chọn "Tự sửa tệp"; Trò chuyện và Lập kế hoạch đi stream-json, nơi luật `deny` có tác dụng.

## Chưa thấy / chưa dùng
Sự kiện `plan` (danh sách bước) và dạng thẻ subagent chưa gặp trong các lượt thử ngắn; chưa làm phần hiển thị checklist/subagent. Lỗi quá tải (503) của máy chủ chưa gặp khi chạy ACP, nên chuyển mô hình dự phòng tự động mới có ở đường stream-json.
