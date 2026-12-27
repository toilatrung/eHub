import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createUniver, LocaleType, mergeLocales, CommandType } from '@univerjs/presets'
import { UniverSheetsCorePreset } from '@univerjs/preset-sheets-core'
import sheetsCoreViVN from '@univerjs/preset-sheets-core/locales/vi-VN'
import '@univerjs/preset-sheets-core/lib/index.css'
import type { OpenedDocument, WorkbookModel } from '@ehub/shared/types'
import { useAppStore } from '../../stores/useAppStore'
import { ActionMenu, BarButton, BarMeta, PaneBar, PaneNotice, PrimaryButton } from '../ui/controls'
import { pathKey, useOfficeStore } from '../../stores/useOfficeStore'
import { applyBefore, modelToUniver, univerToModel, type Highlight } from '../../utils/univerWorkbook'

interface Props {
  doc: OpenedDocument
  workbook: WorkbookModel
  isLight: boolean
}

type UniverHandle = ReturnType<typeof createUniver>

/**
 * Trình bảng tính dựa trên Univer (mã mở Apache-2.0):
 * công thức tính trực tiếp, định dạng số, gộp ô, nhiều sheet. Ô AI vừa sửa được tô vàng kim,
 * cán bộ chọn Giữ tất cả hoặc Hoàn tác.
 */
