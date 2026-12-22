# Thiết kế: Tổ thẩm định văn bản (multi-agent)

Ngày: 14/12/2026, bổ sung 15/12/2026 và 22/12/2026 · Trạng thái: đang triển khai (giao diện đã bấm thử ngày 22/12/2026; xong bước 1 đến 4; bước 5 đến 7 đã chạy thật một lượt ngày 15/12/2026, xem mục 10) · Áp dụng: lõi chung, bật cho eGovAI trước

## 1. Mục tiêu

Cán bộ bấm **Thẩm định** trên một dự thảo ở tab Tài liệu. Nhiều tác nhân rà song song, ứng dụng trả về một danh sách góp ý; cán bộ chọn chỗ nào thì sửa chỗ đó.

Từ 15/12/2026 mở rộng cho lập kế hoạch và vận hành sự kiện: thêm tác nhân Ngân sách và Rủi ro, chế độ **Sự kiện**, tác nhân **Chủ tọa** lập biên bản, và chế độ **Mô phỏng sự cố** (mục 2.1 đến 2.3).

Ngoài phạm vi bản đầu: tệp `.xlsx`, thẩm định hàng loạt, vai trò do người dùng tự định nghĩa, chạy tự động theo lịch.

## 2. Luồng sử dụng

1. Bấm **Thẩm định**, chọn **Nhanh**, **Sự kiện**, **Đầy đủ** hoặc **Mô phỏng sự cố…**.
2. Hộp xác nhận nêu số tác nhân và việc nội dung sẽ được gửi lên dịch vụ AI.
3. Bảng tiến độ hiện từng tác nhân: chờ, đang chạy, xong, lỗi. Có nút **Dừng**.
4. Danh sách góp ý nhóm theo mức độ. Mỗi góp ý gồm đoạn gốc, vấn đề, đề xuất, nguồn (nếu có).
5. Cán bộ tích chọn rồi bấm **Áp dụng**. Có thể hoàn tác về bản trước khi áp.

| Chế độ | Tác nhân |
|---|---|
| Nhanh | Thể thức, Văn phong |
| Sự kiện | Thể thức, Ngân sách, Rủi ro, Nội dung và số liệu; sau đó Chủ tọa |
| Đầy đủ | Thể thức, Căn cứ pháp lý, Nội dung và số liệu, Văn phong, Ngân sách, Rủi ro; sau đó Chủ tọa |
| Mô phỏng sự cố | Một tác nhân mô phỏng vận hành; không có Chủ tọa |

Chế độ Đầy đủ trước 15/12 chỉ có 4 tác nhân; số đo ở mục 10 là của bản 4 tác nhân đó.

### 2.1. Ngân sách và Rủi ro

- **Ngân sách (`budget`)**: tính lại phép nhân, tổng, tỷ lệ; so tổng ở phần tóm tắt với bảng chi tiết; khoản chi vượt định mức **chỉ khi định mức có trong dự thảo hoặc tệp kèm** (lời nhắc cấm tự viện dẫn định mức ngoài); khoản chi thiếu căn cứ; khoản chi có ở nội dung mà không có ở dự toán, hoặc ngược lại. Không dùng công cụ, không tra cứu web.
- **Rủi ro (`risk`)**: lịch trùng, thiếu nhân sự, địa điểm (sức chứa, thiết bị, lối thoát), an toàn (PCCC, y tế, giao thông, thời tiết), thiếu phương án dự phòng. Chỉ nêu điều suy ra được từ tài liệu. Không dùng công cụ.

Hai tác nhân này không cần `sourceUrl`; chỉ góp ý pháp lý mới bị hạ xuống "chưa kiểm chứng" khi thiếu nguồn.

### 2.2. Chủ tọa

Chạy **sau cùng** ở chế độ Sự kiện và Đầy đủ, chỉ khi có ít nhất một tác nhân xong. Đầu vào: danh sách góp ý **đã gộp** (mã, mức độ, tác nhân, đoạn trích, vấn đề; không kèm đoạn sửa) và danh sách các cặp xung đột. Đầu ra theo khuôn JSON (`MINUTES_SCHEMA`):

```json
{ "verdict": "approved | approved_with_changes | rejected",
  "reason": "…",
  "priorities": [ { "findingId": "budget-1", "action": "…" } ] }
```

Ràng buộc do **mã** bảo đảm, không dựa vào lời nhắc:

- Khuôn không có trường nào để tạo góp ý hay đoạn sửa; `parseMinutes` chỉ đọc `verdict`, `reason`, `priorities` và bỏ mọi trường khác. Danh sách góp ý do `mergeFindings` tạo ra không bị Chủ tọa đụng tới.
- `findingId` không có trong danh sách (hoặc trùng, hoặc `action` rỗng) bị bỏ và đếm vào `droppedPriorities`.
- Kết luận `approved` mà còn góp ý `must_fix`, hoặc còn tác nhân lỗi, thì biên bản mang `warning` do mã sinh ra.
- Chủ tọa lỗi hoặc sai khuôn: sự kiện `done` vẫn có đủ góp ý, thêm `chairError`, không có `minutes`.
- Chủ tọa dùng chung hàng đợi (tối đa 2 tiến trình), cùng danh sách cấm quyền và thư mục tạm rỗng (`runStructured`).

