# Thiết kế: Tổ thẩm định văn bản (multi-agent)

Ngày: 14/12/2026 · Trạng thái: đang triển khai (xong bước 1 đến 4) · Áp dụng: lõi chung, bật cho eGovAI trước

## 1. Mục tiêu

Cán bộ bấm **Thẩm định** trên một dự thảo ở tab Tài liệu. Nhiều tác nhân rà song song, ứng dụng trả về một danh sách góp ý; cán bộ chọn chỗ nào thì sửa chỗ đó.

Ngoài phạm vi bản đầu: tệp `.xlsx`, thẩm định hàng loạt, vai trò do người dùng tự định nghĩa, chạy tự động theo lịch.

## 2. Luồng sử dụng

1. Bấm **Thẩm định**, chọn **Nhanh** hoặc **Đầy đủ**.
2. Hộp xác nhận nêu số tác nhân và việc nội dung sẽ được gửi lên dịch vụ AI.
3. Bảng tiến độ hiện từng tác nhân: chờ, đang chạy, xong, lỗi. Có nút **Dừng**.
4. Danh sách góp ý nhóm theo mức độ. Mỗi góp ý gồm đoạn gốc, vấn đề, đề xuất, nguồn (nếu có).
5. Cán bộ tích chọn rồi bấm **Áp dụng**. Có thể hoàn tác về bản trước khi áp.

| Chế độ | Tác nhân |
|---|---|
| Nhanh | Thể thức, Văn phong |
| Đầy đủ | Thể thức, Căn cứ pháp lý, Nội dung và số liệu, Văn phong |

## 3. Kiến trúc

```text
Tab Tài liệu ── review:start ──> ReviewOrchestrator (main)
                                   1. quét độ mật (văn bản + tệp kèm)
                                   2. ghi nhật ký kiểm toán
                                   3. hàng đợi, tối đa 2 tiến trình agy
                                        ├─ Thể thức
                                        ├─ Căn cứ pháp lý (search_web)
                                        ├─ Nội dung, số liệu
                                        └─ Văn phong
                                   4. kiểm tra và gộp góp ý (mã thường)
Tab Tài liệu <── review:event ──   5. tiến độ, kết quả
```

**Không có tác nhân tổng hợp.** Gộp trùng và xếp mức độ làm bằng mã: rẻ hơn một lượt gọi, kết quả ổn định và kiểm thử được. Chỉ thêm tác nhân tổng hợp nếu thực tế có nhiều góp ý trùng ý nhưng khác đoạn.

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

Chưa thử: công cụ MCP, công cụ trình duyệt, `read_url_content`, tác nhân phụ (`invoke_subagent`) có kế thừa danh sách cấm hay không, và quy tắc `allow` đặt trong tệp cấu hình của người dùng (mới thử `allow` trong cùng `--settings`). Phải thử các mục này trước khi phát hành.

### 4.3. Điều kiện coi là thành công

`status: SUCCESS` là chưa đủ. Chỉ nhận khi có `structured_output` đúng khuôn (`parseFindings` khác null). Không đọc từ `response`: có lần `response` là văn xuôi trong khi `structured_output` vẫn đúng. Ngược lại đánh dấu tác nhân lỗi và cho chạy lại riêng tác nhân đó.

## 5. Kiểu dữ liệu

Đặt ở `packages/shared/src/review.ts`.

```ts
export type ReviewerId = 'format' | 'legal' | 'content' | 'style'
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
  depth: 'quick' | 'full'
}

export type ReviewEvent =
  | { type: 'reviewer'; reviewId: string; reviewer: ReviewerId; state: 'queued' | 'running' | 'done' | 'error'; error?: string }
  | { type: 'done'; reviewId: string; findings: ReviewFinding[]; failed: ReviewerId[] }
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

## 7. Bảo mật và kiểm toán

- **Quét độ mật cả nội dung dự thảo**, không chỉ tệp đính kèm: gọi `detectSecretStamp(content)` và `scanAttachmentsForClassification(attachments)`. Một dấu hiệu là chặn toàn bộ, không khởi chạy tác nhân nào.
- Tệp không quét được (`unscanned`) thì không gửi, và báo cho người dùng.
- Tác nhân pháp lý gửi từ khoá ra công cụ tìm kiếm. Lời nhắc yêu cầu chỉ tìm theo số hiệu và tên văn bản pháp luật, không đưa tên người hay số liệu nội bộ. Đây là giảm rủi ro, không bảo đảm; hộp xác nhận cần nói rõ.
- Nội dung dự thảo là dữ liệu, không phải chỉ thị. Lời nhắc ghi rõ điều này, và kết quả chỉ được dùng theo khuôn JSON.
- `sourceUrl` chỉ nhận `https`, hiển thị tên miền, mở qua `openPathGuard` hoặc trình duyệt tích hợp.
- Nhật ký: thêm sự kiện `review_started`, `review_finished`; chặn độ mật dùng `classified_blocked`.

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
| `packages/core/src/preload/index.ts` | Mở ba kênh trên |
| `packages/core/src/renderer/stores/useReviewStore.ts` (mới) | Trạng thái đợt thẩm định |
| `packages/core/src/renderer/components/auxiliary/ReviewPanel.tsx` (mới) | Tiến độ và danh sách góp ý |
| `.../auxiliary/DocumentStudioTab.tsx` | Nút Thẩm định |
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

**Chạy thật sau bước 2 (14/12/2026, một lần, chế độ Đầy đủ, dự thảo 3 dòng):** 122 giây, không tác nhân nào lỗi, bắt đủ 4 lỗi cài sẵn (sai ngày nghị định, cộng sai, sai chính tả, ngày 31/11). Hai góp ý bị bỏ vì đoạn trích không khớp. Tác nhân pháp lý trả link chuyển hướng nên góp ý của nó bị hạ xuống "chưa kiểm chứng". Sau đó đã chỉnh lời nhắc cho hai điểm này, **chưa chạy lại**.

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

## 11. Phương án đã cân nhắc

`agy` có sẵn `define_subagent` và `invoke_subagent`, nên có thể giao cả việc chia vai cho một lượt chat. Cách này ít mã hơn, nhưng ứng dụng khó ép giới hạn song song, khuôn kết quả và quyền riêng cho từng vai, cũng khó hiện tiến độ chính xác. Chưa thử.

## 12. Câu hỏi còn mở

1. Có cần lưu kết quả thẩm định theo hội thoại để mở lại sau không? Bản thiết kế này chưa lưu.
2. Danh mục kiểm tra thể thức lấy từ đâu: viết sẵn trong lời nhắc, hay thành kỹ năng (SOP) để cơ quan tự sửa?
3. eEduAI có dùng chung với bộ vai khác (CV 5512, ma trận đề) không?
