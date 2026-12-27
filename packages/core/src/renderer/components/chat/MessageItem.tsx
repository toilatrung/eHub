import edition from '@ehub/edition'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { Paperclip, AlertCircle, Loader2, Bookmark, FileText, FileSpreadsheet, RotateCcw, Globe } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { EditionMark as EgovMark } from '../brand/EditionMark'
import type { ChatMessage } from '@ehub/shared/types'
import { useAppStore } from '../../stores/useAppStore'
import {
  extractLocalFilesFromMarkdown,
  resolveLocalFileHref
} from '../../utils/fileLinks'
import { ToolTimeline } from './ToolCallCard'
import { classifyImageSrc, markdownUrlTransform } from '../../utils/markdownSafety'
import { extractLegalReferences, vbplSearchUrl } from '../../utils/legalRefs'
import { SourceChips } from './SourceChips'
import { isDeniedEditNote } from '../../utils/editPermission'
import { splitDocBlocks, type MessageSegment } from '@ehub/shared/docBlocks'
import {
  LIVE_DRAFT_TAB_ID,
  deriveLiveDraftTitle,
  looksLikeDocumentDraft,
  requestPlaceholderFocus
} from '../../utils/liveDraft'
import { scanPlaceholders } from '@ehub/shared/draftMarkdown'
import { breakAwareComponents } from '../../utils/markdownBreaks'
import { DocumentCard } from './DocumentCard'
import { parsePlanBlock, stripPlanBlock } from '@ehub/shared/docPlan'
import type { Components } from 'react-markdown'

const actionBtn =
  'press flex items-center gap-1 rounded-md px-2 py-1 text-[12px] text-faint hover:bg-sunken hover:text-ink disabled:pointer-events-none disabled:opacity-40'

interface MessageItemProps {
  message: ChatMessage
  isLight: boolean
  /** Last message of the conversation — gets "Tạo lại" / "Thử lại" */
  isLast?: boolean
  /** Khung xin phép sửa tệp, khi lượt này bị chặn ghi tệp. */
  editPermission?: ReactNode
}