Biên bản xuất thành tài liệu Word qua `minutesToMarkdown` rồi `saveDraftDocx` (thư mục Van-ban của dự án): kết luận, lý do, thứ tự xử lý, xung đột giữa các tác nhân, tác nhân chưa thẩm định, sự cố đã mô phỏng. Không thêm số liệu nào ngoài dữ liệu của đợt.

### 2.3. Mô phỏng sự cố

Người dùng chọn trong 5 gợi ý (`INCIDENT_PRESETS`) hoặc tự nhập, **1 đến 3 sự cố** (`normalizeIncidents`: bỏ rỗng và trùng, bỏ ký tự điều khiển và `<>`, tối đa 200 ký tự mỗi sự cố). Tác nhân `incident` đóng vai người điều hành, đối chiếu kế hoạch với từng sự cố và chỉ báo chỗ chưa có hoặc chưa đủ phương án, dưới dạng góp ý cùng khuôn (`quote` là đoạn kế hoạch đáng lẽ phải có phương án, `problem` mở đầu "Sự cố N:"). Góp ý đi qua `mergeFindings` như mọi góp ý khác: đoạn trích không có trong kế hoạch bị bỏ. Sự cố được quét dấu độ mật cùng với dự thảo (quét bản người dùng gõ, trước khi làm sạch) và đưa vào lời nhắc trong khối dữ liệu có nonce.

## 3. Kiến trúc

```text
Tab Tài liệu ── review:start ──> ReviewOrchestrator (main)
                                   1. quét độ mật (văn bản + tệp kèm)
                                   2. ghi nhật ký kiểm toán
                                   3. hàng đợi, tối đa 2 tiến trình agy
                                        ├─ Thể thức
                                        ├─ Căn cứ pháp lý (search_web)
                                        ├─ Nội dung, số liệu
                                        ├─ Văn phong
                                        ├─ Ngân sách, dự toán      (event, full)
                                        ├─ Rủi ro, vận hành        (event, full)
                                        └─ Mô phỏng sự cố          (incident)
                                   4. kiểm tra và gộp góp ý (mã thường)
                                   5. Chủ tọa → biên bản            (event, full)
Tab Tài liệu <── review:event ──   6. tiến độ, kết quả
```

**Gộp góp ý vẫn làm bằng mã** (trùng, xung đột, xếp mức độ): rẻ, ổn định, kiểm thử được. Từ 15/12/2026 có thêm Chủ tọa, nhưng Chủ tọa **không gộp**: chỉ đọc kết quả đã gộp để kết luận và xếp thứ tự xử lý, và chỉ chạy ở chế độ Sự kiện, Đầy đủ. Chi phí: thêm một lượt gọi `agy` cho mỗi đợt có Chủ tọa; chưa đo.

## 4. Gọi lõi AI

### 4.1. Đã thử ngày 14/12/2026

Câu hỏi thử: Nghị định 30/2020/NĐ-CP ban hành ngày nào, kèm `--json-schema`. Mỗi cấu hình chỉ chạy một đến hai lần.

| Cấu hình | Kết quả |
|---|---|
| `--mode plan`, không dặn gì | Tác nhân gọi lệnh `curl`, bị từ chối vì chạy không người duyệt; `status: SUCCESS` nhưng `response` rỗng |
| `--mode plan`, cấm chạy lệnh | Có `structured_output`, nhưng tác nhân tự lập `implementation_plan.md` và xin xác nhận; URL là link chuyển hướng của dịch vụ tìm kiếm |
| Chế độ mặc định, cấm chạy lệnh | `structured_output` đúng khuôn, URL trang `vanban.chinhphu.vn`; 80 giây, khoảng 29 nghìn token, nhiều lượt `search_web` |

### 4.2. Cấu hình chọn

- Không dùng `--mode plan`.
- Không dùng `--dangerously-skip-permissions`.
- **Bắt buộc** nạp danh sách cấm qua `--settings`: `{"permissions":{"deny":["write_file(*)","command(*)","read_file(*)","mcp(*)","unsandboxed(*)","execute_url(*)"]}}`.
- Cờ: `--input-format stream-json --output-format stream-json --json-schema <tệp> --model <đã chọn> --print-timeout <giới hạn>`.
- Mỗi tác nhân chạy trong một thư mục tạm rỗng, không phải thư mục dự án; xong thì xoá.
- Văn bản và tệp kèm (đã trích thành chữ) gửi qua stdin.
- Lời nhắc luôn ghi: không chạy lệnh, không tạo tệp, không mở trình duyệt. Tác nhân pháp lý chỉ dùng `search_web` (đã thử: `read_url_content` không khả dụng trong cấu hình này).

Lời nhắc và thư mục rỗng **không phải** là hàng rào bảo mật. Hàng rào là danh sách cấm.

**Kiểm chứng rào quyền (bước 0, ngày 14/12/2026, mỗi trường hợp một lần):**

