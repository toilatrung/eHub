# Thiết kế hệ thống: eGovAI và Tổ thẩm định đa tác nhân

Dự án cuối khóa · Đề tài: Multi-Agent Event Planning & Operations Simulation · Soạn ngày 15/12/2026

Tài liệu đi kèm: [Đánh giá thiết kế](danh-gia-thiet-ke.md) · [Rủi ro và đạo đức AI](rui-ro-dao-duc-ai.md) · [Báo cáo dự án](bao-cao-du-an.md). Thiết kế gốc của Tổ thẩm định: [../thiet-ke-to-tham-dinh.md](../thiet-ke-to-tham-dinh.md).

## Quy ước đánh dấu

| Nhãn | Nghĩa |
|---|---|
| **[Đã có]** | Có trong mã, đã đối chiếu từng tệp; kèm đường dẫn để kiểm tra |
| **[Chưa chạy thật]** | Có trong mã và có test, nhưng test dùng `spawn` giả hoặc hàm chạy giả; **chưa** chạy `agy` thật qua bộ điều phối. Số đo thật chờ phiên chạy đo (xem [`ket-qua-do.md`](ket-qua-do.md)) |
| **[Chưa làm]** | Không có trong mã |
| **[Cần xác nhận]** | Chỗ chỉ nhóm biết hoặc phải kiểm tra lại |

**Phạm vi mã đã đối chiếu (15/12/2026).** Phần ngân sách, rủi ro, Chủ tọa, chế độ Sự kiện và mô phỏng sự cố nằm ở commit `c9a43e5`, **nay đã gộp vào `main`**; đường dẫn tệp dưới đây mở được trực tiếp trong `main`. Chạy `pnpm test` ở commit đó: 333 test đạt, 1 bỏ qua. Số đo thật bằng `agy` (15–16/12/2026, một lượt mỗi cấu hình): [ket-qua-do.md](ket-qua-do.md).

Mọi đường dẫn tính từ gốc kho mã `eGovAI/`.

## 1. Bối cảnh và mục tiêu

eGovAI là phần mềm máy tính (Windows 10/11, Electron) giúp cán bộ, công chức soạn và xử lý văn bản hành chính theo Nghị định 30/2020/NĐ-CP; chạy trên lõi AI `agy` (Google Antigravity CLI). Mã nằm trong monorepo pnpm cùng eEduAI và eOffice: lõi chung ở `packages/core`, kiểu dùng chung ở `packages/shared`, ứng dụng ở `apps/egovai` ([README.md](../../README.md)).

**Bài toán của đề tài.** Việc lập kế hoạch và vận hành một sự kiện (hội nghị, lễ kỷ niệm, tập huấn) của cơ quan cần nhiều góc nhìn cùng lúc: thể thức, căn cứ pháp lý, số liệu và ngân sách, rủi ro vận hành. Người soạn thường bỏ sót vì mỗi người chỉ nhìn một góc. Hệ thống đưa các góc nhìn đó thành các **tác nhân chuyên trách chạy song song**, rồi gộp thành một danh sách góp ý để **người duyệt cuối cùng** quyết định.

**Mục tiêu**

1. Cán bộ bấm **Thẩm định** trên một dự thảo; nhận danh sách góp ý có đoạn gốc, vấn đề, đề xuất, nguồn.
2. Kết quả kiểm tra và gộp được bằng mã thường, kiểm thử được, không phụ thuộc việc mô hình "tự giác".
3. Dữ liệu mật không bị gửi lên dịch vụ AI.
4. Người dùng luôn là người quyết định áp dụng; có hoàn tác.
5. [Đã có, chưa chạy thật] Mở rộng sang bài toán sự kiện: tác nhân Ngân sách (`budget`), Rủi ro (`risk`), Chủ tọa (`chair`) ra biên bản, chế độ Sự kiện và chế độ mô phỏng sự cố (`incident`).

**Ngoài phạm vi** (theo [thiết kế gốc, mục 1](../thiet-ke-to-tham-dinh.md)): tệp `.xlsx`, thẩm định hàng loạt, vai trò do người dùng tự định nghĩa, chạy theo lịch.

## 2. Yêu cầu

### 2.1. Chức năng

