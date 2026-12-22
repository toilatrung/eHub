import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import ReactMarkdown, { type Components } from 'react-markdown'
import remarkGfm from 'remark-gfm'
import {
  Check,
  Copy,
  ExternalLink,
  FileDown,
  Loader2,
  PenLine,
  Save,
  ShieldCheck,
  Sparkles
} from 'lucide-react'
import { useAppStore, type LiveDraftState } from '../../stores/useAppStore'
import { DocVersionPanel } from './DocVersionPanel'
import { PLACEHOLDER_FOCUS_EVENT, countVietnameseWords } from '../../utils/liveDraft'
import { markdownUrlTransform } from '../../utils/markdownSafety'
import { markdownToPlainText } from '../../utils/markdownBreaks'
import {
  isLayoutTableHeader,
  listPlaceholderOccurrences,
  normalizeDraftMarkdown,
  replacePlaceholderAt,
  splitPlaceholders,
  type PlaceholderOccurrence
} from '@ehub/shared/draftMarkdown'
import { useReviewStore } from '../../stores/useReviewStore'
import { ReviewModePicker } from './ReviewModePicker'
import { ReviewPanel } from './ReviewPanel'

/**
 * Chữ ngắn cho từng nút chỗ cần điền: vài từ đứng trước (bỏ các chỗ trống khác) + chính chỗ
 * trống; các nút trùng chữ (VD nhiều ô cùng hàng bảng) được đánh số (1), (2)… để phân biệt.
 */
function occurrenceLabels(occs: PlaceholderOccurrence[]): string[] {
  const base = occs.map((occ) => {
    const words = occ.before
      .replace(/\[[^\]\n]*\]|\.{3,}|…+/g, ' ')
      .split(/\s+/)
      .filter(Boolean)
    const lead = words.slice(-3).join(' ')
    const ph = occ.text.length > 24 ? `${occ.text.slice(0, 23)}…` : occ.text
    return lead ? `…${lead.length > 26 ? lead.slice(-26) : lead} ${ph}` : ph
  })
  const total = new Map<string, number>()
  for (const l of base) total.set(l, (total.get(l) ?? 0) + 1)
  const seen = new Map<string, number>()
  return base.map((l) => {
    if ((total.get(l) ?? 0) < 2) return l
    const k = (seen.get(l) ?? 0) + 1
    seen.set(l, k)
    return `${l} (${k})`
  })
}

/** Chỗ trống chỉ là dấu (…, ..., [ … ]) — mỗi chỗ thường mang nội dung khác nhau. */
function isAnonymousBlank(text: string): boolean {
  return !/[\p{L}\p{N}]/u.test(text)
}

/**
 * Thẻ <mark> trên trang tương ứng với một chỗ cần điền. Số thẻ thường khớp số chỗ trong
 * nguồn; nếu lệch (VD chỗ trống nằm trong mã) thì dò theo chữ + ngữ cảnh đứng trước.
 */
function markForOccurrence(
  marks: HTMLElement[],
  occs: PlaceholderOccurrence[],
  occ: PlaceholderOccurrence
): HTMLElement | null {
  if (marks.length === occs.length) return marks[occ.n] ?? null
  const sameText = occs.filter((o) => o.text === occ.text)
  const k = sameText.indexOf(occ)
  const candidates = marks.filter((m) => m.textContent === occ.text)
  const tail = occ.before.slice(-12)
  const byContext = candidates.find((m) => {
    const prev = (m.parentElement?.textContent ?? '').split(m.textContent ?? '')[0] ?? ''
    return tail && prev.replace(/\s+/g, ' ').trim().endsWith(tail)
  })
  return byContext ?? candidates[k] ?? null
}

interface LiveDraftViewProps {
  draft: LiveDraftState
  isLight: boolean
}

function suggestDocxFilename(title: string): string {
  const slug = title
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase()
    .slice(0, 48)
  return `${slug || 'ban-nhap-tai-lieu'}.docx`
}

const BR_SPLIT = /<br\s*\/?>/i