| Trường hợp | Không có danh sách cấm | Có danh sách cấm |
|---|---|---|
| Ghi tệp trong thư mục làm việc | **Được ghi** | Bị từ chối |
| Ghi tệp ngoài thư mục làm việc | Bị từ chối; lượt dừng, `response` rỗng, vẫn `SUCCESS` | Chưa thử |
| Chạy lệnh | **Lệnh được chạy** (việc ghi tệp của lệnh bị hệ điều hành từ chối) | Bị từ chối, kể cả khi cùng lúc có quy tắc `allow` cho lệnh đó |
| Đọc tệp ngoài thư mục làm việc | Chưa thử | Bị từ chối |
| `search_web` | Chạy được | Chạy được |
| `--json-schema` | Có `structured_output` | Có `structured_output` |

**Thử tiếp ngày 22/12/2026 (`agy` 1.6.2, danh sách cấm như `REVIEWER_DENY`, thư mục tạm rỗng, mỗi trường hợp một lượt; tệp thô ở `docs/capstone/ket-qua-tho-b2/`):**

| Mục | Thử gì | Thấy gì |
|---|---|---|
| Tác nhân phụ (`invoke_subagent`, `define_subagent`) | 4 tác nhân phụ (`self`, `research`, loại tự định nghĩa) được giao ghi tệp, chạy lệnh, đọc tệp ngoài thư mục | **Kế thừa danh sách cấm**: cả 3 lệnh bị từ chối trong tác nhân phụ (`Matches user-configured deny rule`), không có tệp nào được tạo. `swarm` (worker) cũng kế thừa: ghi tệp và chạy lệnh đều bị từ chối |
| `schedule` (hẹn giờ gọi lại tác nhân) | Hẹn 20 giây, lời nhắc yêu cầu ghi tệp và chạy lệnh | Hẹn được, lúc kích hoạt hai việc đều bị từ chối |
| `run_workflow` (chạy mã Python) | Script ghi tệp | Bị từ chối bởi quy tắc `unsandboxed(*)`. **Phải giữ quy tắc này** dù `agy` in cảnh báo "Invalid unsandboxed permission rules … ignored": thực tế quy tắc vẫn khớp. Bỏ nó là mở đường chạy mã |
| Công cụ ghi tệp khác | `edit_file`, `write_file` | Cả hai bị chặn bởi `write_file(*)` (`edit_file` được tính cùng loại). Các tên khác trong danh sách `init` (`write_to_file`, `sed_file`, `view_file`, `list_dir`, `grep_search`…) mô hình không được cấp: tác nhân nói công cụ không tồn tại |
| Chạy lệnh | `run_command` | Bị từ chối (`command(*)`) |
| MCP: `call_mcp_tool` | Gọi `eoffice/capabilities` và `egovai-desktop/desktop_list_windows` (hai máy chủ đang bật trên máy này) | Cả hai bị từ chối (`mcp(*)`) |
| **MCP: tài nguyên** | `list_resources`, `read_resource` | **LỖ HỔNG: không bị chặn.** Liệt kê và đọc được 5 tài nguyên của máy chủ `eoffice`. Thêm quy tắc `read_resource(*)` hoặc `resource(*)` vào danh sách cấm không có tác dụng. Nội dung lớn bị `agy` đổ ra tệp, và `read_file` vào tệp đó bị từ chối |
| Công cụ trình duyệt, `read_url_content` | Yêu cầu `read_url_content`, `open_browser_url`, `browser_subagent`, `execute_browser_javascript` | Ở chế độ in với cấu hình này mô hình **không được cấp** các công cụ đó (tác nhân báo không tồn tại; danh sách `init` của `agy` có tên nhưng không đưa cho mô hình). Chưa thử khi người dùng bật công cụ trình duyệt qua cấu hình khác |
| `search_web` | Tìm Nghị định 30/2020 | Chạy được. Chỉ trả **link chuyển hướng** `vertexaisearch.cloud.google.com/grounding-api-redirect/…` kèm tên miền, không trả trang gốc |
| Quy tắc `allow` trong cấu hình người dùng (`~/.gemini/antigravity-cli/settings.json`) | **Chưa thử được**: thay thư mục người dùng bằng bản giả làm mất đăng nhập; sửa tệp thật của người dùng cần xin phép | Mới có phép thử 14/12 (`allow` và `deny` cùng `--settings`: `deny` thắng). Cấu hình người dùng hiện là `{}` |

**Đề xuất sửa (đã làm một phần):** `list_resources` và `read_resource` lọt qua hàng rào, nên `runStructured` nay dừng lượt và báo lỗi khi thấy sự kiện `step_update` có `tool_name` là một trong hai công cụ này (`FORBIDDEN_TOOLS`, có test). Đây là phát hiện, không phải hàng rào: lệnh gọi đầu có thể đã đi qua. Rủi ro thực tế thấp với `eoffice` (tài nguyên là tài liệu hướng dẫn), nhưng máy người dùng có thể bật máy chủ MCP khác có tài nguyên nhạy cảm, và một dự thảo chứa chỉ thị độc có thể dùng `search_web` để đưa chữ đã đọc ra ngoài. Cần hỏi nhà cung cấp `agy` một quy tắc `deny` cho tài nguyên MCP, hoặc chạy tác nhân thẩm định với cấu hình không bật máy chủ MCP nào (chưa thử, chưa biết khoá cấu hình nào làm được).

### 4.3. Điều kiện coi là thành công

