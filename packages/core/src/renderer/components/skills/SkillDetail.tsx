import { useEffect, useState } from 'react'
import ReactMarkdown, { type Components } from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { ArrowLeft } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { SkillItem } from '@ehub/shared/types'
import { BarButton, OutlineButton, PrimaryButton } from '../ui/controls'
import { skillCode } from './skillCode'

/** SKILL.md files open with a YAML block; hide it so the preview starts at the real content. */
function stripFrontMatter(text: string): string {
  return text.replace(/^\uFEFF?---\r?\n[\s\S]*?\r?\n---\r?\n?/, '')
}

/** Tên và mô tả đã có ở đầu phần chi tiết: bỏ dòng lặp lại y nguyên ở đầu tệp. */
function withoutRepeats(text: string, skill: SkillItem): string {
  let body = stripFrontMatter(text).trimStart()
  for (const line of [`# ${skill.title}`, skill.description]) {
    const end = body.indexOf('\n')
    const first = (end === -1 ? body : body.slice(0, end)).trim()
    if (first === line.trim()) body = end === -1 ? '' : body.slice(end).trimStart()
  }
  return body
}

/** Trang đã có h1 và h2, nên tiêu đề trong tệp lùi xuống; cỡ chữ theo thang của ứng dụng. */
const markdownParts: Components = {
  h1: ({ children }) => <h3 className="text-[17px]! first:mt-0!">{children}</h3>,
  h2: ({ children }) => <h3 className="mt-6! text-[15px]! first:mt-0!">{children}</h3>,
  h3: ({ children }) => <h4 className="text-[13px]!">{children}</h4>,
  h4: ({ children }) => <h5 className="mt-4 text-[13px] font-medium">{children}</h5>
}

type SopState = { status: 'loading' | 'ready' | 'error'; text: string }

export function SkillDetail({
  skill,
  projectPath,
  projectName,
  onUse,
  onBack
}: {
  skill: SkillItem
  projectPath: string
  projectName?: string
  onUse: () => void
  onBack: () => void
}): React.JSX.Element {
  const { t } = useTranslation()
  const [sop, setSop] = useState<SopState>({ status: 'loading', text: '' })
  const [attempt, setAttempt] = useState(0)

  const filePath = skill.sopFullPath || skill.sopPath
  const baseDir = skill.rootPath || projectPath

  useEffect(() => {
    let cancelled = false
    setSop({ status: 'loading', text: '' })
    window.googleAI.readSkillSop(baseDir, filePath).then(
      (text) => {
        if (!cancelled) setSop({ status: 'ready', text })
      },
      () => {
        if (!cancelled) setSop({ status: 'error', text: '' })
      }
    )
    return () => {
      cancelled = true
    }
  }, [baseDir, filePath, attempt])

  const code = skillCode(skill)
  const body = withoutRepeats(sop.text, skill)
  const scopeText =
    skill.scope === 'global'
      ? `Mọi dự án${skill.packName ? `, từ thư mục ${skill.packName}` : ''}`
      : `Riêng dự án ${projectName ?? 'hiện tại'}`

  return (
    <article className="px-6 pb-12 pt-5">
      <BarButton onClick={onBack} className="-ml-2.5 mb-3 @min-[44rem]/page:hidden">
        <ArrowLeft className="h-4 w-4" />
        Danh sách kỹ năng
      </BarButton>

      <header className="border-b border-line pb-5">
        <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
          <h2 className="min-w-0 flex-1 basis-56 pt-1 text-[17px] font-semibold leading-6 text-ink text-balance">
            {code && <span className="tabular mr-2 font-normal text-muted">{code}</span>}
            {skill.title}
          </h2>
          <PrimaryButton onClick={onUse}>{t('skills.useSkill')}</PrimaryButton>
        </div>
        <p className="mt-2 max-w-[68ch] text-[13px] leading-relaxed text-muted">{skill.description}</p>
        <dl className="mt-4 grid grid-cols-[4rem_minmax(0,1fr)] gap-y-1 text-[12px] leading-5">
          <dt className="text-muted">Nhóm</dt>
          <dd className="text-ink">{skill.category}</dd>
          <dt className="text-muted">Dùng cho</dt>
          <dd className="text-ink">{scopeText}</dd>
          <dt className="text-muted">Tệp</dt>
          <dd className="break-all text-ink">{filePath}</dd>
        </dl>
      </header>

      <div className="pt-5 text-[13px]" aria-busy={sop.status === 'loading'}>
        {sop.status === 'loading' && <p className="text-muted">Đang mở quy trình…</p>}
        {sop.status === 'error' && (
          <div role="alert">
            <p className="text-danger">Không đọc được tệp quy trình</p>
            <OutlineButton className="mt-3" onClick={() => setAttempt((n) => n + 1)}>
              Thử lại
            </OutlineButton>
          </div>
        )}
        {sop.status === 'ready' &&
          (body ? (
            <div className="markdown-body max-w-[68ch] text-ink">
              <ReactMarkdown remarkPlugins={[remarkGfm]} components={markdownParts}>
                {body}
              </ReactMarkdown>
            </div>
          ) : (
            <p className="text-muted">Tệp quy trình chưa có nội dung</p>
          ))}
      </div>
    </article>
  )
}
