import { OutlineButton, PrimaryButton } from '../ui/controls'

/** Xin phép chuyển từ Trò chuyện sang Tự sửa tệp, hiện dưới câu trả lời bị chặn. */
export function EditPermissionCard({
  files,
  disabled,
  onAllow,
  onDecline
}: {
  files: readonly string[]
  disabled: boolean
  onAllow: () => void
  onDecline: () => void
}): React.JSX.Element {
  return (
    <section
      aria-label="Xin phép sửa tệp"
      className="rounded-lg border border-line-strong bg-surface px-4 py-3.5 text-[13px] text-ink"
    >
      <h3 className="text-[15px] font-semibold">Cho phép AI sửa tệp?</h3>
      <p className="mt-1 max-w-[62ch] leading-relaxed text-muted">
        Chế độ Trò chuyện không cho AI ghi vào tệp. Nếu đồng ý, cách làm chuyển sang Tự sửa tệp: AI sửa tệp trong dự
        án mà không hỏi lại, cho tới khi bạn đổi cách làm.
      </p>
      {files.length > 0 && (
        <ul aria-label="Tệp AI muốn sửa" className="mt-2 space-y-0.5 font-mono text-[12px] text-ink">
          {files.map((f) => (
            <li key={f} title={f} className="break-all">
              {f}
            </li>
          ))}
        </ul>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        <PrimaryButton disabled={disabled} onClick={onAllow}>
          Cho phép và làm tiếp
        </PrimaryButton>
        <OutlineButton disabled={disabled} onClick={onDecline}>
          Không sửa tệp
        </OutlineButton>
      </div>
    </section>
  )
}