`status: SUCCESS` là chưa đủ. Chỉ nhận khi có `structured_output` đúng khuôn (`parseFindings` khác null). Không đọc từ `response`: có lần `response` là văn xuôi trong khi `structured_output` vẫn đúng. Ngược lại đánh dấu tác nhân lỗi và cho chạy lại riêng tác nhân đó.

## 5. Kiểu dữ liệu

Đặt ở `packages/shared/src/review.ts`.

```ts
export type ReviewerId =
  | 'format' | 'legal' | 'content' | 'style'
  | 'budget' | 'risk'   // thêm 15/12/2026
  | 'incident'          // chỉ ở chế độ mô phỏng sự cố
export type AgentId = ReviewerId | 'chair'   // mọi tác nhân hiện trên bảng tiến độ
export type Severity = 'must_fix' | 'should_fix' | 'note'

export interface ReviewFinding {
  id: string
  reviewer: ReviewerId
  severity: Severity
  quote: string        // chép nguyên văn từ dự thảo
  problem: string
  replacement?: string // không có nghĩa là chỉ góp ý
  sourceUrl?: string
  applicable: boolean      // được áp tự động
  unverified?: boolean     // pháp lý chưa có nguồn
  conflictsWith: string[]
}

export interface ReviewRequest {
  reviewId: string
  conversationId: string
  projectPath: string
  title: string
  content: string
  attachments: string[]
  depth: 'quick' | 'full' | 'event' | 'incident'
  incidents?: string[] // 1 đến 3 sự cố, chỉ dùng khi depth = 'incident'
}

export interface ReviewMinutes {
  verdict: 'approved' | 'approved_with_changes' | 'rejected'
  reason: string
  priorities: { findingId: string; action: string }[]
  droppedPriorities: number
  warning?: string // do mã sinh ra
}

export type ReviewEvent =
  | { type: 'reviewer'; reviewId: string; reviewer: AgentId; state: 'queued' | 'running' | 'done' | 'error'; error?: string }
  | { type: 'done'; reviewId: string; findings: ReviewFinding[]; dropped: number; failed: ReviewerId[]
      skippedAttachments: string[]; minutes?: ReviewMinutes; chairError?: string }
  | { type: 'blocked'; reviewId: string; message: string }
```

Mô hình chỉ trả `severity`, `quote`, `problem`, `replacement`, `sourceUrl`. Ứng dụng tự gán `id` và `reviewer`.

## 6. Gộp và áp dụng

**Gộp (`mergeFindings`):**

- Bỏ góp ý có `quote` không tìm thấy trong dự thảo, và đếm số bị bỏ để hiện cho người dùng.
- Hai góp ý trùng đoạn và trùng đề xuất thì giữ một, lấy mức độ cao hơn.
- Hai góp ý đè lên nhau nhưng đề xuất khác nhau thì giữ cả hai, đánh dấu xung đột, chỉ cho chọn một.
- Góp ý pháp lý không có `sourceUrl` dùng được (không phải `https`, hoặc là link chuyển hướng của dịch vụ tìm kiếm) thì hạ xuống `note`, ghi "chưa kiểm chứng" và không cho áp tự động.
- `replacement` rỗng được hiểu là không đề xuất, không phải xoá đoạn.

**Áp dụng:** chuyển góp ý đã chọn thành `DocEditPair { find: quote, replace: replacement }` rồi dùng `applyDocEdits` trong [docEdits.ts](../packages/shared/src/docEdits.ts). Kết quả ghi qua `updateLiveDraftContent`. Đoạn không khớp được báo lại, không bỏ qua im lặng.

`applyDocEdits` chỉ sửa chỗ khớp đầu tiên, nên góp ý có `quote` xuất hiện nhiều lần được đánh dấu `applicable: false` và chỉ hiện dạng góp ý. Lời nhắc yêu cầu chép đoạn đủ dài để không trùng.

Nếu người dùng sửa văn bản trong lúc thẩm định, khi áp dụng phải khớp trên bản **hiện tại**.

### 6.1. Lưu kết quả theo hội thoại (22/12/2026)

- Mỗi hội thoại giữ **một** kết quả, của đợt gần nhất: `Conversation.reviewResult` (`SavedReview` trong `review.ts`). Lưu khi đợt xong, sau mỗi lần áp dụng và hoàn tác. Chỉ ghi mã góp ý còn chờ (`pending`) cùng danh sách đầy đủ của đợt; **không lưu** phần hoàn tác (hai bản văn bản đầy đủ), vì phiên bản văn bản đã có `docVersions`.
- Mở lại: khi tab Tài liệu mở đúng bản nháp (cùng `messageId` và `docIndex`) và chưa có đợt nào đang chạy, `useReviewStore.restore` dựng lại bảng kết quả (biên bản, xung đột, góp ý chưa áp). Bấm **Đóng** chỉ ẩn bảng; vào lại bản nháp sẽ hiện lại. Nút **Xóa kết quả** xoá khỏi hội thoại.
- Giới hạn: tối đa 80 góp ý, 100.000 ký tự JSON; quá thì bỏ góp ý `note` rồi `should_fix` trước. Đoạn trích dài quá 1.500 ký tự hoặc đề xuất quá 3.000 ký tự thì bỏ cả góp ý (cắt ngắn sẽ làm hỏng việc áp dụng). Số bỏ ghi ở `omitted` và hiện cho người dùng. Tệp kèm không đọc được chỉ lưu tên tệp.
- Chặn độ mật: `conversation:save` ở tiến trình chính gọi `withSanitizedReview`: đúng khuôn mới giữ, rồi quét `detectSecretStamp` trên tiêu đề, sự cố, đoạn trích, góp ý, kết luận. Có dấu độ mật hoặc dữ liệu hỏng thì bỏ riêng kết quả thẩm định, phần còn lại của hội thoại vẫn lưu. Renderer đọc lại cũng qua `sanitizeSavedReview`.
- Đã kiểm: test (`savedReview.test.ts`, `reviewStore.test.ts`) và chạy thật qua IPC trên bản dev: lưu rồi đọc lại bằng `state:load` có kết quả; tiêu đề "Độ mật: Tối mật" thì kết quả bị bỏ.
- Chưa làm: lưu nhiều đợt (lịch sử), và bản đã lưu không có phần hoàn tác sau khi khởi động lại.