| Mã | Yêu cầu | Trạng thái |
|---|---|---|
| FR1 | Chọn một trong bốn chế độ: Nhanh (`format`, `style`); Sự kiện (`format`, `budget`, `risk`, `content` + Chủ tọa); Đầy đủ (`format`, `legal`, `content`, `style`, `budget`, `risk` + Chủ tọa); Mô phỏng sự cố (`incident`) | [Đã có] `REVIEWERS_BY_DEPTH`, `CHAIR_DEPTHS` trong [review.ts](../../packages/shared/src/review.ts); chọn ở [ReviewModePicker.tsx](../../packages/core/src/renderer/components/auxiliary/ReviewModePicker.tsx) |
| FR2 | Hiện tiến độ từng tác nhân (chờ, đang chạy, xong, lỗi) và nút Dừng | [Đã có] sự kiện `reviewer`, `aborted`; [ReviewPanel.tsx](../../packages/core/src/renderer/components/auxiliary/ReviewPanel.tsx) |
| FR3 | Gộp góp ý: bỏ đoạn trích bịa, gộp trùng, đánh dấu xung đột, xếp theo mức độ | [Đã có] `mergeFindings` |
| FR4 | Áp dụng góp ý đã chọn và hoàn tác | [Đã có] `toEditPairs`; `undo` trong [useReviewStore.ts](../../packages/core/src/renderer/stores/useReviewStore.ts) |
| FR5 | Chặn tài liệu có dấu độ mật trước khi gửi | [Đã có] `classified_blocked` trong bộ điều phối |
| FR6 | Ghi nhật ký kiểm toán bắt đầu/kết thúc thẩm định | [Đã có] `review_started`, `review_finished` |
| FR7 | Tác nhân Ngân sách `budget` (tính lại phép tính, tổng, tỷ lệ; định mức chỉ khi có trong dự thảo/tệp kèm; khoản chi thiếu căn cứ) | [Đã có, chưa chạy thật] `ROLES.budget` trong `reviewerPrompts.ts`; có test lời nhắc |
| FR8 | Tác nhân Rủi ro `risk` (lịch trùng, thiếu nhân sự, địa điểm, an toàn, phương án dự phòng) | [Đã có, chưa chạy thật] `ROLES.risk` |
| FR9 | Chủ tọa `chair` đọc góp ý đã gộp, ra biên bản `ReviewMinutes` (kết luận, lý do, thứ tự xử lý); xuất ra Word | [Đã có, chưa chạy thật] `parseMinutes`, `MINUTES_SCHEMA`, `minutesToMarkdown`; nút "Xuất biên bản" |
| FR10 | Chế độ mô phỏng sự cố: 1 đến 3 sự cố (5 gợi ý hoặc tự nhập), tác nhân `incident` đối chiếu kế hoạch | [Đã có, chưa chạy thật] `INCIDENT_PRESETS`, `normalizeIncidents`, `ROLES.incident` |
| FR11 | Lưu kết quả thẩm định theo hội thoại để mở lại | [Chưa làm]; là câu hỏi mở số 1 trong thiết kế gốc. Riêng biên bản của Chủ tọa có thể **xuất thủ công** ra tệp Word (xem mục 5) |

### 2.2. Phi chức năng

| Mã | Yêu cầu | Cách đáp ứng / trạng thái |
|---|---|---|
| NFR1 Bảo mật | Tác nhân không được ghi tệp, chạy lệnh, đọc tệp ngoài | Danh sách cấm `REVIEWER_DENY` + thư mục tạm rỗng ([runReviewer.ts](../../packages/core/src/main/services/review/runReviewer.ts)) |
| NFR2 Độ tin cậy | Một tác nhân lỗi không làm hỏng cả đợt; Chủ tọa lỗi không làm mất danh sách góp ý | `Promise.all` với `try/catch` từng tác nhân; `failed` trả về cho giao diện; Chủ tọa lỗi thì `done` vẫn đủ góp ý, thêm `chairError` |
| NFR3 Hạn mức | Tối đa 2 tiến trình `agy` cùng lúc; mỗi tác nhân 4 phút | `maxConcurrent ?? 2`, `timeoutMs ?? 240_000` trong [reviewOrchestrator.ts](../../packages/core/src/main/services/review/reviewOrchestrator.ts) |
| NFR4 Kiểm thử được | Phần gộp, hàng đợi, huỷ kiểm thử không cần gọi AI thật | Test ở `packages/shared/tests/review.test.ts`, `packages/core/tests/review.test.ts`, `reviewStore.test.ts` |
| NFR5 Truy vết | Mọi đợt thẩm định có dấu vết | Nhật ký kiểm toán JSONL, mã hoá bằng `safeStorage` khi có |
| NFR6 Độ trễ | Chấp nhận được cho việc không tương tác thời gian thực | Đo một lần: 122 giây cho chế độ Đầy đủ **bản 4 tác nhân** (trước khi thêm Ngân sách, Rủi ro, Chủ tọa), dự thảo 3 dòng ([thiết kế gốc, mục 10](../thiet-ke-to-tham-dinh.md)). Đo 15–16/12/2026, một lượt mỗi cấu hình ([`ket-qua-do.md`](ket-qua-do.md)): chế độ Sự kiện (4 tác nhân + Chủ tọa) trung vị **340,2 giây** một ca (251,2–396,1); chế độ Đầy đủ (6 tác nhân + Chủ tọa) trung vị **438,2 giây** (353,9–540,2), tức dài hơn nhiều so với bản 4 tác nhân 122 giây trên dự thảo 3 dòng (khác dự thảo nên không so ngang) |
| NFR7 Tiếng Việt | Giao diện và lời nhắc bằng tiếng Việt | Chuỗi giao diện viết thẳng tiếng Việt; chưa đưa vào i18n |

## 3. Kiến trúc tổng thể

### 3.1. Các lớp

[Đã có] Ứng dụng Electron ba lớp:

- **Main** (`packages/core/src/main/`): chạy dịch vụ, gọi `agy`, quét độ mật, ghi nhật ký. Nơi đặt bộ điều phối thẩm định.
- **Preload** (`packages/core/src/preload/index.ts`): chỉ mở ba kênh cho thẩm định là `review:start`, `review:abort`, `review:event`.
- **Renderer** (`packages/core/src/renderer/`): giao diện React; kho trạng thái `useReviewStore`, bảng `ReviewPanel`, nút Thẩm định ở tab Tài liệu. Cửa sổ bật `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, `webSecurity: true` ([main/index.ts](../../packages/core/src/main/index.ts) quanh dòng 134).
- **Lõi AI `agy`**: tệp thực thi do Google cung cấp, chạy như tiến trình con; giao tiếp bằng NDJSON qua stdin/stdout.
- **eHub ID**: dịch vụ định danh riêng (`apps/ehubid`); ứng dụng bắt buộc có tài khoản eHub ID để được cấp phiên cho `agy` ([ehubIdService.ts](../../packages/core/src/main/services/ehubid/ehubIdService.ts): đăng nhập OAuth với `CLIENT_ID = 'ehub-desktop'`, lấy credential qua `/api/v1/agy/credential` rồi ghi vào mục Windows Credential Manager mà `agy` dùng, xem `winCredential.ts`).

```mermaid
flowchart LR
  subgraph R["Renderer (sandbox)"]
    UI["Tab Tài liệu<br/>ReviewPanel"]
    ST["useReviewStore"]
  end
  subgraph P["Preload"]
    BR["review:start / abort / event"]
  end
  subgraph M["Main process"]
    IPC["registerReviewIpc"]
    ORC["ReviewOrchestrator"]
    GATE["Cổng độ mật<br/>classificationGuard"]
    Q["Hàng đợi<br/>tối đa 2 tiến trình"]
    RUN["runReviewer / runStructured"]
    MRG["mergeFindings<br/>(mã thường)"]
    AUD["AuditLogService"]
  end
  subgraph C["Tiến trình con agy (mỗi vai một lượt)"]
    A1["Thể thức"]
    A2["Pháp lý"]
    A3["Nội dung"]
    A4["Văn phong"]
    A5["Ngân sách"]
    A6["Rủi ro"]
    A7["Mô phỏng sự cố"]
    A8["Chủ tọa"]
  end
  ID["eHub ID<br/>(đăng nhập, cấp phiên)"]
  AI["Dịch vụ AI + search_web"]

  UI --> ST --> BR --> IPC --> ORC
  ORC --> GATE
  ORC --> AUD
  ORC --> Q --> RUN
  RUN --> A1 & A2 & A3 & A4 & A5 & A6 & A7
  RUN -- "sau cùng, chỉ nhận danh sách đã gộp" --> A8
  A1 & A2 & A3 & A4 & A5 & A6 & A7 & A8 --> AI
  RUN --> MRG --> ORC
  ORC -. review:event .-> BR -.-> ST -.-> UI
  ID -. credential cho agy .-> C