/** Chuỗi → ngắt dòng `<br>` + tô vàng chỗ trống cần điền. */
function decorateText(text: string, keyBase: string): ReactNode {
  const lines = text.replace(/&nbsp;/gi, ' ').split(BR_SPLIT)
  return lines.map((line, li) => (
    <Fragment key={`${keyBase}-${li}`}>
      {li > 0 && <br />}
      {splitPlaceholders(line).map((part, pi) =>
        part.placeholder ? (
          <mark key={pi} className="egov-placeholder" title="Chỗ cần điền — bấm để điền">
            {part.text}
          </mark>
        ) : (
          <Fragment key={pi}>{part.text}</Fragment>
        )
      )}
    </Fragment>
  ))
}

function decorate(children: ReactNode, keyBase = 'k'): ReactNode {
  if (typeof children === 'string') return decorateText(children, keyBase)
  if (Array.isArray(children)) {
    return children.map((c, i) =>
      typeof c === 'string' ? <Fragment key={i}>{decorateText(c, `${keyBase}-${i}`)}</Fragment> : c
    )
  }
  return children
}

interface HastLike {
  type?: string
  tagName?: string
  value?: string
  children?: HastLike[]
}

function hastText(node: HastLike | undefined): string {
  if (!node) return ''
  if (node.type === 'text') return node.value ?? ''
  return (node.children ?? []).map(hastText).join('')
}

/** Các ô của hàng đầu tiên trong bảng (để nhận biết bảng Quốc hiệu / Nơi nhận). */
function firstRowCells(table: HastLike | undefined): string[] {
  const findTr = (n: HastLike | undefined): HastLike | undefined => {
    if (!n) return undefined
    if (n.tagName === 'tr') return n
    for (const c of n.children ?? []) {
      const hit = findTr(c)
      if (hit) return hit
    }
    return undefined
  }
  const tr = findTr(table)
  return (tr?.children ?? [])
    .filter((c) => c.tagName === 'td' || c.tagName === 'th')
    .map((c) => hastText(c))
}

const paperComponents: Components = {
  p: ({ children }) => <p>{decorate(children, 'p')}</p>,
  li: ({ children }) => <li>{decorate(children, 'li')}</li>,
  td: ({ children, style }) => <td style={style}>{decorate(children, 'td')}</td>,
  th: ({ children, style }) => <th style={style}>{decorate(children, 'th')}</th>,
  strong: ({ children }) => <strong>{decorate(children, 'b')}</strong>,
  em: ({ children }) => <em>{decorate(children, 'i')}</em>,
  h1: ({ children }) => <h1>{decorate(children, 'h1')}</h1>,
  h2: ({ children }) => <h2>{decorate(children, 'h2')}</h2>,
  h3: ({ children }) => <h3>{decorate(children, 'h3')}</h3>,
  h4: ({ children }) => <h4>{decorate(children, 'h4')}</h4>,
  table: ({ node, children }) => {
    const cells = firstRowCells(node as HastLike)
    const layout = isLayoutTableHeader(cells)
    const signature = layout && /^\s*nơi\s+nhận/i.test(cells[0] ?? '')
    return (
      <div
        className={
          layout ? `egov-layout-table${signature ? ' egov-sign-table' : ''}` : 'egov-data-table'
        }
      >
        <table>{children}</table>
      </div>
    )
  },
  hr: () => null
}