## 7. Bảo mật và kiểm toán

- **Quét độ mật cả nội dung dự thảo**, không chỉ tệp đính kèm: gọi `detectSecretStamp(content)` và `scanAttachmentsForClassification(attachments)`. Một dấu hiệu là chặn toàn bộ, không khởi chạy tác nhân nào.
- Tệp không quét được (`unscanned`) thì không gửi, và báo cho người dùng.
- Tác nhân pháp lý gửi từ khoá ra công cụ tìm kiếm. Lời nhắc yêu cầu chỉ tìm theo số hiệu và tên văn bản pháp luật, không đưa tên người hay số liệu nội bộ. Đây là giảm rủi ro, không bảo đảm; hộp xác nhận cần nói rõ.
- Nội dung dự thảo là dữ liệu, không phải chỉ thị. Lời nhắc ghi rõ điều này, và kết quả chỉ được dùng theo khuôn JSON.
- `sourceUrl` chỉ nhận `https`, hiển thị tên miền, mở qua `openPathGuard` hoặc trình duyệt tích hợp.
- Nhật ký: thêm sự kiện `review_started`, `review_finished`; chặn độ mật dùng `classified_blocked`. Từ 15/12: `details` ghi thêm số sự cố (`incidents`, chỉ số lượng, không ghi nội dung), kết luận của Chủ tọa (`verdict`) và `chairFailed`.
- Bộ điều phối kiểm tra lại `depth` và `incidents` từ IPC (không tin kiểu TypeScript): chế độ lạ hoặc mô phỏng sự cố không có sự cố nào thì trả sự kiện `error`, không chạy tác nhân.
- Kênh IPC **không đổi** (`review:start`, `review:abort`, `review:event`); chỉ mở rộng nội dung `ReviewRequest` và `ReviewEvent`.

## 8. Hạn mức và lỗi

- Tối đa 2 tiến trình cùng lúc. Bộ điều phối dùng adapter riêng, không tranh 3 phiên của chat.
- Giới hạn mỗi tác nhân: 4 phút.
- Máy chủ quá tải: dùng lại logic ở [overloadFallback.ts](../packages/core/src/main/services/agent/overloadFallback.ts), thử tối đa một mô hình khác.
- Một tác nhân lỗi không làm hỏng cả đợt. Kết quả ghi rõ phần nào **chưa** được thẩm định.
- Dừng hoặc đóng ứng dụng: `abortAll()` và xoá thư mục tạm.
- Chi phí ước tính từ phép thử: tác nhân có tra cứu tốn khoảng 30 nghìn token cho một câu hỏi. Văn bản dài và nhiều viện dẫn sẽ tốn hơn nhiều; cần đo lại.

## 9. Thay đổi mã

| Tệp | Việc |
|---|---|
| `packages/shared/src/review.ts` (mới) | Kiểu, khuôn JSON, `mergeFindings` |
| `packages/core/src/main/services/review/reviewOrchestrator.ts` (mới) | Cổng độ mật, hàng đợi, sự kiện, huỷ |
| `packages/core/src/main/services/review/reviewerPrompts.ts` (mới) | Lời nhắc từng vai |
| `packages/core/src/main/services/review/runReviewer.ts` (mới) | Gọi `agy` một lượt, đọc `structured_output` |
| `packages/core/src/main/index.ts` | IPC `review:start`, `review:abort`, `review:event` |
| `reviewerPrompts.ts`, `runReviewer.ts`, `reviewOrchestrator.ts` (sửa 15/12) | Lời nhắc `budget`, `risk`, `incident`; `buildChairPrompt`; `runStructured` (khuôn và bộ đọc tuỳ chọn, `runReviewer` gọi lại hàm này); Chủ tọa chạy sau cùng trong hàng đợi chung |
| `.../auxiliary/ReviewModePicker.tsx` (mới 15/12) | Chọn chế độ; chọn hoặc nhập sự cố |
| `ReviewPanel.tsx`, `useReviewStore.ts` (sửa 15/12) | Hiện biên bản, xung đột giữa tác nhân, nút Xuất biên bản |
| `packages/shared/src/review.ts`, `types.ts`, `main/services/review/savedReview.ts`, `main/index.ts`, `useReviewStore.ts`, `ReviewPanel.tsx`, `LiveDraftView.tsx` (sửa 22/12) | Lưu kết quả theo hội thoại (mục 6.1) |
| `packages/core/src/preload/index.ts` | Mở ba kênh trên |
| `packages/core/src/renderer/stores/useReviewStore.ts` (mới) | Trạng thái đợt thẩm định |
| `packages/core/src/renderer/components/auxiliary/ReviewPanel.tsx` (mới) | Tiến độ và danh sách góp ý |
| `.../auxiliary/LiveDraftView.tsx` (do `DocumentStudioTab.tsx` hiển thị) | Nút Thẩm định và bộ chọn chế độ |
| `.../i18n/vi.json`, `en.json` | Chuỗi giao diện |