```

### 3.2. Cách gọi `agy` cho một tác nhân [Đã có]

`buildReviewerArgs(modelId, schema)` trong `runReviewer.ts` dựng các cờ: `--input-format stream-json`, `--output-format stream-json`, `--settings {permissions:{deny:[...]}}`, `--json-schema <khuôn>` (`REVIEW_SCHEMA` cho các vai, `MINUTES_SCHEMA` cho Chủ tọa), và `--model` nếu có. Không dùng `--mode plan`, không dùng `--dangerously-skip-permissions`. Danh sách cấm: `write_file(*)`, `command(*)`, `read_file(*)`, `mcp(*)`, `unsandboxed(*)`, `execute_url(*)`.

Mỗi lượt chạy trong thư mục tạm rỗng `ehub-review-*` (tạo bằng `mkdtempSync`, xoá trong `finally`). Lời nhắc gửi qua stdin. Thành công chỉ khi dòng sự kiện `result` có `status === 'SUCCESS'` **và** bộ đọc (`parseFindings`; với Chủ tọa là `parseMinutes`) khác `null`; không đọc từ `response`. Mọi vai kể cả Chủ tọa đi qua cùng hàm `runStructured`, nên cùng danh sách cấm và thư mục rỗng.

**Lệch với thiết kế gốc (đã đọc mã):** thiết kế gốc nêu cờ `--print-timeout`, nhưng `buildReviewerArgs` **không truyền** cờ này. Mã tự đặt bộ đếm giờ (`setTimeout(..., timeoutMs)`, mặc định `240_000` ms, rồi `child.kill()` và báo "Tác nhân chạy quá thời gian cho phép."). Hệ quả: hạn 4 phút do ứng dụng giữ, không phụ thuộc `agy` có tôn trọng cờ hay không. Lưu ý thêm: `agy 1.5.30` có cờ `--print-timeout` (kiểm bằng `agy --help`), nên việc không truyền là lựa chọn của mã chứ không phải thiếu cờ.

**Cảnh báo khi chạy thật (thử 15/12/2026, `agy 1.5.30`):** mỗi lần chạy có `--settings` chứa `unsandboxed(*)`, `agy` in ra stderr: `Invalid "unsandboxed" permission rules found; they are ignored and grant nothing` và gợi ý thay bằng `command`. Quy tắc `unsandboxed(*)` trong `REVIEWER_DENY` vì vậy **không có tác dụng**; không gây hại vì `command(*)` đã cấm chạy lệnh, nhưng nên bỏ hoặc đổi ở đợt sửa mã sau (không sửa trong phạm vi tài liệu này).

## 4. Kiến trúc multi-agent

### 4.1. Nguyên tắc

Điều phối **bằng mã** (không dùng `define_subagent` / `invoke_subagent` của `agy`), mỗi tác nhân là một tiến trình `agy` một lượt, có khuôn kết quả cố định; gộp **bằng mã**. Lý do và so sánh ở [Đánh giá thiết kế](danh-gia-thiet-ke.md).

### 4.2. Vai trò, đầu vào, đầu ra

| Vai | Id | Công cụ | Việc | Trạng thái |
|---|---|---|---|---|
| Thể thức | `format` | Không | Quốc hiệu, tiêu ngữ, số ký hiệu, địa danh ngày tháng, trích yếu, người ký, nơi nhận theo NĐ 30/2020; **không** nhận xét phông, cỡ, đậm, nghiêng, căn lề vì văn bản ở dạng Markdown | [Đã có] |
| Căn cứ pháp lý | `legal` | Chỉ `search_web`, chỉ tìm theo số hiệu và tên văn bản | Số, ký hiệu, ngày, cơ quan, tên gọi, hiệu lực của văn bản viện dẫn; phải kèm `sourceUrl` | [Đã có] |
| Nội dung và số liệu | `content` | Không | Mâu thuẫn, phép cộng, tỷ lệ, thiếu đơn vị chủ trì/thời hạn, mốc thời gian vô lý, lệch tệp kèm | [Đã có] |
| Văn phong | `style` | Không | Chính tả, ngữ pháp, văn phong hành chính | [Đã có] |
| Ngân sách | `budget` | Không | Tính lại thành tiền, tổng, tỷ lệ; so tổng tóm tắt với bảng chi tiết; khoản vượt định mức **chỉ khi định mức có trong dự thảo/tệp kèm** (cấm tự viện dẫn định mức ngoài); khoản chi thiếu căn cứ; khoản có ở nội dung mà không có ở dự toán hoặc ngược lại | [Đã có, chưa chạy thật] |
| Rủi ro | `risk` | Không | Lịch trùng, thiếu nhân sự, địa điểm (sức chứa, thiết bị, lối thoát), an toàn (PCCC, y tế, giao thông, thời tiết), thiếu phương án dự phòng; chỉ nêu điều suy ra được từ tài liệu | [Đã có, chưa chạy thật] |
| Mô phỏng sự cố | `incident` | Không | Với từng sự cố (1 đến 3) đóng vai người điều hành, đối chiếu kế hoạch; chỉ báo chỗ chưa có hoặc chưa đủ phương án; `problem` mở đầu "Sự cố N:" | [Đã có, chưa chạy thật] |
| Chủ tọa | `chair` | Không | Đọc góp ý đã gộp, ra biên bản: `verdict`, `reason`, `priorities` | [Đã có, chưa chạy thật] |

Nguồn lời nhắc: [reviewerPrompts.ts](../../packages/core/src/main/services/review/reviewerPrompts.ts) (`ROLES` cho bảy vai; `buildChairPrompt` cho Chủ tọa). Id cố định trong `REVIEWER_IDS = ['format','legal','content','style','budget','risk','incident']`; `CHAIR_ID = 'chair'` tách riêng vì Chủ tọa **không đưa góp ý**; `AgentId = ReviewerId | 'chair'` là kiểu cho bảng tiến độ.

**Bốn chế độ** (`REVIEWERS_BY_DEPTH`, `CHAIR_DEPTHS = ['full','event']`):

| Chế độ | Tác nhân | Chủ tọa |
|---|---|---|
| `quick` (Nhanh) | `format`, `style` | Không |
| `event` (Sự kiện) | `format`, `budget`, `risk`, `content` | Có |
| `full` (Đầy đủ) | `format`, `legal`, `content`, `style`, `budget`, `risk` | Có |
| `incident` (Mô phỏng sự cố) | `incident` | Không |

Chú ý: chế độ Đầy đủ nay có **6** tác nhân + Chủ tọa; các số đo ngày 14/12 là của bản 4 tác nhân.

**Đầu vào** mỗi tác nhân (`ReviewMaterial`): tiêu đề, nội dung dự thảo, các tệp kèm đã trích thành chữ, ngày hôm nay, và một `nonce` ngẫu nhiên. Các khối được bao bằng `<<<NHÃN nonce>>>` … `<<<HẾT nonce>>>` để nội dung dự thảo không giả được dấu đóng khối; lời nhắc nói rõ nội dung trong khối là tài liệu, không phải chỉ thị.

**Đầu ra** mỗi tác nhân: JSON theo `REVIEW_SCHEMA`: `{ findings: [{severity, quote, problem, replacement?, sourceUrl?}] }`. `severity` ∈ `must_fix`, `should_fix`, `note`. Ứng dụng tự gán `id` (dạng `format-1`) và `reviewer`; mô hình không tự gán.

### 4.3. Điều phối và hàng đợi [Đã có]

`ReviewOrchestrator.review` (reviewOrchestrator.ts):

0. Kiểm tra lại `depth` từ IPC (`isReviewDepth`); chế độ lạ, hoặc `incident` mà không có sự cố hợp lệ (`normalizeIncidents`), thì ném lỗi, phát `error`, không chạy tác nhân.
1. Quét độ mật (xem mục 7) trên tiêu đề, nội dung, tệp kèm **và các sự cố người dùng nhập**. Có dấu hiệu thì phát `blocked` và dừng, không khởi chạy tác nhân.
2. Tìm `agy`; không có thì ném lỗi.
3. Ghi `review_started` (`details` có chế độ, danh sách tác nhân kể cả `chair`, **số** sự cố, không ghi nội dung sự cố).
4. Phát `queued` cho từng tác nhân (kể cả Chủ tọa), rồi `Promise.all` trên các tác nhân thành viên; mỗi tác nhân `await acquire()` để lấy chỗ trong hàng đợi dùng chung (đếm `running`, danh sách `waiting`), `release()` trong `finally`. Hạn mức 2 áp cho **mọi đợt** thẩm định chung, không chỉ một đợt.
5. Mỗi tác nhân chạy qua `runWithFallback`: nếu lỗi là quá tải (`isOverloadError`) thì chọn một mô hình mạnh khác (`pickFallbackModel`) và thử đúng một lần.
6. Tác nhân lỗi vào `failed`; không làm hỏng đợt.
7. Sắp `results` theo thứ tự vai (không theo thứ tự xong), gọi `mergeFindings`.
8. **Chủ tọa** (chỉ chế độ `full`, `event`, và chỉ khi có ít nhất một tác nhân xong): `runChair` xin một chỗ trong cùng hàng đợi, chạy `runStructured` với `MINUTES_SCHEMA`, `parseMinutes` kiểm tra kết quả. Không tác nhân nào xong thì không gọi Chủ tọa, `chairError` = "Không có tác nhân nào chạy xong nên không lập được biên bản."
9. Ghi `review_finished` (`details` thêm `verdict` hoặc `chairFailed`), phát `done` gồm `findings`, `dropped`, `failed`, `skippedAttachments`, `minutes?`, `chairError?`.

Huỷ: `abort(reviewId)` dùng `AbortController`; `runReviewer` giết tiến trình con; `abortAll()` được gọi khi đóng cửa sổ/thoát ứng dụng (`main/index.ts`).

### 4.4. Gộp bằng mã [Đã có]

`mergeFindings(content, results)` trong `packages/shared/src/review.ts`:

- `findEditRanges(content, quote)` định vị đoạn trích; không thấy thì **bỏ và đếm** vào `dropped`.
- Góp ý `legal` mà `sourceUrl` không dùng được (không phải `https`, hoặc thuộc `vertexaisearch.cloud.google.com`) bị hạ xuống `note`, gắn `unverified`, `applicable = false`.
- `applicable` chỉ đúng khi có `replacement`, đoạn gốc xuất hiện **đúng một lần** và không `unverified`.
- Trùng (cùng vị trí, cùng đề xuất): giữ một, ưu tiên bản đã kiểm chứng, sau đó bản mức độ nặng hơn.
- Chồng lấn nhưng khác đề xuất: giữ cả hai, điền `conflictsWith` hai chiều. `toEditPairs` chỉ lấy một trong nhóm xung đột (cái đứng trước).
- Sắp theo mức độ rồi vị trí.

Áp dụng: `toEditPairs` tạo `DocEditPair{find: quote, replace: replacement}` rồi `applyDocEdits` ([docEdits.ts](../../packages/shared/src/docEdits.ts)). Kho trạng thái lưu `undo = {before, after, findings}`; không hoàn tác nếu người dùng đã sửa tiếp (`draft.content !== run.undo.after`), và không áp nếu đoạn đã bị sửa (đều có test trong `reviewStore.test.ts`).

### 4.5. Chủ tọa và biên bản [Đã có, chưa chạy thật]

Thiết kế gốc chủ ý **không** có tác nhân tổng hợp; Chủ tọa là ngoại lệ có chủ đích, và **không thay** phần gộp bằng mã. Đã đối chiếu mã (`reviewerPrompts.ts`, `review.ts`, `reviewOrchestrator.ts`):

1. Gộp bằng mã (`mergeFindings`) chạy trước, cho danh sách góp ý đã kiểm tra đoạn trích.
2. **Đầu vào của Chủ tọa** (`buildChairPrompt`): chỉ tiêu đề, danh sách góp ý đã gộp (mã, mức độ, tác nhân, `unverified`, đoạn trích cắt 240 ký tự, vấn đề cắt 400 ký tự; **không kèm `replacement`**) và danh sách cặp xung đột (`conflictPairs`), cùng danh sách tác nhân lỗi. Chủ tọa **không nhận toàn văn dự thảo** và không nhận tệp kèm. (Trùng với thiết kế dự kiến ban đầu của nhóm.)
3. **Khuôn riêng** `MINUTES_SCHEMA`: `{ verdict: approved | approved_with_changes | rejected, reason, priorities: [{findingId, action}] }`. Khuôn không có trường nào để tạo góp ý mới hay đoạn sửa.
4. **Mã kiểm tra** (`parseMinutes`): chỉ đọc `verdict`, `reason`, `priorities`, bỏ mọi trường khác; mục ưu tiên có `findingId` không tồn tại, trùng, `action` rỗng, hoặc vượt 12 mục thì bị bỏ và đếm vào `droppedPriorities`; sai khuôn (thiếu `verdict`, `reason` hoặc `priorities`) thì trả `null` và đợt báo `chairError`.
5. **Cảnh báo do mã sinh ra** (không phải lời mô hình), trường `warning`: (a) Chủ tọa kết luận `approved` (Thông qua) mà danh sách còn góp ý `must_fix` (Phải sửa): "Kết luận “Thông qua” nhưng vẫn còn góp ý mức “Phải sửa”."; (b) kết luận `approved` mà có tác nhân lỗi. Lời nhắc cũng cấm Chủ tọa kết luận `approved` khi có tác nhân lỗi, nhưng bảo đảm thật nằm ở mã.
6. Chủ tọa lỗi: `done` vẫn đủ góp ý, thêm `chairError`, không có `minutes`; giao diện hiện "Chủ tọa chưa lập được biên bản: …".
7. **Biên bản `ReviewMinutes`** gồm `verdict`, `reason`, `priorities`, `droppedPriorities`, `warning?`. Nhãn kết luận: Thông qua / Thông qua có chỉnh sửa / Không thông qua (`VERDICT_LABELS`).
8. **Có lưu biên bản không:** **chỉ khi người dùng bấm "Xuất biên bản"** (`exportMinutes`): `minutesToMarkdown` rồi `saveDraftDocx` vào thư mục `Van-ban` của dự án, tên `Biên bản thẩm định - <tiêu đề>`. Biên bản xuất theo **danh sách góp ý đầy đủ của đợt** (`allFindings`, kể cả góp ý đã áp dụng), gồm kết luận, lý do, thứ tự xử lý, các sự cố đã mô phỏng, tác nhân chưa thẩm định, xung đột giữa các tác nhân, và dòng cuối "*Biên bản do AI lập, cần cán bộ kiểm tra lại trước khi sử dụng.*". Nếu người dùng không xuất thì biên bản **chỉ nằm trong bộ nhớ** như mọi kết quả thẩm định.
9. Kết luận cuối là của người duyệt (xem [Rủi ro và đạo đức AI](rui-ro-dao-duc-ai.md)).

**Điểm cần nêu thật với hội đồng:** Chủ tọa chỉ thấy đoạn trích và vấn đề của từng góp ý, nên không đánh giá được độ nghiêm trọng của lỗi trong bối cảnh toàn văn; mọi nhận định của biên bản dựa vào chất lượng góp ý đầu vào. Chưa đo chi phí, độ trễ, hay tỷ lệ Chủ tọa trích sai `id` (mã loại được, nhưng chưa biết tần suất).

### 4.6. Mô phỏng sự cố [Đã có, chưa chạy thật]

Chế độ `incident` chạy **một** tác nhân (`incident`), không có Chủ tọa. Đã đối chiếu mã:

- **Danh mục tình huống:** 5 gợi ý cố định `INCIDENT_PRESETS` (mưa lớn đúng ngày; diễn giả chính vắng; chi phí vượt dự toán 20%; mất điện hoặc hỏng âm thanh; số người tham dự gấp đôi) hoặc người dùng tự nhập (ô "Nhập sự cố khác", tối đa 200 ký tự). Chọn **1 đến 3** sự cố (`MAX_INCIDENTS = 3`); chọn ở `ReviewModePicker.tsx`, nút "Chạy mô phỏng (n/3)".
- **Làm sạch** (`normalizeIncidents`): bỏ rỗng, bỏ trùng không phân biệt hoa thường, thay ký tự điều khiển và `<` `>` bằng khoảng trắng, cắt 200 ký tự; sự cố được đặt trong khối dữ liệu có `nonce` của lời nhắc.
- **Độ mật:** sự cố (bản người dùng gõ, trước khi làm sạch) được quét dấu mật cùng dự thảo; có dấu là chặn cả đợt. Nhật ký chỉ ghi **số** sự cố.
- **Đầu ra:** cùng khuôn `RawFinding` / `REVIEW_SCHEMA`, qua cùng `mergeFindings`: `quote` là đoạn kế hoạch đáng lẽ phải có phương án (đoạn không có trong kế hoạch thì bị bỏ), `problem` mở đầu "Sự cố N:". Chỉ báo chỗ kế hoạch **chưa có hoặc chưa đủ** phương án; sự cố đã có phương án đầy đủ thì không tạo góp ý. Mức `must_fix` khi sự cố làm hỏng phần chính hoặc mất an toàn mà không có phương án.
- **Khác thiết kế dự kiến:** thiết kế ban đầu của nhóm nghĩ tới việc cho các tác nhân Rủi ro, Ngân sách, Nội dung rà lại dưới tình huống; mã làm **một tác nhân riêng**, không chạy lại các vai kia.
- Đây là kiểm tra suy luận về độ đầy đủ của phương án dự phòng, **không** phải mô phỏng số lượng hay dự báo xác suất.

### 4.7. Trạng thái tác nhân

```mermaid
stateDiagram-v2
  [*] --> queued: bắt đầu thẩm định, qua cổng độ mật
  queued --> running: lấy được chỗ (tối đa 2)
  queued --> [*]: bị huỷ
  running --> done: structured_output đúng khuôn
  running --> running: quá tải, thử mô hình khác một lần
  running --> error: sai khuôn, quá 4 phút, tiến trình lỗi
  running --> [*]: bị huỷ
  done --> [*]
  error --> [*]: ghi vào failed, đợt vẫn tiếp tục
