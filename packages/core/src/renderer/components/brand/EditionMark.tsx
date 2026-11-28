import edition from '@ehub/edition'
import { EgovMark, EgovWordmark } from './EgovLogo'

interface Props {
  size?: number
  className?: string
}

/** eEduAI: quyển sách mở trên nền xanh mòng két, điểm sáng vàng kim (theo mockup eeduai-studio). */
function EduMark({ size = 24, className }: Props): React.JSX.Element {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" className={className} aria-hidden="true">
      <rect x="2" y="2" width="60" height="60" rx="16" fill="#0B6B63" />
      <path
        d="M14 22c6-3 12-3 18 1v24c-6-4-12-4-18-1V22Zm36 0c-6-3-12-3-18 1v24c6-4 12-4 18-1V22Z"
        fill="#FFFFFF"
        opacity="0.95"
      />
      <path d="M32 23v24" stroke="#0B6B63" strokeWidth="2" />
      <path d="M48 9l1.8 4.2L54 15l-4.2 1.8L48 21l-1.8-4.2L42 15l4.2-1.8Z" fill="#F2C230" />
    </svg>
  )
}

/** Biểu tượng của ấn bản đang chạy. */
export function EditionMark(props: Props): React.JSX.Element {
  return edition.id === 'edu' ? <EduMark {...props} /> : <EgovMark {...props} />
}

/** Chữ thương hiệu: phần trước "AI" theo màu thương hiệu, "AI" vàng đậm (eGov|AI, eEdu|AI). */
export function EditionWordmark({ className }: { className?: string }): React.JSX.Element {
  if (edition.id === 'gov') return <EgovWordmark className={className} />
  const name = edition.productName
  const head = name.endsWith('AI') ? name.slice(0, -2) : name
  return (
    <span className={`font-brand font-bold tracking-[-0.01em] ${className ?? ''}`}>
      <span className="text-brand">{head}</span>
      {head !== name && <span className="text-gold-ink">AI</span>}
    </span>
  )
}