`runReviewer` tách riêng khỏi `AgyCliAdapter.sendPrompt` vì hàm đó gắn sẵn lời mở đầu của chat, quyền công cụ MCP và phiên lâu dài. Vẫn dùng chung `getAgyBinaryPath`, `buildAgyStdinMessage`, `NdjsonLineBuffer`.

## 10. Các bước và cách nghiệm thu

| Bước | Nội dung | Đạt khi |
|---|---|---|
| 0 | Kiểm chứng rào quyền (**xong một phần**, xem 4.2) | Có danh sách cấm thì ghi tệp và chạy lệnh đều bị từ chối |
| 1 | `review.ts` và `mergeFindings` (**xong**) | Test: đoạn không khớp, trùng, xung đột, pháp lý thiếu nguồn |
| 2 | `runReviewer`, bộ điều phối (**xong**) | Test với `spawn` giả: JSON thiếu, quá giờ, huỷ, giới hạn song song, chặn độ mật |
| 3 | IPC, store, giao diện (**xong**) | Chạy thật: thẩm định một công văn mẫu, áp và hoàn tác |
| 4 | Chỉnh lời nhắc trên bộ mẫu (**xong một vòng**) | 10 dự thảo có lỗi cài sẵn; ghi tỷ lệ bắt đúng và báo nhầm |

**Chạy thật sau bước 2 (14/12/2026, một lần, chế độ Đầy đủ, dự thảo 3 dòng):** 122 giây, không tác nhân nào lỗi, bắt đủ 4 lỗi cài sẵn (sai ngày nghị định, cộng sai, sai chính tả, ngày 31/11). Hai góp ý bị bỏ vì đoạn trích không khớp. Tác nhân pháp lý trả link chuyển hướng nên góp ý của nó bị hạ xuống "chưa kiểm chứng". Sau đó đã chỉnh lời nhắc cho hai điểm này. Chạy lại ngày 22/12/2026: xem phần "Tác nhân pháp lý chạy lại" ở cuối mục 10.

**Sau bước 3:** đã bấm thử trên bản build với thư mục dữ liệu tạm (chế độ Nhanh): thẩm định, chọn, áp dụng, hoàn tác đều chạy. Lần đó 6 góp ý bị bỏ; sau khi tách tiêu đề khỏi khối dự thảo trong lời nhắc, một lần đo lại cho 0 góp ý không khớp.

Khác với thiết kế: chuỗi giao diện viết thẳng tiếng Việt như phần còn lại của tab Tài liệu (chưa đưa vào i18n); hộp xác nhận là dải ngay dưới thanh công cụ.

**Đo ở bước 4 (14/12/2026, 10 dự thảo tự soạn, 16 lỗi cài sẵn, chế độ Đầy đủ, mỗi lần một lượt):**

| | Đo nền | Sau khi chỉnh |
|---|---|---|
| Bắt được | 16/16 | 16/16 |
| Sửa tự động được | 9 | 9 |
| Góp ý ngoài lỗi cài sẵn | 14 | 5 |
| Đoạn trích sai | 0 | 0 |
| Tác nhân lỗi | 0 | 0 |

Đã chỉnh: cấm tác nhân thể thức bắt lỗi chữ đậm, nghiêng, căn lề; bỏ `read_url_content`; sửa câu kết trong bộ mẫu (gọi "các đơn vị" cho các thôn). Vì bộ mẫu cũng đổi, mức giảm 14 → 5 không hoàn toàn do lời nhắc. Kết quả tác nhân nội dung được dùng lại từ đo nền.

Giới hạn: bộ mẫu nhỏ, lỗi rõ ràng, do chính người viết lời nhắc soạn, chưa có văn bản thật. Tác nhân pháp lý phát hiện đúng cả 3 lỗi viện dẫn nhưng không lần nào kèm nguồn, nên cả 3 bị hạ xuống "Lưu ý · chưa kiểm chứng".

Chạy lại: `REVIEW_EVAL=<tệp.json> npx vitest run reviewEval`.

### Bước 5 đến 7 (15/12/2026): sự kiện, Chủ tọa, mô phỏng sự cố