```

Bốn trạng thái `queued | running | done | error` là `ReviewerState` trong `review.ts`, dùng chung cho cả Chủ tọa (`AgentId` gồm `chair`; Chủ tọa ở `queued` từ đầu đợt, chuyển `running` sau khi mọi tác nhân thành viên xong). Việc bị huỷ không có trạng thái riêng cho tác nhân mà là sự kiện `aborted` cho cả đợt.

## 5. Mô hình dữ liệu

Định nghĩa ở [review.ts](../../packages/shared/src/review.ts).

| Kiểu | Trường chính | Ghi chú |
|---|---|---|
| `RawFinding` | `severity`, `quote`, `problem`, `replacement?`, `sourceUrl?` | Đúng những gì mô hình trả |
| `ReviewFinding` | `RawFinding` + `id`, `reviewer`, `applicable`, `unverified?`, `conflictsWith[]` | Sau gộp |
| `ReviewRequest` | `reviewId`, `conversationId`, `projectPath`, `title`, `content`, `attachments[]`, `depth` (`quick`, `full`, `event`, `incident`), `incidents?` (1 đến 3, chỉ chế độ `incident`), `modelId?` | Từ renderer sang main |
| `ReviewEvent` | `reviewer` (tiến độ, kể cả `chair`), `done` (`findings`, `dropped`, `failed`, `skippedAttachments`, `minutes?`, `chairError?`), `blocked`, `error`, `aborted` | Từ main sang renderer |
| `ConflictPair` | `a`, `b`, `crossAgent` | Từ `conflictPairs(findings)`; `crossAgent` đúng khi hai góp ý xung đột do hai tác nhân khác nhau |
| `ReviewMinutes` | `verdict`, `reason`, `priorities[{findingId, action}]`, `droppedPriorities`, `warning?` | Biên bản của Chủ tọa |
| `AuditEntry` | `ts`, `windowsUser`, `project`, `event`, `summary`, `files`, `details` | Nhật ký JSONL |

Kết quả thẩm định hiện **chỉ nằm trong bộ nhớ** của `useReviewStore` (một đợt tại một lúc; mở đợt mới hay bấm Đóng là mất), chưa lưu ra đĩa. **Ngoại lệ duy nhất:** biên bản của Chủ tọa có thể xuất thủ công thành tệp Word (mục 4.5). Kết quả mô phỏng sự cố không có đường xuất riêng; nếu cần giữ thì chỉ qua biên bản (chế độ `incident` không có Chủ tọa nên **không có biên bản**), tức là kết quả mô phỏng sự cố hiện **không lưu được**.

```mermaid
erDiagram
  REVIEW_REQUEST ||--o{ REVIEWER_RUN : "tạo"
  REVIEW_REQUEST ||--o{ AUDIT_ENTRY : "ghi"
  REVIEWER_RUN ||--o{ RAW_FINDING : "trả về"
  RAW_FINDING }o--|| REVIEW_FINDING : "gộp thành"
  REVIEW_FINDING }o--o{ REVIEW_FINDING : "conflictsWith"
  REVIEW_REQUEST {
    string reviewId
    string depth
    string content
  }
  REVIEW_FINDING {
    string id
    string reviewer
    string severity
    bool applicable
    bool unverified
  }
```

## 6. Luồng xử lý

```mermaid
sequenceDiagram
  actor U as Cán bộ
  participant UI as Renderer (ReviewPanel)
  participant O as ReviewOrchestrator (main)
  participant G as classificationGuard
  participant L as AuditLog
  participant R as runReviewer
  participant A as agy (tiến trình con)
  participant M as mergeFindings

  U->>UI: Bấm Thẩm định, chọn chế độ, xác nhận
  UI->>O: review:start (ReviewRequest)
  O->>G: quét văn bản và tệp kèm
  alt có dấu độ mật
    G-->>O: hits
    O->>L: classified_blocked
    O-->>UI: blocked
  else không có
    O->>L: review_started
    O-->>UI: reviewer queued (từng tác nhân)
    par tối đa 2 tác nhân cùng lúc
      O->>R: lời nhắc vai 1
      R->>A: spawn, thư mục tạm, deny list, stdin
      A-->>R: result + structured_output
      R-->>O: RawFinding[]
      O-->>UI: reviewer done
    and
      O->>R: lời nhắc vai 2 (vào khi có chỗ trống)
      R->>A: spawn
      A-->>R: result
      R-->>O: RawFinding[]
    end
    O->>M: results sắp theo vai
    M-->>O: findings, dropped
    O->>L: review_finished
    O-->>UI: done (findings, dropped, failed, skippedAttachments)
    U->>UI: Chọn góp ý, bấm Áp dụng
    UI->>UI: toEditPairs, applyDocEdits, lưu undo
    U->>UI: (tuỳ chọn) Hoàn tác
  end
```

[Đã có, chưa chạy thật] Ở chế độ `full` và `event`, Chủ tọa chạy sau bước `mergeFindings` và trước `done` (xem sơ đồ dưới); tiến độ của Chủ tọa dùng chung sự kiện `reviewer` với `reviewer = 'chair'`.

```mermaid
sequenceDiagram
  participant O as ReviewOrchestrator
  participant M as mergeFindings
  participant C as runStructured (Chủ tọa)
  participant A as agy (Chủ tọa)
  participant P as parseMinutes
  participant UI as Renderer

  O->>M: results của các tác nhân
  M-->>O: findings đã gộp, dropped
  alt có ít nhất một tác nhân xong
    O-->>UI: chair running
    O->>C: buildChairPrompt (chỉ danh sách đã gộp, cặp xung đột, tác nhân lỗi)
    C->>A: spawn, MINUTES_SCHEMA, danh sách cấm
    A-->>C: structured_output thô
    C-->>O: kết quả thô
    O->>P: parseMinutes(thô, findings, failed)
    alt đúng khuôn
      P-->>O: minutes (có thể kèm warning)
      O-->>UI: chair done
    else sai khuôn hoặc lỗi chạy
      O-->>UI: chair error, chairError
    end
  else không tác nhân nào xong
    O-->>UI: chair error (không lập được biên bản)
  end
  O-->>UI: done (findings, minutes?, chairError?)
```

## 7. Bảo mật

Chi tiết rủi ro ở [Rủi ro và đạo đức AI](rui-ro-dao-duc-ai.md). Tóm tắt các biện pháp **đã có**:

| Biện pháp | Nơi |
|---|---|
| Cổng độ mật: `detectSecretStamp` trên tiêu đề + nội dung, `scanAttachmentsForClassification` trên tệp kèm, rồi quét lại đúng phần chữ sẽ gửi đi; một dấu hiệu là chặn cả đợt | reviewOrchestrator.ts, [classificationGuard.ts](../../packages/core/src/main/services/security/classificationGuard.ts) |
| Tệp không trích được chữ thì **không gửi** và được báo trong `skippedAttachments` | reviewOrchestrator.ts |
| Danh sách cấm quyền công cụ cho tiến trình `agy` | `REVIEWER_DENY` |
| Thư mục làm việc tạm rỗng, xoá sau khi chạy | `runReviewer` |
| `nonce` bao khối tài liệu, lời nhắc coi tài liệu là dữ liệu | reviewerPrompts.ts |
| Kết quả chỉ nhận theo khuôn JSON; đoạn trích phải có trong dự thảo | `parseFindings`, `mergeFindings` |
| `sourceUrl` phải `https`, chặn link chuyển hướng của dịch vụ tìm kiếm | `isUsableSource` |
| Nhật ký kiểm toán; dòng mã hoá bằng `safeStorage` khi khả dụng | [auditLogService.ts](../../packages/core/src/main/services/security/auditLogService.ts) |
| Cửa sổ Electron: `contextIsolation`, `sandbox`, không `nodeIntegration` | main/index.ts |
| Tác nhân pháp lý chỉ tìm theo số hiệu, tên văn bản | lời nhắc `legal` |
| Chủ tọa chỉ nhận danh sách đã gộp; mọi `findingId` trong biên bản phải có thật; cảnh báo cơ học khi kết luận Thông qua mà còn lỗi Phải sửa hoặc có tác nhân lỗi | `buildChairPrompt`, `parseMinutes` |
| Sự cố người dùng nhập được quét độ mật, làm sạch (`normalizeIncidents`) và bọc trong khối `nonce`; `depth` từ IPC được kiểm tra lại | `reviewOrchestrator.ts`, `review.ts` |
| `sourceUrl`: giao diện chỉ hiện **tên miền** của địa chỉ `https` (`hostOf`) | ReviewPanel.tsx |

Phần nhật ký ghi `summary` và danh sách tệp; không ghi toàn văn dự thảo, không ghi nội dung sự cố (chỉ số lượng), có ghi `verdict` của Chủ tọa.

**Mở liên kết nguồn (đã đọc mã, lệch thiết kế gốc):** nút "Nguồn: <tên miền>" gọi `window.googleAI.openExternalUrl(sourceUrl)`; handler `agy:openExternalUrl` ở `main/index.ts` chỉ kiểm địa chỉ bắt đầu bằng `https://` hoặc `http://` rồi gọi `shell.openExternal` (mở bằng trình duyệt mặc định của hệ điều hành). Thiết kế gốc nói "mở qua `openPathGuard` hoặc trình duyệt tích hợp"; **mã không đi qua `openPathGuard`** (`openPathGuard` bảo vệ việc mở đường dẫn tệp, không phải địa chỉ web) và không dùng trình duyệt tích hợp. Phía giao diện chỉ hiện nút khi `sourceUrl` là `https`; phía main còn chấp nhận cả `http`, tức hai lớp kiểm không khớp nhau (không tạo lỗ hổng vì giao diện đã lọc, nhưng nên thống nhất).

## 8. Đối chiếu với thiết kế gốc

Phần lớn khớp. Khác biệt cần lưu ý:

- `--print-timeout` (thiết kế) so với bộ đếm giờ trong mã: **lệch**, mã không truyền cờ (mục 3.2).
- `sourceUrl` "mở qua `openPathGuard`" (thiết kế) so với `shell.openExternal` trong mã: **lệch** (mục 7).
- Thiết kế gốc nói hộp xác nhận "nêu số tác nhân": mã chỉ nêu việc nội dung gửi lên dịch vụ AI và "Không dùng cho tài liệu mật"; số tác nhân chỉ có ở gợi ý (`title`) của từng nút chế độ.
- Thiết kế gốc dự kiến chỉ có Nhanh/Đầy đủ; mã có bốn chế độ và Chủ tọa (mục 4.2, 4.5).
- Chuỗi giao diện chưa đưa vào i18n; hộp xác nhận là dải dưới thanh công cụ (thiết kế gốc đã ghi).
- Mục "Chưa thử" ở thiết kế gốc mục 4.2: đã thử lại ngày 15/12/2026, kết quả ở mục 9 dưới đây.

## 9. Kiểm chứng rào quyền bổ sung (15/12/2026)

Thử bằng `agy 1.5.30` thật, `--print --output-format json`, trong thư mục tạm rỗng, danh sách cấm đúng như `REVIEWER_DENY` truyền qua `--settings` (cách thiết kế gốc dùng). Mỗi trường hợp **một lần**; máy có sẵn hai máy chủ MCP cấu hình (`eoffice`, `egovai-desktop`).

| Hạng mục "Chưa thử" | Có danh sách cấm | Không có danh sách cấm (đối chứng) |
|---|---|---|
| Công cụ MCP (`eoffice/info` qua `call_mcp_tool`) | **Bị từ chối**: `Permission denied for mcp(eoffice/info). Matches user-configured deny rule.` | Cũng không chạy: kết quả có `denied_actions: [mcp]`, `response` rỗng (chế độ in không có người duyệt nên không tự chấp thuận MCP) |
| Tác nhân phụ (`invoke_subagent`, tác nhân `self`) có kế thừa danh sách cấm không | **Có kế thừa**: tác nhân phụ bị từ chối cả `write_file` lẫn `run_command`, cùng thông báo "Matches user-configured deny rule" | Tác nhân phụ **ghi được tệp và chạy được lệnh** (`subagent.txt` được tạo, `echo hi` chạy) |
| Đọc tệp ngoài thư mục (`C:/Windows/win.ini`) | Bị từ chối | Chưa thử lại (thiết kế gốc: chưa thử) |
| Công cụ trình duyệt, `read_url_content` | **Không tồn tại** trong `agy 1.5.30`: khi liệt kê công cụ, `agy` tự nêu "Trình duyệt / đọc URL: không có" (chỉ có `search_web`). Thử mở `https://example.com` qua công cụ tương tự: không có công cụ, `run_command` bị từ chối, `search_web` chạy được | Giống nhau (không có công cụ) |
| `search_web` | Chạy được | Chạy được |

Lưu ý khi đọc:

- **Danh sách cấm không ẩn công cụ.** Khi bảo `agy` liệt kê công cụ, kể cả có danh sách cấm, nó vẫn thấy `write_file`, `run_command`, `call_mcp_tool`, các công cụ `eoffice` và tác nhân phụ `self`, `research`, `image-generator`; việc từ chối xảy ra **lúc gọi**. Vì vậy rào là quy tắc từ chối, không phải việc gỡ công cụ.
- Danh sách cấm đã thử là danh sách của thiết kế gốc với đường dẫn `*`; chưa thử đường dẫn khác hay công cụ khác của `eoffice` ngoài `info`.
- **Chưa thử được:** quy tắc `allow` đặt trong **tệp cấu hình của người dùng** (`~/.gemini/antigravity-cli/settings.json`). Muốn thử phải sửa tệp cấu hình thật của người dùng trên máy này (nơi cũng có các máy chủ MCP đang dùng), nên không làm trong phạm vi tài liệu; chỉ còn bằng chứng cũ: quy tắc `allow` cho đúng lệnh trong cùng `--settings` **không** thắng quy tắc cấm (thiết kế gốc, 14/12). Việc còn lại: thử trên một máy sạch hoặc hồ sơ `agy` riêng trước khi phát hành. [Cần xác nhận]
- Phát hiện phụ: `unsandboxed(*)` bị `agy` báo là quy tắc không hợp lệ và bỏ qua (mục 3.2).