export function MessageItem({ message, isLight, isLast = false, editPermission }: MessageItemProps): React.JSX.Element {
  const { t } = useTranslation()
  const openFileInStudio = useAppStore((s) => s.openFileInStudio)
  const activeProject = useAppStore((s) =>
    s.projects.find((p) => p.id === s.activeProjectId)
  )
  const [copied, setCopied] = useState(false)
  const regenerateMessage = useAppStore((s) => s.regenerateMessage)
  const editAndResend = useAppStore((s) => s.editAndResend)
  const convBusy = useAppStore((s) =>
    s.activeConversationId ? Boolean(s.streamingConversationIds[s.activeConversationId]) : false
  )
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(message.content)
  const editRef = useRef<HTMLTextAreaElement>(null)
  const [streamElapsedSec, setStreamElapsedSec] = useState(0)
  const activeConversationId = useAppStore((s) => s.activeConversationId)
  // Lượt sửa từng chỗ (egov-edit) đang chạy: thẻ văn bản hiển thị bản đang được áp sửa.
  const editingDraft = useAppStore((s) => {
    const d = s.activeConversationId ? s.draftsByConversation[s.activeConversationId] : undefined
    return d && d.messageId === message.id ? d : undefined
  })
  const hasSkillContext = Boolean(message.activeSkill)

  useEffect(() => {
    if (message.role !== 'assistant' || message.status !== 'streaming') {
      setStreamElapsedSec(0)
      return
    }
    const base = message.createdAt || Date.now()
    const update = (): void => {
      setStreamElapsedSec(Math.max(0, Math.floor((Date.now() - base) / 1000)))
    }
    update()
    const timer = window.setInterval(update, 1000)
    return () => window.clearInterval(timer)
  }, [message.role, message.status, message.createdAt])

  useEffect(() => {
    if (!editing) return
    const el = editRef.current
    if (!el) return
    el.focus()
    el.setSelectionRange(el.value.length, el.value.length)
  }, [editing])

  const legalRefs = useMemo(() => {
    if (message.role !== 'assistant' || message.status === 'streaming' || !message.content) return []
    return extractLegalReferences(message.content)
  }, [message.role, message.status, message.content])

  /**
   * Văn bản trong khối egov-doc hiện thành thẻ (toàn văn nằm ở tab Tài liệu). Câu trả lời cũ
   * không có khối nhưng là văn bản hành chính thì cũng thu gọn thành thẻ.
   */
  /** Câu trả lời lập kế hoạch: khối JSON egov-plan được thay bằng thẻ "Đã lập kế hoạch". */
  const planInfo = useMemo(() => {
    if (message.role !== 'assistant' || !message.content) return null
    const stripped = stripPlanBlock(message.content)
    if (!stripped.hasPlan) return null
    return { text: stripped.text, closed: stripped.closed, parsed: parsePlanBlock(message.content) }
  }, [message.role, message.content])

  const segments = useMemo<MessageSegment[]>(() => {
    if (message.role !== 'assistant' || !message.content) return []
    const content = planInfo ? planInfo.text : message.content
    if (!content.trim()) return []
    const segs = splitDocBlocks(content)
    if (segs.some((sg) => sg.type === 'doc')) return segs
    if (!planInfo && looksLikeDocumentDraft(content, hasSkillContext)) {
      return [
        {
          type: 'doc',
          index: -1,
          title: deriveLiveDraftTitle(message.content),
          body: message.content,
          closed: message.status !== 'streaming'
        }
      ]
    }
    return segs
  }, [message.role, message.content, message.status, hasSkillContext, planInfo])

  const cancelEdit = (): void => {
    setEditing(false)
    setDraft(message.content)
  }

  const submitEdit = (): void => {
    const text = draft.trim()
    if (!text || convBusy) return
    setEditing(false)
    // Same text still re-runs the turn: "Gửi lại" doubles as a retry.
    void editAndResend(message.id, text)
  }

  const linkedFiles = useMemo(() => {
    if (message.role !== 'assistant' || message.status === 'streaming' || !message.content) return []
    return extractLocalFilesFromMarkdown(message.content, activeProject?.path)
  }, [message.role, message.status, message.content, activeProject?.path])

  const handleCopy = (): void => {
    void navigator.clipboard.writeText(message.content)
    setCopied(true)
    setTimeout(() => setCopied(false), 1800)
  }

  if (message.role === 'user') {
    return (
      <div className="flex justify-end">
        <div className={`${editing ? 'w-full' : ''} max-w-[82%] space-y-1.5`}>
          {(message.activeSkill || (message.attachments && message.attachments.length > 0)) && (
            <div className="flex flex-wrap justify-end gap-1.5">
              {message.activeSkill && (
                <span
                  className={"inline-flex items-center gap-1 text-[12px] text-muted"}
                >
                  <Bookmark className="h-3 w-3" />
                  {message.activeSkill.code ? `[${message.activeSkill.code}] ` : ''}
                  {message.activeSkill.title}
                </span>
              )}
              {message.attachments?.map((att) => (
                <button
                  key={att.path}
                  onClick={() => att.type !== 'folder' && void openFileInStudio(att.path)}
                  className={"press inline-flex items-center gap-1 rounded-[4px] bg-sunken px-2 py-0.5 text-[12px] text-muted hover:text-ink"}
                  title={`Bấm để mở trong Tài liệu: ${att.path}`}
                >
                  <Paperclip className="h-3.5 w-3.5" />
                  <span className="max-w-[180px] truncate">{att.name}</span>
                </button>
              ))}
            </div>
          )}

          <div className="group flex items-start justify-end gap-2.5">
            {editing ? (
              <div className="w-full rounded-lg border border-line-strong bg-surface p-2 focus-within:border-brand/45 focus-within:shadow-[0_0_0_3px_var(--egov-brand-soft)]">
                <textarea
                  ref={editRef}
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') {
                      e.preventDefault()
                      cancelEdit()
                    } else if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault()
                      submitEdit()
                    }
                  }}
                  rows={Math.min(10, Math.max(2, draft.split('\n').length))}
                  aria-label="Sửa yêu cầu"
                  className="block w-full resize-none bg-transparent px-2 py-1 text-[14px] leading-relaxed text-ink outline-none"
                />
                <div className="flex items-center gap-1.5 border-t border-line px-1 pt-2">
                  <span className="min-w-0 flex-1 px-1 text-[12px] leading-snug text-faint">
                    {convBusy
                      ? 'Đang có câu trả lời chạy dở. Hãy dừng hoặc chờ xong rồi gửi lại.'
                      : 'Các tin nhắn phía sau sẽ được thay bằng câu trả lời mới.'}
                  </span>
                  <button
                    onClick={cancelEdit}
                    className="press h-8 shrink-0 whitespace-nowrap rounded-md px-3 text-[13px] text-muted hover:bg-sunken hover:text-ink"
                  >
                    Hủy
                  </button>
                  <button
                    onClick={submitEdit}
                    disabled={!draft.trim() || convBusy}
                    className="press h-8 shrink-0 whitespace-nowrap rounded-md bg-brand-fill px-3.5 text-[13px] font-medium text-white hover:bg-brand-fill-hover disabled:bg-sunken disabled:text-faint"
                  >
                    Gửi lại
                  </button>
                </div>
              </div>
            ) : (
              <>
                <button
                  onClick={() => {
                    setDraft(message.content)
                    setEditing(true)
                  }}
                  disabled={convBusy}
                  title="Sửa yêu cầu và gửi lại"
                  className={`${actionBtn} mt-1.5 opacity-0 focus-visible:opacity-100 group-hover:opacity-100`}
                >
                  <span>Sửa</span>
                </button>
                <div className="max-w-[85%] rounded-lg bg-sunken px-4 py-2.5 text-[14px] leading-relaxed text-ink">
                  <div className="whitespace-pre-wrap break-words">{message.content}</div>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    )
  }

  const isStreaming = message.status === 'streaming'
  const markdownComponents: Components = {
    ...breakAwareComponents,
    ...({
                img: ({ src, alt }) => {
                  const cls = classifyImageSrc(typeof src === 'string' ? src : '')
                  if (cls.kind === 'local') {
                    return (
                      <img
                        src={cls.src}
                        alt={alt ?? ''}
                        loading="lazy"
                        className="my-2 max-h-[420px] max-w-full rounded-lg border border-line"
                      />
                    )
                  }
                  if (cls.kind === 'remote') {
                    return (
                      <a
                        href={cls.url}
                        onClick={(e) => {
                          e.preventDefault()
                          void window.googleAI.openExternalUrl(cls.url)
                        }}
                        title={`Ảnh không tự tải để tránh lộ dữ liệu. Bấm để mở bằng trình duyệt: ${cls.url}`}
                        className="inline-flex items-center gap-1 rounded-md border border-line bg-sunken px-1.5 py-px text-[13px] text-muted no-underline hover:text-ink"
                      >
                        <Globe className="h-3 w-3 shrink-0" />
                        <span>
                          Ảnh từ Internet: {cls.host}
                          {alt ? ` — ${alt}` : ''}
                        </span>
                      </a>
                    )
                  }
                  return (
                    <span className="text-[13px] text-faint">[Ảnh bị chặn{alt ? `: ${alt}` : ''}]</span>
                  )
                },
                code: ({ className, children, ...props }) => {
                  const text = typeof children === 'string' ? children : String(children ?? '')
                  const ph = !className && !text.includes('\n') ? scanPlaceholders(text) : []
                  // Chip chỗ cần điền ("[…]") trong lời trao đổi: bấm để nhảy tới chỗ đó trên tab Tài liệu.
                  if (ph.length === 1 && ph[0].index === 0 && ph[0].text === text.trim()) {
                    return (
                      <button
                        type="button"
                        onClick={() => {
                          useAppStore.setState({ auxOpen: true, auxTab: 'doc', activeDocPath: LIVE_DRAFT_TAB_ID })
                          // Đợi tab Tài liệu hiện ra rồi mới yêu cầu nhảy tới chỗ cần điền.
                          setTimeout(() => requestPlaceholderFocus(text.trim()), 120)
                        }}
                        title="Bấm để nhảy tới chỗ cần điền trong văn bản"
                        className="inline rounded-[2px] bg-mark px-0.5 text-ink hover:underline"
                      >
                        {text}
                      </button>
                    )
                  }
                  return (
                    <code className={className} {...props}>
                      {children}
                    </code>
                  )
                },
                a: ({ href, children, ...props }) => {
                  const localPath = href
                    ? resolveLocalFileHref(href, activeProject?.path)
                    : null
                  if (localPath) {
                    return (
                      <a
                        href={href}
                        onClick={(e) => {
                          e.preventDefault()
                          void openFileInStudio(localPath)
                        }}
                        title={`Mở trong Tài liệu: ${localPath}`}
                        className="cursor-pointer font-medium"
                        {...props}
                      >
                        {children}
                      </a>
                    )
                  }
                  return (
                    <a href={href} target="_blank" rel="noreferrer" {...props}>
                      {children}
                    </a>
                  )
                }
              })
  }
  const hasTools = Boolean(message.toolCalls && message.toolCalls.length > 0)
  const hasContent = message.content.trim().length > 0
  const activeTool = message.toolCalls?.find((tc) => tc.state === 'ACTIVE')
  const activeToolLabel = activeTool
    ? t(`tools.${activeTool.toolName}`, { defaultValue: activeTool.toolName })
    : ''
  const streamingStatusText = hasContent
    ? 'Đang soạn thảo nội dung…'
    : activeTool
      ? `Đang chuẩn bị: ${activeToolLabel}`
      : hasTools
        ? 'Đang tổng hợp để bắt đầu soạn…'
        : t('chat.thinking')

  return (
    <div className="flex flex-col gap-2.5">
      {/* Header: mark, name and status share one baseline row */}
      <div className="flex h-7 items-center gap-2.5">
        <EgovMark size={26} />
        <span className="font-brand text-[14px] font-semibold text-ink">{edition.productName}</span>
        {isStreaming && (
          <span className="inline-flex items-center gap-1.5 text-[13px] text-muted">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-brand" />
            <span>{streamingStatusText}</span>
            {streamElapsedSec > 0 && (
              <span className="tabular text-[12px] text-faint">{streamElapsedSec} giây</span>
            )}
          </span>
        )}
        {!isStreaming && message.thinkingSeconds !== undefined && message.thinkingSeconds > 0.2 && (
          <span className="tabular inline-flex items-center gap-1.5 text-[13px] text-faint">
            <span>{t('chat.thoughtFor', { seconds: message.thinkingSeconds.toFixed(1) })}</span>
          </span>
        )}
      </div>

      {/* Body lines up with the name, not the mark */}
      <div className="min-w-0 space-y-3 pl-9">
        {hasTools && <ToolTimeline toolCalls={message.toolCalls!} isStreaming={isStreaming} />}

        {message.statusNote && !(editPermission && isDeniedEditNote(message.statusNote)) && (
          <div
            role="status"
            className="flex items-start gap-2 rounded-lg border border-line-strong bg-sunken px-3 py-2 text-[13px] text-warn"
          >
            <AlertCircle className="mt-px h-3.5 w-3.5 shrink-0" />
            <span>{message.statusNote}</span>
          </div>
        )}

        {planInfo && (
          <button
            type="button"
            onClick={() => useAppStore.setState({ auxOpen: true, auxTab: 'plan' })}
            className="press flex w-full items-center gap-3 rounded-lg border border-line-strong bg-surface px-4 py-3 text-left hover:bg-sunken"
          >
            {!planInfo.closed && <Loader2 className="h-4 w-4 shrink-0 animate-spin text-brand" />}
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[15px] font-medium text-ink">
                {planInfo.parsed?.name ?? 'Kế hoạch soạn văn bản'}
              </span>
              <span className="block text-[12px] text-faint">
                {planInfo.closed
                  ? `Đã lập danh sách ${planInfo.parsed?.steps.length ?? 0} văn bản. Mở tab Kế hoạch để kiểm tra và soạn`
                  : 'Đang lập danh sách văn bản…'}
              </span>
            </span>
          </button>
        )}

        {/* Nội dung trả lời: lời trao đổi + thẻ văn bản */}
        {segments.map((seg, i) =>
          seg.type === 'doc' && seg.edit && !isStreaming ? (
            <div key={`edit-${i}`} className="text-[13px] text-muted">
              Lượt sửa bị dừng giữa chừng, văn bản chưa thay đổi.
            </div>
          ) : seg.type === 'doc' && seg.edit ? (
            <DocumentCard
              key={`edit-${i}`}
              conversationId={activeConversationId ?? ''}
              messageId={message.id}
              title={editingDraft?.title || 'Văn bản'}
              body={editingDraft?.content ?? ''}
              streaming={isStreaming}
              editing
            />
          ) : seg.type === 'doc' ? (
            <DocumentCard
              key={`doc-${i}`}
              conversationId={activeConversationId ?? ''}
              messageId={message.id}
              docIndex={seg.index >= 0 ? seg.index : undefined}
              title={seg.title || deriveLiveDraftTitle(seg.body)}
              body={seg.body}
              streaming={isStreaming && !seg.closed}
            />
          ) : (
            <div key={`txt-${i}`} className="markdown-body text-[14.5px] text-ink">
              <ReactMarkdown
                remarkPlugins={[remarkGfm]}
                urlTransform={markdownUrlTransform}
                components={markdownComponents}
              >
                {seg.text}
              </ReactMarkdown>
            </div>
          )
        )}

        {/* Quick Open File Buttons for any local files referenced in the AI response */}
        {!isStreaming && linkedFiles.length > 0 && (
          <div className="flex flex-wrap gap-1.5 pt-1">
            {linkedFiles.map((f) => {
              const lower = f.path.toLowerCase()
              const isExcel =
                lower.endsWith('.xlsx') || lower.endsWith('.xls') || lower.endsWith('.csv')
              return (
                <button
                  key={f.path}
                  onClick={() => void openFileInStudio(f.path)}
                  title={`Mở trực tiếp trong Tài liệu: ${f.path}`}
                  className="press inline-flex h-8 items-center gap-1.5 rounded-md border border-line-strong px-2.5 text-[13px] text-ink hover:bg-sunken"
                >
                  {isExcel ? (
                    <FileSpreadsheet className="h-4 w-4 shrink-0 text-muted" />
                  ) : (
                    <FileText className="h-4 w-4 shrink-0 text-muted" />
                  )}
                  <span className="max-w-[240px] truncate">Mở {f.label}</span>
                </button>
              )
            })}
          </div>
        )}

        {/* Legal documents cited in the answer — detection only, no validity claim */}
        {legalRefs.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
            <span className="mr-0.5 inline-flex items-center gap-1 text-[12px] text-faint">
              Văn bản được viện dẫn
            </span>
            {legalRefs.map((ref) => (
              <button
                key={ref.number}
                onClick={() => void window.googleAI.openExternalUrl(vbplSearchUrl(ref))}
                title={`Tra cứu "${ref.number}" trên vbpl.vn (Cơ sở dữ liệu quốc gia về văn bản pháp luật)`}
                className="press inline-flex h-6 items-center rounded-md border border-line px-2 text-[12px] text-muted hover:border-line-strong hover:bg-sunken hover:text-ink"
              >
                {ref.label}
              </button>
            ))}
          </div>
        )}

        {message.role === 'assistant' && message.status !== 'streaming' && (
          <SourceChips toolCalls={message.toolCalls} content={message.content} />
        )}

        {/* Error Box */}
        {message.status === 'error' && message.error && (
          <div className="flex items-start gap-2 rounded-lg border border-line-strong bg-danger-soft px-3.5 py-2.5 text-[13px] text-danger">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-danger" />
            <div className="min-w-0 flex-1 whitespace-pre-wrap break-words">{message.error}</div>
            {isLast && (
              <button
                onClick={() => void regenerateMessage(message.id)}
                disabled={convBusy}
                className="press flex shrink-0 items-center gap-1 rounded-md border border-line-strong px-2 py-0.5 text-[12px] font-medium hover:bg-danger-soft disabled:opacity-40"
              >
                <RotateCcw className="h-3 w-3" />
                <span>Thử lại</span>
              </button>
            )}
          </div>
        )}

        {/* Aborted notice */}
        {message.status === 'aborted' && (
          <div className="text-[13px] text-muted">{t('chat.aborted')}</div>
        )}

        {editPermission}

        {/* Footer Actions & Token Usage */}
        {!isStreaming && (message.content || (isLast && message.status === 'aborted')) && (
          <div className="flex items-center gap-1 pt-1 text-[12px] text-faint">
            {message.content && (
              <button onClick={handleCopy} className={actionBtn}>
                {copied ? (
                  <>
                    <span className="text-ok">{t('chat.copied')}</span>
                  </>
                ) : (
                  <>
                    <span>{t('chat.copy')}</span>
                  </>
                )}
              </button>
            )}

            {isLast && message.status !== 'error' && (
              <button
                onClick={() => void regenerateMessage(message.id)}
                disabled={convBusy}
                title="Tạo lại câu trả lời này"
                className={actionBtn}
              >
                <span>Tạo lại</span>
              </button>
            )}

            {message.usage && message.usage.totalTokens > 0 && (
              <span className="tabular ml-2">
                {message.usage.totalTokens.toLocaleString('vi-VN')} token
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