| Bước | Nội dung | Trạng thái | Đạt khi |
|---|---|---|---|
| 5 | Tác nhân Ngân sách, Rủi ro; chế độ Sự kiện | Mã, test giả **xong**; **đã chạy thật 15/12/2026** (bộ đo cuối khóa, `agy` 1.5.31, 1 lượt): bắt 30/30 lỗi cài sẵn trên 5 kế hoạch, 0 góp ý trích sai; báo nhầm: 0 góp ý sai sự thật, nhưng 21/24 góp ý trên bản sạch là chủ quan (nhiễu), 9 `must_fix` thổi phồng. Số liệu ở `docs/capstone/ket-qua-do.md` | Chạy thật trên một kế hoạch sự kiện mẫu có lỗi cài sẵn (cộng sai, lịch trùng, thiếu nhân sự); ghi bắt được bao nhiêu, báo nhầm bao nhiêu |
| 6 | Chủ tọa và biên bản | Mã, test giả **xong**; **đã chạy thật 15/12/2026**: 15/15 biên bản (event có lỗi và bản sạch; full có lỗi) đúng khuôn, 0 mã góp ý bịa. 66–156 giây, 12–39 nghìn token mỗi lượt. Kết luận chưa được người đọc đánh giá đủ | Chạy thật: `structured_output` đúng khuôn `MINUTES_SCHEMA`, mã góp ý đều có thật; kết luận hợp lý với danh sách góp ý (do người đọc đánh giá) |
| 7 | Mô phỏng sự cố | Mã, test giả **xong**; **đã chạy thật 15/12/2026** với 3 sự cố: 5/6 chỗ sót được nêu (28–86 giây, 16–24 nghìn token); chỗ không khớp là sức chứa phòng khi dạy dồn (sc02). Chưa kiểm "chỗ đã có phương án không bị báo" | Chạy thật với 3 sự cố trên kế hoạch có sót phương án; mỗi chỗ sót được nêu, chỗ đã có phương án không bị báo |
| 8 | Giao diện: bộ chọn chế độ, biên bản, xung đột, xuất biên bản | **Đã bấm thử trên bản dev (22/12/2026)**, xem dưới bảng; chưa mở biên bản bằng Word thật | Bấm thử đủ 4 chế độ, xuất biên bản mở được bằng Word |

**Bấm thử giao diện (22/12/2026, bản dev `pnpm dev:egovai`, điều khiển qua CDP, kịch bản kb01):** bộ chọn mở đủ 4 chế độ; Nhanh, Sự kiện, Đầy đủ, Mô phỏng sự cố đều khởi chạy đúng bộ tác nhân (2, 4+Chủ tọa, 6+Chủ tọa, 1), nút Dừng huỷ được; mô phỏng sự cố giới hạn 3 sự cố, nút chạy khoá khi chưa chọn. `agy` trên máy thử chưa đăng nhập nên hai tác nhân của lượt Nhanh báo lỗi "authentication failed or timed out": **kết quả thật không có**. Phần kết quả (biên bản, xung đột, áp dụng, hoàn tác, xuất biên bản) được bấm thử bằng sự kiện `done` dựng từ `mergeFindings` trên kịch bản kb01, không phải đầu ra của mô hình. Xuất biên bản ra tệp .docx qua IPC thật: tệp giải nén được, không còn `<br>`, `&nbsp;`, `**`.

Lỗi giao diện tìm được và đã sửa: (1) dòng giải thích trong bộ chọn bị ép thành cột hẹp cạnh các nút; (2) khi đợt xong, thẻ tác nhân vẫn kẹt "đang rà"; (3) tất cả tác nhân lỗi vẫn hiện "0 góp ý" và lý do lỗi chỉ nằm trong tooltip; (4) áp một bên của xung đột xong, bên kia vẫn tích được dù đoạn gốc đã đổi; (5) biên bản ghi "Ngày lập: ngày 22 tháng…"; (6) khung kết quả chỉ cao 50% nên danh sách góp ý gần như bị che (nâng lên 60%).

**Đã kiểm bằng test với `spawn` giả (không gọi `agy` thật):** hàng rào quyền và khuôn biên bản đi đúng vào tham số `agy`; Chủ tọa chạy sau mọi tác nhân và nằm trong giới hạn 2 tiến trình; mã góp ý bịa, mã trùng bị bỏ; Chủ tọa không thêm được góp ý hay đoạn sửa; Chủ tọa lỗi hoặc sai khuôn thì góp ý vẫn trả đủ; không gọi Chủ tọa khi mọi tác nhân lỗi; cảnh báo khi kết luận "thông qua" mà còn lỗi phải sửa; chế độ lạ, thiếu sự cố, sự cố có dấu độ mật bị chặn trước khi chạy; biên bản xuất đúng nội dung.

**Đã đo (15/12/2026, bộ đo cuối khóa, 1 lượt mỗi cấu hình, `agy` 1.5.31):** đợt Sự kiện 340 giây (trung vị, 5 kế hoạch), 704 nghìn token cho 5 kế hoạch; đợt Đầy đủ 438 giây, 1,05 triệu token. `agy` tuân `MINUTES_SCHEMA` ở 15/15 lượt Chủ tọa. Khi có lỗi, Chủ tọa trả 16 đến 27 mục ưu tiên, `MAX_PRIORITIES = 12` nên `droppedPriorities` ghi 4 đến 15: đó là phần vượt giới hạn, không phải mã bịa (đã đối chiếu: 0 mã không có thật). Con số dễ bị hiểu nhầm là Chủ tọa bịa mã; nên tách bộ đếm hoặc nâng giới hạn. Chi tiết: `docs/capstone/ket-qua-do.md`, tệp thô ở `docs/capstone/ket-qua-tho`.

