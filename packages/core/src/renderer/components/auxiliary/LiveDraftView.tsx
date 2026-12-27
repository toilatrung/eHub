import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import ReactMarkdown, { type Components } from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { ChevronDown, ChevronLeft, ChevronRight, Loader2, X } from 'lucide-react'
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
import {
  ActionMenu,
  BarButton,
  BarMeta,
  IconButton,
  PaneBar,
  PaneNotice,
  PrimaryButton,
  popoverClass,
  useDismiss
} from '../ui/controls'

/** Vài từ đứng trước và sau chỗ cần điền, đủ để nhận ra vị trí trong văn bản. */
function PlaceholderContext({ occ }: { occ: PlaceholderOccurrence }): React.JSX.Element {
  const lead = occ.before.split(/\s+/).filter(Boolean).slice(-6).join(' ')
  const tail = occ.after.split(/\s+/).filter(Boolean).slice(0, 5).join(' ')
  return (
    <>
      {lead && `…${lead} `}
      <mark className="rounded-[2px] bg-mark px-0.5 text-ink">
        {occ.text.length > 32 ? `${occ.text.slice(0, 31)}…` : occ.text}
      </mark>
      {tail && ` ${tail}…`}
    </>
  )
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

export function LiveDraftView({ draft }: LiveDraftViewProps): React.JSX.Element {
  const { projects, activeProjectId, openFileInStudio, updateLiveDraftContent } = useAppStore()
  const activeProject = projects.find((p) => p.id === activeProjectId)

  const scrollRef = useRef<HTMLDivElement | null>(null)
  const stickToBottomRef = useRef(true)
    const [busy, setBusy] = useState<null | 'save' | 'word' | 'export'>(null)
  const [note, setNote] = useState<string | null>(null)
  const [savedPath, setSavedPath] = useState<string | null>(null)
  /** Chỗ cần điền đang chọn (theo thứ tự vị trí trong văn bản). */
  const [fillIdx, setFillIdx] = useState<number | null>(null)
  const paperRef = useRef<HTMLDivElement | null>(null)
  const [fillValue, setFillValue] = useState('')
  /** Sửa trực tiếp toàn văn (AI sẽ nhận bản này ở lượt gửi kế tiếp). */
  const [editText, setEditText] = useState<string | null>(null)
  /** Danh sách mọi chỗ cần điền đang mở. */
  const [showBlanks, setShowBlanks] = useState(false)
  const blanksRef = useDismiss(showBlanks, () => setShowBlanks(false))
  const [showVersions, setShowVersions] = useState(false)
  const versionCount = useAppStore(
    (st) => st.conversations.find((c) => c.id === draft.conversationId)?.docVersions?.length ?? 0
  )
  const restoreReview = useReviewStore((s) => s.restore)
  const setAuxTab = useAppStore((s) => s.setAuxTab)

  const content = useMemo(() => normalizeDraftMarkdown(draft.content), [draft.content])
  const placeholders = useMemo(
    () => (draft.streaming ? [] : listPlaceholderOccurrences(content)),
    [content, draft.streaming]
  )
  const fillTarget = fillIdx !== null ? (placeholders[fillIdx] ?? null) : null
  const sameTextCount = fillTarget
    ? placeholders.filter((o) => o.text === fillTarget.text).length
    : 0
  const wordCount = countVietnameseWords(markdownToPlainText(content))

  useEffect(() => {
    setSavedPath(null)
    setNote(null)
    setFillIdx(null)
    setEditText(null)
    setShowBlanks(false)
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
    setNote('Đã chép văn bản.')
    setTimeout(() => setNote((n) => (n === 'Đã chép văn bản.' ? null : n)), 1800)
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
    setShowBlanks(false)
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

  const empty = !draft.content.trim()
  const step = (delta: number): void => {
    if (fillIdx === null || placeholders.length === 0) return
    focusPlaceholder((fillIdx + delta + placeholders.length) % placeholders.length)
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {editText !== null ? (
        <PaneBar label="Đang sửa văn bản">
          <BarMeta>Đang sửa trực tiếp. Lần nhắn sau AI sẽ sửa trên bản này.</BarMeta>
          <span className="flex-1" />
          <BarButton onClick={() => setEditText(null)}>Hủy</BarButton>
          <PrimaryButton onClick={commitEdit}>Xong</PrimaryButton>
        </PaneBar>
      ) : (
        <PaneBar label="Công cụ văn bản">
          {versionCount > 0 && !draft.streaming && (
            <BarButton
              aria-expanded={showVersions}
              onClick={() => setShowVersions((v) => !v)}
              title="Xem các bản trước, so sánh và quay lại"
              className="-ml-2.5"
            >
              Bản {versionCount + 1}
              <ChevronDown className="h-4 w-4" />
            </BarButton>
          )}
          {draft.streaming ? (
            <BarMeta className="flex items-center gap-2">
              <Loader2 className="h-4 w-4 shrink-0 animate-spin text-brand" />
              Đang soạn, {wordCount.toLocaleString('vi-VN')} từ
            </BarMeta>
          ) : (
            <BarMeta className="@max-[420px]:hidden">
              {wordCount.toLocaleString('vi-VN')} từ{draft.edited ? ', đã sửa tay' : ''}
            </BarMeta>
          )}
          <span className="flex-1" />
          <BarButton
            disabled={draft.streaming || Boolean(draft.filePath)}
            onClick={() => setEditText(draft.content)}
            title="Sửa trực tiếp văn bản; lần nhắn tiếp theo AI sẽ sửa trên bản của bạn"
          >
            Sửa
          </BarButton>
          <BarButton
            disabled={draft.streaming || empty}
            onClick={() => setAuxTab('review')}
            title="Nhiều tác nhân AI cùng rà văn bản và góp ý"
          >
            Thẩm định
          </BarButton>
          <div className="ml-1 flex shrink-0">
            <PrimaryButton
              disabled={draft.streaming || busy !== null || empty}
              onClick={() => void run('save')}
              title="Lưu thành tệp Word (.docx) trong thư mục Van-ban của dự án"
              className="rounded-r-none"
            >
              {busy !== null && <Loader2 className="h-4 w-4 animate-spin" />}
              {savedPath ? 'Lưu lại' : 'Lưu Word'}
            </PrimaryButton>
            <ActionMenu
              split
              label="Cách lưu khác"
              disabled={draft.streaming || busy !== null}
              items={[
                {
                  label: 'Lưu và mở bằng Word',
                  hint: 'Lưu vào thư mục Van-ban của dự án rồi mở bằng Microsoft Word để chỉnh sửa',
                  disabled: empty,
                  onSelect: () => void run('word')
                },
                { label: 'Lưu ở nơi khác…', disabled: empty, onSelect: () => void run('export') },
                { label: 'Sao chép văn bản', disabled: empty, onSelect: handleCopy }
              ]}
            />
          </div>
        </PaneBar>
      )}

      {note && (
        <PaneNotice>
          <span className="min-w-0 flex-1 break-words">{note}</span>
          <button
            type="button"
            aria-label="Ẩn thông báo"
            onClick={() => setNote(null)}
            className="shrink-0 rounded-[4px] hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </PaneNotice>
      )}

      {showVersions && editText === null && (
        <DocVersionPanel
          conversationId={draft.conversationId}
          current={draft.content}
          onClose={() => setShowVersions(false)}
        />
      )}

      {/* Trang văn bản kiểu A4 theo thể thức NĐ 30 */}
      <div
        ref={scrollRef}
        onScroll={handleScroll}
        className="min-h-0 flex-1 overflow-y-auto bg-sunken px-4 py-5"
      >
        {editText !== null ? (
          <textarea
            autoFocus
            value={editText}
            onChange={(e) => setEditText(e.target.value)}
            spellCheck={false}
            aria-label="Sửa trực tiếp văn bản"
            className="mx-auto block h-full min-h-[60vh] w-full max-w-[760px] resize-none rounded-[3px] border border-line-strong bg-surface p-6 font-mono text-[13px] leading-relaxed text-ink outline-none focus-visible:border-brand"
          />
        ) : (
        <div
          ref={paperRef}
          onClick={handlePaperClick}
          className="egov-paper mx-auto min-h-full max-w-[760px] rounded-[2px] shadow-card"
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
              className="ml-0.5 inline-block h-4 w-0.5 bg-brand align-middle"
            />
          )}
        </div>
        )}
      </div>

      {/* Việc còn lại trên văn bản: đi lần lượt qua từng chỗ cần điền. */}
      {placeholders.length > 0 && editText === null && (
        <div ref={blanksRef} className="relative shrink-0 border-t border-line bg-surface px-3 py-2 text-[13px]">
          {showBlanks && (
            <div
              role="listbox"
              aria-label="Các chỗ cần điền"
              className={`${popoverClass} inset-x-3 bottom-full mb-1 max-h-72 overflow-y-auto p-1`}
            >
              {placeholders.map((ph) => (
                <button
                  key={ph.index}
                  type="button"
                  role="option"
                  aria-selected={fillIdx === ph.n}
                  onClick={() => focusPlaceholder(ph.n)}
                  className={`flex w-full items-baseline gap-2 rounded-[4px] px-2 py-1.5 text-left hover:bg-sunken focus-visible:bg-sunken ${
                    fillIdx === ph.n ? 'bg-sunken' : ''
                  }`}
                >
                  <span className="tabular w-6 shrink-0 text-right text-[12px] text-muted">{ph.n + 1}</span>
                  <span className="min-w-0 truncate text-muted">
                    <PlaceholderContext occ={ph} />
                  </span>
                </button>
              ))}
            </div>
          )}

          <div className="flex h-8 items-center gap-1">
            {fillTarget ? (
              <>
                <IconButton label="Chỗ trước" onClick={() => step(-1)} className="-ml-2">
                  <ChevronLeft className="h-4 w-4" />
                </IconButton>
                <button
                  type="button"
                  data-popover-trigger
                  aria-expanded={showBlanks}
                  onClick={() => setShowBlanks((v) => !v)}
                  title="Xem tất cả chỗ cần điền"
                  className="tabular shrink-0 rounded-[4px] px-1 text-ink hover:bg-sunken"
                >
                  {fillTarget.n + 1}/{placeholders.length}
                </button>
                <IconButton label="Chỗ sau" onClick={() => step(1)}>
                  <ChevronRight className="h-4 w-4" />
                </IconButton>
                <span className="min-w-0 flex-1 truncate text-muted">
                  <PlaceholderContext occ={fillTarget} />
                </span>
                <IconButton label="Thôi điền" onClick={() => setFillIdx(null)} className="-mr-2">
                  <X className="h-4 w-4" />
                </IconButton>
              </>
            ) : (
              <>
                <span className="min-w-0 flex-1 truncate text-ink">
                  Còn <mark className="tabular rounded-[2px] bg-mark px-1 text-ink">{placeholders.length}</mark> chỗ cần điền
                </span>
                <BarButton data-popover-trigger aria-expanded={showBlanks} onClick={() => setShowBlanks((v) => !v)}>
                  Xem danh sách
                </BarButton>
                <BarButton onClick={() => focusPlaceholder(0)} className="bg-sunken text-ink">
                  Điền lần lượt
                </BarButton>
              </>
            )}
          </div>

          {fillTarget && (
            <form
              className="mt-2 flex items-center gap-1"
              onSubmit={(e) => {
                e.preventDefault()
                applyFill()
              }}
            >
              <input
                key={fillTarget.index}
                autoFocus
                value={fillValue}
                onChange={(e) => setFillValue(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') setFillIdx(null)
                }}
                aria-label={`Nội dung thay cho ${fillTarget.text}`}
                className="pane-input min-w-0 flex-1"
              />
              {sameTextCount > 1 && !isAnonymousBlank(fillTarget.text) && (
                <BarButton
                  disabled={!fillValue.trim()}
                  onClick={() => applyFill(true)}
                  title={`Điền cùng nội dung vào cả ${sameTextCount} chỗ “${fillTarget.text}”`}
                >
                  Điền cả {sameTextCount} chỗ
                </BarButton>
              )}
              <BarButton type="submit" disabled={!fillValue.trim()} className="bg-sunken text-ink">
                Điền
              </BarButton>
            </form>
          )}
        </div>
      )}
    </div>
  )
}