export function UniverSheetEditor({ doc, workbook, isLight }: Props): React.JSX.Element {
  const { refreshActiveDoc, sendFileToChatComposer } = useAppStore()
  const pending = useOfficeStore((s) => s.pending[pathKey(doc.path)])
  const clearPending = useOfficeStore((s) => s.clear)

  const hostRef = useRef<HTMLDivElement | null>(null)
  const univerRef = useRef<UniverHandle | null>(null)
  /** mtime do chính trình soạn thảo vừa lưu — không dựng lại khi tệp đổi vì lần lưu này. */
  const ownSaveMtime = useRef<number | null>(null)
  /** Dữ liệu dùng để dựng lại (sau Giữ/Hoàn tác) thay cho dữ liệu tệp. */
  const overrideModel = useRef<WorkbookModel | null>(null)

  const [dirty, setDirty] = useState(false)
  const [saving, setSaving] = useState(false)
  const [savedToast, setSavedToast] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [buildKey, setBuildKey] = useState(0)

  const highlights: Highlight[] = useMemo(
    () => (pending ?? []).map((p) => ({ sheet: p.sheet, refs: p.refs })),
    [pending]
  )
  const changedCount = useMemo(() => (pending ?? []).reduce((n, p) => n + p.refs.length, 0), [pending])

  // Dữ liệu mới nhất để hàm dựng đọc (không đưa vào deps để tự lưu không gây dựng lại).
  const latest = useRef({ workbook, highlights })
  latest.current = { workbook, highlights }

  // Tệp đổi trên đĩa do nơi khác ghi (AI, Excel) → dựng lại; do chính mình lưu → bỏ qua.
  const seenMtime = useRef(doc.mtimeMs)
  useEffect(() => {
    if (doc.mtimeMs === seenMtime.current) return
    seenMtime.current = doc.mtimeMs
    if (ownSaveMtime.current === doc.mtimeMs) return
    setBuildKey((k) => k + 1)
  }, [doc.mtimeMs])

  // Dựng (lại) Univer khi đổi tệp, tệp đổi do nơi khác ghi, hoặc khi Giữ/Hoàn tác.
  useEffect(() => {
    const { workbook, highlights } = latest.current
    const host = hostRef.current
    if (!host) return
    const mount = document.createElement('div')
    mount.style.width = '100%'
    mount.style.height = '100%'
    host.appendChild(mount)

    let handle: UniverHandle | null = null
    let disposeListener: { dispose: () => void } | null = null
    try {
      handle = createUniver({
        locale: LocaleType.VI_VN,
        locales: { [LocaleType.VI_VN]: mergeLocales(sheetsCoreViVN) },
        presets: [
          UniverSheetsCorePreset({
            container: mount,
            header: true,
            toolbar: true,
            footer: { sheetBar: true, statisticBar: true, menus: false, zoomSlider: true }
          })
        ]
      })
      const source = overrideModel.current ?? workbook
      overrideModel.current = null
      const fwb = handle.univerAPI.createWorkbook(
        modelToUniver(source, { id: `egov-${pathKey(doc.path)}-${Date.now()}`, name: doc.name, highlights })
      )
      try {
        handle.univerAPI.toggleDarkMode(!isLight)
      } catch {
        // Bản Univer cũ không có chế độ tối — bỏ qua.
      }
      disposeListener = fwb.onCommandExecuted((cmd) => {
        if (cmd.type === CommandType.MUTATION) setDirty(true)
      })
      univerRef.current = handle
      setError(null)
      setDirty(false)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    }

    return () => {
      disposeListener?.dispose()
      try {
        handle?.univer.dispose()
      } catch {
        // ignore
      }
      if (univerRef.current === handle) univerRef.current = null
      mount.remove()
    }
  }, [doc.path, doc.name, buildKey, isLight])

  const snapshot = useCallback((): WorkbookModel | null => {
    const fwb = univerRef.current?.univerAPI.getActiveWorkbook()
    if (!fwb) return null
    return univerToModel(fwb.save())
  }, [])

  const persist = useCallback(
    async (model: WorkbookModel): Promise<void> => {
      setSaving(true)
      try {
        const res = await window.googleAI.saveWorkbook(doc.path, model)
        ownSaveMtime.current = res.mtimeMs
        setDirty(false)
        setSavedToast(true)
        setTimeout(() => setSavedToast(false), 1800)
        await refreshActiveDoc()
      } catch (err) {
        setError(`Không lưu được: ${err instanceof Error ? err.message : String(err)}`)
      } finally {
        setSaving(false)
      }
    },
    [doc.path, refreshActiveDoc]
  )

  const handleSave = useCallback(async (): Promise<void> => {
    const model = snapshot()
    if (model) await persist(model)
  }, [persist, snapshot])

  const handleKeepAll = (): void => {
    // Bỏ tô sáng, giữ nguyên mọi chỉnh sửa đang có trên màn hình.
    const wasDirty = dirty
    overrideModel.current = snapshot()
    clearPending(doc.path)
    latest.current = { ...latest.current, highlights: [] }
    setBuildKey((k) => k + 1)
    if (wasDirty) setTimeout(() => setDirty(true), 0)
  }

  const handleUndoAi = async (): Promise<void> => {
    let model = snapshot()
    if (!model || !pending) return
    for (const change of pending) model = applyBefore(model, change.sheet, change.before)
    clearPending(doc.path)
    latest.current = { ...latest.current, highlights: [] }
    overrideModel.current = model
    setBuildKey((k) => k + 1)
    await persist(model)
  }

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent): void => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault()
        void handleSave()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [handleSave])

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <PaneBar label="Công cụ bảng tính">
        <BarMeta>{savedToast ? 'Đã lưu' : dirty ? 'Chưa lưu' : 'Bảng tính'}</BarMeta>
        <span className="flex-1" />
        <BarButton
          onClick={() =>
            sendFileToChatComposer(
              { type: 'file', path: doc.path, name: doc.name },
              `Hãy kiểm tra, đối chiếu số liệu và rà soát bảng tính "${doc.name}" này giúp tôi.`
            )
          }
          title="Đưa bảng tính vào khung chat để AI xử lý"
        >
          Hỏi AI
        </BarButton>
        <ActionMenu
          label="Việc khác với tệp này"
          items={[
            {
              label: 'Mở bằng Excel',
              hint: 'Mở bằng ứng dụng bảng tính trên máy (Excel, eOffice…)',
              onSelect: () => void window.googleAI.openPath(doc.path)
            },
            { label: 'Tải lại tệp', onSelect: () => void refreshActiveDoc() }
          ]}
        />
        <PrimaryButton onClick={() => void handleSave()} disabled={saving || !dirty} title="Lưu (Ctrl S)">
          Lưu
        </PrimaryButton>
      </PaneBar>

      {error && <PaneNotice tone="error">{error}</PaneNotice>}

      <div ref={hostRef} className="relative min-h-0 flex-1" />

      {pending && changedCount > 0 && (
        <div className="flex h-12 shrink-0 items-center gap-1 border-t border-line bg-surface px-3 text-[13px]">
          <span className="min-w-0 flex-1 truncate text-ink">
            AI đã sửa <mark className="tabular rounded-[2px] bg-mark px-1 text-ink">{changedCount}</mark> ô
            {pending[0]?.createdNew ? ' trên bản sao, tệp gốc giữ nguyên' : ''}
          </span>
          <BarButton onClick={() => void handleUndoAi()}>Hoàn tác</BarButton>
          <BarButton onClick={handleKeepAll} className="bg-sunken text-ink">
            Giữ tất cả
          </BarButton>
        </div>
      )}
    </div>
  )
}