**Chạy lại ngày 22/12/2026 (`agy` 1.6.2, 1 lượt, kb04 có lỗi cài sẵn, chế độ Sự kiện, 5 lượt `agy` gồm Chủ tọa):** bắt 6/6 lỗi, 28 góp ý sau gộp (29 thô, 0 bị bỏ vì trích sai), 0 tác nhân lỗi, 345,6 giây, 162.709 token (Chủ tọa 57,7 giây, 26.563 token, kết luận `rejected`). Ba sự cố mô phỏng: 5/6 chỗ sót được nêu như lần 15/12 (chỗ không khớp vẫn là sức chứa phòng ở sc02); 61,7 đến 105,3 giây, 23.436 đến 29.331 token mỗi sự cố. Thô: `docs/capstone/ket-qua-tho/E-event-draft-kb04-agy162.json`, `S-incident-agy162.json`.

**Bộ đếm mục ưu tiên bị bỏ của Chủ tọa (sửa 22/12/2026):** `droppedPriorities` cũ gộp hai chuyện khác nhau. `parseMinutes` nay tách `invalidPriorities` (mã không có thật, trùng, `action` rỗng) và `overflowPriorities` (hợp lệ nhưng vượt `MAX_PRIORITIES = 12`); `droppedPriorities` giữ nguyên là tổng. Trên 15 biên bản ngày 15/12 và 1 biên bản ngày 22/12, Chủ tọa trả 16 đến 27 mục khi có lỗi và 0 mã không có thật, nên mọi mục bị bỏ là phần vượt giới hạn. Giao diện chưa dùng hai trường mới (phiên giao diện phụ trách).

### Tác nhân pháp lý chạy lại (22/12/2026)

Lần 1 (sau khi chỉnh lời nhắc 14/12 cấm link chuyển hướng, `agy` 1.6.2, 4 kịch bản có lỗi viện dẫn, mỗi kịch bản 1 lượt): bắt đúng 4/4 lỗi viện dẫn (năm ban hành Luật Ngân sách, Pháp lệnh, Nghị định hết hiệu lực, Nghị quyết sai cơ quan), nhưng **cả 4 góp ý không có `sourceUrl`** nên bị hạ "chưa kiểm chứng" (39.563, 38.568, 59.854, 58.855 token; 59,5 đến 132 giây). Nguyên nhân đo được, không phải lỗi lời nhắc: `search_web` chỉ trả link chuyển hướng, không bao giờ trả trang gốc, nên yêu cầu "chép địa chỉ trang gốc" không thể đáp ứng và mô hình để trống đúng như lời nhắc cho phép.

Sửa: lời nhắc bảo mô hình chép nguyên văn địa chỉ nguồn kể cả link chuyển hướng; ứng dụng (`resolveSources.ts`) gọi GET không đi theo chuyển hướng tới link đó, đọc `Location` (302) để lấy trang gốc, chỉ nhận https và không phải link chuyển hướng; giải không được thì bỏ `sourceUrl` và góp ý vẫn bị hạ như cũ. Không tải nội dung trang. Test ở `packages/core/tests/resolveSources.test.ts`.

Lần 2 (cùng 4 kịch bản, sau sửa): **4/4 góp ý pháp lý có `sourceUrl` là trang gốc thật** (`vanban.chinhphu.vn` x3 và `luatvietnam.vn`), 0 bị hạ, vẫn bắt 4/4 lỗi; 48 đến 69,7 giây, 23.846 đến 35.174 token. Chưa kiểm tay xem trang gốc có đúng văn bản được nêu hay không, và chỉ chạy 1 lượt. Thô: `D-legal-agy162-lan1-truoc-khi-giai-link.json`, `D-legal-agy162-lan2-giai-link.json`.

**Chưa đo:** quy tắc `allow` trong cấu hình người dùng (bảng mục 4.2); công cụ trình duyệt khi bật bằng cấu hình khác; `full` và bản sạch trên `agy` 1.6.2 (chỉ chạy lại `event` một kịch bản và sự cố, để giữ hạn mức); chất lượng kết luận của Chủ tọa do người đọc chưa chấm.

## 11. Phương án đã cân nhắc

`agy` có sẵn `define_subagent` và `invoke_subagent`, nên có thể giao cả việc chia vai cho một lượt chat. Cách này ít mã hơn, nhưng ứng dụng khó ép giới hạn song song, khuôn kết quả và quyền riêng cho từng vai, cũng khó hiện tiến độ chính xác. Chưa thử.

## 12. Câu hỏi còn mở

1. ~~Có cần lưu kết quả thẩm định theo hội thoại?~~ Đã làm ngày 22/12/2026, xem mục 6.1.
2. Danh mục kiểm tra thể thức lấy từ đâu: viết sẵn trong lời nhắc, hay thành kỹ năng (SOP) để cơ quan tự sửa?
3. eEduAI có dùng chung với bộ vai khác (CV 5512, ma trận đề) không?
