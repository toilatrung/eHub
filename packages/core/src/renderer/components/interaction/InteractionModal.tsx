import { useEffect, useState } from 'react'
import { Check, X, Paperclip } from 'lucide-react'
import { useAppStore } from '../../stores/useAppStore'

export function InteractionModal(): React.JSX.Element | null {
  const { pendingInteractions, projects, activeProjectId, respondToInteraction } = useAppStore()
  const activeProject = projects.find((p) => p.id === activeProjectId)
  const req = pendingInteractions[0] ?? null

  const [selectedOptions, setSelectedOptions] = useState<string[]>([])
  const [contextNote, setContextNote] = useState('')
  const [attachedFiles, setAttachedFiles] = useState<string[]>([])

  useEffect(() => {
    setSelectedOptions([])
    setContextNote('')
    setAttachedFiles([])
  }, [req?.id])

  if (!req) return null

  const isApproval = req.kind === 'approval'

  const toggleOption = (opt: string): void => {
    if (req.allowMultiple) {
      setSelectedOptions((prev) =>
        prev.includes(opt) ? prev.filter((x) => x !== opt) : [...prev, opt]
      )
    } else {
      setSelectedOptions([opt])
    }
  }

  const handlePickFiles = async (): Promise<void> => {
    const picked = await window.googleAI.pickFiles(activeProject?.path)
    if (picked.length === 0) return
    setAttachedFiles((prev) => {
      const next = [...prev]
      for (const p of picked) {
        if (!next.includes(p)) next.push(p)
      }
      return next
    })
  }

  const submit = (approved: boolean, alwaysAllowSession = false): void => {
    void respondToInteraction({
      id: req.id,
      approved,
      alwaysAllowSession,
      selectedOptions: selectedOptions.length > 0 ? selectedOptions : undefined,
      contextNote: contextNote.trim() || undefined,
      attachedFiles: attachedFiles.length > 0 ? attachedFiles : undefined
    })
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
      <div className="flex max-h-[88vh] w-full max-w-lg flex-col overflow-hidden rounded-lg border border-line-strong bg-surface text-ink shadow-float">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-line px-5 py-4">
          <div className="flex items-start gap-3">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-[15px] font-semibold">{req.title}</h2>
                {pendingInteractions.length > 1 && (
                  <span className="tabular text-[12px] text-muted">
                    +{pendingInteractions.length - 1} yêu cầu khác
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-[12px] text-faint">
                {isApproval
                  ? 'Trợ lý đang chờ bạn phê duyệt trước khi thực thi thao tác'
                  : 'Trợ lý cần bạn chọn phương án hoặc bổ sung ngữ cảnh để tiếp tục'}
              </p>
            </div>
          </div>

          <button
            onClick={() => submit(false)}
            title="Từ chối / Đóng"
            className="rounded-lg p-1 text-faint transition-colors hover:bg-sunken hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4">
          <div className="whitespace-pre-wrap break-words rounded-lg border border-line bg-canvas px-3.5 py-3 text-[13px] leading-relaxed">
            {req.message}
          </div>

          {/* Structured details for approval */}
          {isApproval && req.details && Object.keys(req.details).length > 0 && (
            <details className="rounded-lg border border-line bg-canvas text-[13px]">
              <summary className="cursor-pointer select-none px-3 py-2 text-[12px] font-medium text-muted">
                Xem chi tiết tham số lệnh ({req.toolName})
              </summary>
              <pre className="max-h-36 overflow-auto border-t border-line p-3 font-mono text-[12px] text-muted">
                {JSON.stringify(req.details, null, 2)}
              </pre>
            </details>
          )}

          {/* Multiple choice options (if AI provides choices) */}
          {req.options && req.options.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-[13px] font-medium">
                {req.allowMultiple ? 'Chọn một hoặc nhiều phương án:' : 'Chọn phương án:'}
              </div>
              <div className="space-y-1.5">
                {req.options.map((opt) => {
                  const active = selectedOptions.includes(opt)
                  return (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => toggleOption(opt)}
                      className={`flex w-full items-center gap-2.5 rounded-lg border px-3.5 py-2.5 text-left text-[13px] transition-colors ${
                        active
                          ? 'border-ink bg-sunken text-ink'
                          : 'border-line bg-canvas text-muted hover:bg-sunken hover:text-ink'
                      }`}
                    >
                      <span
                        className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                          active ? 'border-brand bg-brand-fill text-white' : 'border-line-strong'
                        }`}
                      >
                        {active && <Check className="h-2.5 w-2.5" />}
                      </span>
                      <span>{opt}</span>
                    </button>
                  )
                })}
              </div>
            </div>
          )}

          {/* Free-text context / instruction input */}
          <div>
            <label className="block text-[13px] font-medium">
              {isApproval
                ? 'Bổ sung ngữ cảnh / Ghi chú cho AI (tùy chọn)'
                : 'Nhập câu trả lời hoặc bổ sung ngữ cảnh / số liệu'}
            </label>
            <textarea
              value={contextNote}
              onChange={(e) => setContextNote(e.target.value)}
              rows={3}
              placeholder={
                isApproval
                  ? 'VD: Mở trang Cổng thông tin Chính phủ thay vì Google, hoặc chỉ tìm Luật năm 2024...'
                  : 'Nhập thông tin bổ sung, hướng dẫn chi tiết hoặc yêu cầu chỉnh sửa...'
              }
              className="mt-1.5 w-full resize-none rounded-lg border border-line bg-canvas px-3 py-2 text-[13px] text-ink outline-none placeholder:text-faint focus:border-brand"
            />
          </div>

          {/* Optional File Attachments for Question Mode */}
          {req.allowAttachments && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[12px] text-faint">Đính kèm hồ sơ / tệp bổ sung (nếu có)</span>
                <button
                  type="button"
                  onClick={() => void handlePickFiles()}
                  className="flex items-center gap-1 rounded-lg border border-line bg-canvas px-2.5 py-1 text-[12px] font-medium text-ink transition-colors hover:bg-sunken"
                >
                  <Paperclip className="h-3 w-3" />
                  <span>Chọn tệp</span>
                </button>
              </div>
              {attachedFiles.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {attachedFiles.map((filePath) => {
                    const name = filePath.split(/[\\/]/).pop() || filePath
                    return (
                      <span
                        key={filePath}
                        className="inline-flex items-center gap-1 rounded-lg border border-line bg-canvas px-2 py-1 text-[12px]"
                        title={filePath}
                      >
                        <Paperclip className="h-3 w-3 text-brand" />
                        <span className="max-w-[200px] truncate">{name}</span>
                        <button
                          type="button"
                          onClick={() =>
                            setAttachedFiles((prev) => prev.filter((x) => x !== filePath))
                          }
                          className="rounded p-0.5 hover:bg-sunken"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    )
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line bg-canvas px-5 py-3">
          <button
            type="button"
            onClick={() => submit(false)}
            className="press rounded-lg border border-line-strong bg-surface px-3.5 py-2 text-[13px] font-medium text-muted transition-colors hover:bg-sunken hover:text-ink"
          >
            {isApproval ? 'Từ chối' : 'Bỏ qua'}
          </button>

          {isApproval ? (
            <>
              <button
                type="button"
                onClick={() => submit(true, true)}
                title="Tự động phê duyệt các thao tác điều khiển máy tính còn lại trong phiên này"
                className="press h-8 rounded-md border border-line-strong bg-surface px-3 text-[13px] text-ink hover:bg-sunken"
              >
                <span>Luôn cho phép phiên này</span>
              </button>
              <button
                type="button"
                onClick={() => submit(true, false)}
                className="press flex items-center gap-1.5 rounded-lg bg-brand-fill px-4 py-2 text-[13px] font-semibold text-white transition-colors hover:bg-brand-fill-hover"
              >
                <span>Phê duyệt lần này</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => submit(true, false)}
              disabled={
                selectedOptions.length === 0 && !contextNote.trim() && attachedFiles.length === 0
              }
              className="press flex items-center gap-1.5 rounded-lg bg-brand-fill px-4 py-2 text-[13px] font-semibold text-white transition-colors hover:bg-brand-fill-hover disabled:opacity-40"
            >
              <span>Gửi phản hồi cho AI</span>
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