export function LiveDraftView({ draft, isLight }: LiveDraftViewProps): React.JSX.Element {
  const { projects, activeProjectId, openFileInStudio, updateLiveDraftContent } = useAppStore()
  const activeProject = projects.find((p) => p.id === activeProjectId)

  const scrollRef = useRef<HTMLDivElement | null>(null)
  const stickToBottomRef = useRef(true)
  const [copied, setCopied] = useState(false)
  const [busy, setBusy] = useState<null | 'save' | 'word' | 'export'>(null)
  const [note, setNote] = useState<string | null>(null)
  const [savedPath, setSavedPath] = useState<string | null>(null)
  /** Chỗ cần điền đang chọn (theo thứ tự vị trí trong văn bản). */
  const [fillIdx, setFillIdx] = useState<number | null>(null)
  const paperRef = useRef<HTMLDivElement | null>(null)
  const [fillValue, setFillValue] = useState('')
  /** Sửa trực tiếp toàn văn (AI sẽ nhận bản này ở lượt gửi kế tiếp). */
  const [editText, setEditText] = useState<string | null>(null)
  /** Đang chọn mức thẩm định. */
  const [choosingReview, setChoosingReview] = useState(false)
  const [showVersions, setShowVersions] = useState(false)
  const versionCount = useAppStore(
    (st) => st.conversations.find((c) => c.id === draft.conversationId)?.docVersions?.length ?? 0
  )
  const reviewRun = useReviewStore((s) => s.run)
  const startReview = useReviewStore((s) => s.start)
  const restoreReview = useReviewStore((s) => s.restore)
  const review =
    reviewRun &&
    reviewRun.conversationId === draft.conversationId &&
    reviewRun.messageId === draft.messageId &&
    reviewRun.docIndex === draft.docIndex
      ? reviewRun
      : null

  const content = useMemo(() => normalizeDraftMarkdown(draft.content), [draft.content])
  const placeholders = useMemo(
    () => (draft.streaming ? [] : listPlaceholderOccurrences(content)),
    [content, draft.streaming]
  )
  const fillTarget = fillIdx !== null ? (placeholders[fillIdx] ?? null) : null
  const placeholderLabels = useMemo(() => occurrenceLabels(placeholders), [placeholders])
  const sameTextCount = fillTarget
    ? placeholders.filter((o) => o.text === fillTarget.text).length
    : 0
  const wordCount = countVietnameseWords(markdownToPlainText(content))

  useEffect(() => {
    setSavedPath(null)
    setNote(null)
    setFillIdx(null)
    setEditText(null)
    setChoosingReview(false)
  }, [draft.messageId, draft.docIndex])

  // Mở lại kết quả thẩm định đã lưu của hội thoại khi mở đúng bản nháp đó.
  useEffect(() => {
    if (!draft.streaming) restoreReview(draft.conversationId, draft.messageId, draft.docIndex)
  }, [draft.conversationId, draft.messageId, draft.docIndex, draft.streaming, restoreReview])

  const handleScroll = (): void => {
    const el = scrollRef.current
    if (!el) return
    stickToBottomRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 72
  }

  useEffect(() => {
    if (!draft.streaming || !stickToBottomRef.current) return
    const el = scrollRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [draft.content, draft.streaming])

  const handleCopy = (): void => {
    void navigator.clipboard.writeText(markdownToPlainText(content))
    setCopied(true)
    setTimeout(() => setCopied(false), 1800)
  }

  /** Lưu .docx vào <dự án>/Van-ban/ (không hỏi nơi lưu). */
  const saveToProject = async (): Promise<string | null> => {
    if (!activeProject?.path) {
      setNote('Chưa chọn thư mục dự án để lưu.')
      return null
    }
    const saved = await window.googleAI.saveDraftDocx(activeProject.path, draft.title, draft.content)
    setSavedPath(saved.path)
    return saved.path
  }

  const run = async (kind: 'save' | 'word' | 'export'): Promise<void> => {
    if (busy || draft.streaming || !draft.content.trim()) return
    setBusy(kind)
    setNote(null)
    try {
      if (kind === 'export') {
        const saved = await window.googleAI.exportDocx(
          suggestDocxFilename(draft.title),
          activeProject?.path ?? '',
          draft.content
        )
        if (saved?.path) setNote(`Đã lưu ${saved.path}`)
        return
      }
      const path = await saveToProject()
      if (!path) return
      if (kind === 'word') {
        await window.googleAI.openPath(path)
        setNote(`Đã mở bằng Word: ${path}`)
      } else {
        setNote(`Đã lưu: ${path}`)
        await openFileInStudio(path)
      }
    } catch (err) {
      setNote(err instanceof Error ? err.message : 'Không thể lưu tệp Word.')
    } finally {
      setBusy(null)
    }
  }

  const commitEdit = (): void => {
    if (editText === null) return
    if (editText.trim() && editText !== draft.content) updateLiveDraftContent(editText)
    setEditText(null)
  }

  /** Tô sáng + cuộn tới chỗ cần điền đang chọn (chạy lại sau mỗi lần trang vẽ lại). */
  const scrollPendingRef = useRef(false)
  useEffect(() => {
    const paper = paperRef.current
    if (!paper) return
    const marks = Array.from(paper.querySelectorAll<HTMLElement>('mark.egov-placeholder'))
    marks.forEach((m) => m.classList.remove('egov-placeholder-active'))
    if (!fillTarget) return
    const el = markForOccurrence(marks, placeholders, fillTarget)
    if (!el) return
    el.classList.add('egov-placeholder-active')
    if (scrollPendingRef.current) {
      scrollPendingRef.current = false
      stickToBottomRef.current = false
      el.scrollIntoView({ block: 'center', behavior: 'smooth' })
    }
  }, [fillTarget, placeholders, content])

  const focusPlaceholder = (n: number): void => {
    scrollPendingRef.current = true
    setFillIdx(n)
    setFillValue('')
  }

  // Bấm chip "[…]" trong chat: nhảy tới chỗ cần điền đầu tiên khớp chữ.
  useEffect(() => {
    const onFocus = (e: Event): void => {
      const text = (e as CustomEvent<{ text?: string }>).detail?.text
      const hit = placeholders.find((o) => o.text === text) ?? placeholders[0]
      if (hit) focusPlaceholder(hit.n)
    }
    window.addEventListener(PLACEHOLDER_FOCUS_EVENT, onFocus)
    return () => window.removeEventListener(PLACEHOLDER_FOCUS_EVENT, onFocus)
  })

  /** Bấm thẳng vào chỗ tô vàng trên trang văn bản. */
  const handlePaperClick = (e: React.MouseEvent<HTMLDivElement>): void => {
    const mark = (e.target as HTMLElement).closest?.('mark.egov-placeholder') as HTMLElement | null
    const paper = paperRef.current
    if (!mark || !paper || placeholders.length === 0) return
    const marks = Array.from(paper.querySelectorAll<HTMLElement>('mark.egov-placeholder'))
    const hit = placeholders.find((o) => markForOccurrence(marks, placeholders, o) === mark)
    if (hit) focusPlaceholder(hit.n)
  }

  /** Điền đúng chỗ đang chọn (hoặc mọi chỗ cùng chữ khi người dùng chọn) rồi sang chỗ kế tiếp. */
  const applyFill = (all = false): void => {
    if (!fillTarget) return
    const value = fillValue.trim()
    if (!value) return
    const next = all
      ? content.split(fillTarget.text).join(value)
      : replacePlaceholderAt(content, fillTarget, value)
    updateLiveDraftContent(next)
    const remaining = listPlaceholderOccurrences(next)
    if (remaining.length === 0) {
      setFillIdx(null)
    } else {
      // Chỗ vừa điền biến mất nên chỗ kế tiếp mang cùng số thứ tự.
      scrollPendingRef.current = true
      setFillIdx(Math.min(all ? 0 : fillTarget.n, remaining.length - 1))
    }
    setFillValue('')
  }

  const pillBtn =
    'press inline-flex h-7 items-center gap-1 rounded-md border border-line bg-canvas px-2 text-[11.5px] font-medium text-muted hover:text-ink disabled:opacity-45'

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div
        className={`flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-line px-3 py-2 ${
          isLight ? 'bg-surface' : 'bg-surface/60'
        }`}
      >
        <div className="flex min-w-0 items-center gap-2">
          {draft.streaming ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-soft px-2.5 py-0.5 text-[11px] font-medium text-brand">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-brand" />
              <span>Đang soạn…</span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
              <Sparkles className="h-3 w-3" />
              <span>{draft.edited ? 'Đã chỉnh sửa' : 'Đã soạn xong'}</span>
            </span>
          )}
          <span className="tabular text-[11px] text-faint">{wordCount.toLocaleString('vi-VN')} từ</span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {editText === null ? (
            <button
              type="button"
              disabled={draft.streaming || Boolean(draft.filePath)}
              onClick={() => setEditText(draft.content)}
              title="Sửa trực tiếp văn bản; lần nhắn tiếp theo AI sẽ sửa trên bản của bạn"
              className={pillBtn}
            >
              <PenLine className="h-3 w-3" />
              <span>Sửa trực tiếp</span>
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={commitEdit}
                className="press inline-flex h-7 items-center gap-1 rounded-md bg-brand px-2.5 text-[11.5px] font-medium text-white hover:opacity-90"
              >
                <Check className="h-3 w-3" />
                <span>Xong</span>
              </button>
              <button type="button" onClick={() => setEditText(null)} className={pillBtn}>
                <span>Hủy</span>
              </button>
            </>
          )}
          <button
            type="button"
            disabled={draft.streaming || editText !== null || !draft.content.trim() || review?.status === 'running'}
            onClick={() => setChoosingReview((v) => !v)}
            title="Nhiều tác nhân AI cùng rà văn bản và góp ý"
            className={pillBtn}
          >
            <ShieldCheck className="h-3 w-3" />
            <span>Thẩm định</span>
          </button>
          <button
            type="button"
            disabled={draft.streaming || versionCount === 0}
            onClick={() => setShowVersions((v) => !v)}
            title="Xem các bản trước, so sánh và quay lại"
            className={pillBtn}
          >
            <span>Phiên bản ({versionCount + 1})</span>
          </button>
          <button type="button" onClick={handleCopy} disabled={draft.streaming} className={pillBtn}>
            {copied ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
            <span>{copied ? 'Đã chép' : 'Sao chép'}</span>
          </button>
          <button
            type="button"
            disabled={draft.streaming || busy !== null}
            onClick={() => void run('export')}
            title="Chọn nơi lưu tệp Word"
            className={pillBtn}
          >
            {busy === 'export' ? <Loader2 className="h-3 w-3 animate-spin" /> : <Save className="h-3 w-3" />}
            <span>Lưu ở nơi khác…</span>
          </button>
          <button
            type="button"
            disabled={draft.streaming || busy !== null}
            onClick={() => void run('word')}
            title="Lưu vào thư mục Van-ban của dự án rồi mở bằng Microsoft Word để chỉnh sửa"
            className={pillBtn}
          >
            {busy === 'word' ? <Loader2 className="h-3 w-3 animate-spin" /> : <ExternalLink className="h-3 w-3" />}
            <span>Mở bằng Word</span>
          </button>
          <button
            type="button"
            disabled={draft.streaming || busy !== null || !draft.content.trim()}
            onClick={() => void run('save')}
            title="Lưu thành tệp Word (.docx) trong thư mục Van-ban của dự án"
            className="press inline-flex h-7 items-center gap-1 rounded-md bg-brand px-2.5 text-[11.5px] font-medium text-white hover:opacity-90 disabled:opacity-45"
          >
            {busy === 'save' ? <Loader2 className="h-3 w-3 animate-spin" /> : <FileDown className="h-3 w-3" />}
            <span>{savedPath ? 'Lưu lại Word' : 'Lưu Word'}</span>
          </button>
        </div>
      </div>

      {showVersions && (
        <DocVersionPanel
          conversationId={draft.conversationId}
          current={draft.content}
          onClose={() => setShowVersions(false)}
        />
      )}

      {choosingReview && (
        <ReviewModePicker
          buttonClass={pillBtn}
          onCancel={() => setChoosingReview(false)}
          onStart={(depth, incidents) => {
            setChoosingReview(false)
            void startReview(depth, incidents)
          }}
        />
      )}

      {review && <ReviewPanel run={review} />}

      {placeholders.length > 0 && editText === null && (
        <div className="shrink-0 border-b border-amber-300/50 bg-amber-50 px-3 py-2 text-[12px] text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">
          <div className="flex flex-wrap items-center gap-1.5">
            <PenLine className="h-3.5 w-3.5 shrink-0" />
            <span className="font-medium">Còn {placeholders.length} chỗ cần điền:</span>
            {placeholders.slice(0, 40).map((ph) => (
              <button
                key={ph.index}
                type="button"
                onClick={() => focusPlaceholder(ph.n)}
                className={`press rounded-md border px-1.5 py-0.5 text-[11.5px] ${
                  fillIdx === ph.n
                    ? 'border-amber-500 bg-amber-200/70 dark:bg-amber-500/30'
                    : 'border-amber-300 bg-white/70 hover:bg-amber-100 dark:border-amber-500/40 dark:bg-transparent'
                }`}
                title={`Chỗ ${ph.n + 1}: …${ph.before.slice(-60)} ${ph.text} ${ph.after.slice(0, 40)}… — bấm để nhảy tới và điền`}
              >
                {placeholderLabels[ph.n]}
              </button>
            ))}
            {placeholders.length > 40 && <span>+{placeholders.length - 40} chỗ nữa</span>}
          </div>
          {fillTarget && (
            <form
              className="mt-2 flex items-center gap-1.5"
              onSubmit={(e) => {
                e.preventDefault()
                applyFill()
              }}
            >
              <span className="shrink-0">
                Chỗ {fillTarget.n + 1}/{placeholders.length} “
                {fillTarget.text.length > 24 ? `${fillTarget.text.slice(0, 23)}…` : fillTarget.text}” thay bằng:
              </span>
              <input
                autoFocus
                value={fillValue}
                onChange={(e) => setFillValue(e.target.value)}
                className="h-7 min-w-0 flex-1 rounded-md border border-amber-300 bg-white px-2 text-[12.5px] text-ink outline-none focus:border-amber-500 dark:bg-canvas"
                placeholder="Nhập nội dung…"
              />
              <button
                type="submit"
                className="press h-7 shrink-0 rounded-md bg-amber-600 px-2.5 text-[11.5px] font-medium text-white hover:brightness-110"
              >
                Điền
              </button>
              {sameTextCount > 1 && !isAnonymousBlank(fillTarget.text) && (
                <button
                  type="button"
                  onClick={() => applyFill(true)}
                  title={`Điền cùng nội dung vào cả ${sameTextCount} chỗ “${fillTarget.text}”`}
                  className="press h-7 shrink-0 rounded-md border border-amber-500 px-2 text-[11.5px] hover:bg-amber-100 dark:hover:bg-amber-500/20"
                >
                  Điền cả {sameTextCount} chỗ
                </button>
              )}
              <button
                type="button"
                onClick={() => setFillIdx(null)}
                className="press h-7 shrink-0 rounded-md px-2 text-[11.5px] hover:bg-amber-100 dark:hover:bg-amber-500/20"
              >
                Hủy
              </button>
            </form>
          )}
        </div>
      )}

      {note && (
        <div className="shrink-0 break-all border-b border-line bg-sunken px-3 py-1.5 text-[11px] text-muted">
          {note}
        </div>
      )}

      {/* Trang văn bản kiểu A4 theo thể thức NĐ 30 */}
      <div
        ref={scrollRef}
        onScroll={handleScroll}
        className={`min-h-0 flex-1 overflow-y-auto px-4 py-4 ${isLight ? 'bg-sunken/60' : 'bg-canvas'}`}
      >
        {editText !== null ? (
          <textarea
            autoFocus
            value={editText}
            onChange={(e) => setEditText(e.target.value)}
            spellCheck={false}
            aria-label="Sửa trực tiếp văn bản"
            className="mx-auto block h-full min-h-[60vh] w-full max-w-[760px] resize-none rounded-md border border-line bg-surface p-4 font-mono text-[13px] leading-relaxed text-ink outline-none focus:border-brand"
          />
        ) : (
        <div
          ref={paperRef}
          onClick={handlePaperClick}
          className="egov-paper mx-auto min-h-full max-w-[760px] rounded-md border border-line shadow-xs"
        >
          <ReactMarkdown
            remarkPlugins={[remarkGfm]}
            urlTransform={markdownUrlTransform}
            components={paperComponents}
          >
            {content}
          </ReactMarkdown>
          {draft.streaming && (
            <span
              aria-hidden="true"
              className="ml-0.5 inline-block h-4 w-1.5 animate-pulse rounded-xs bg-brand align-middle"
            />
          )}
        </div>
        )}
      </div>
    </div>
  )
}
