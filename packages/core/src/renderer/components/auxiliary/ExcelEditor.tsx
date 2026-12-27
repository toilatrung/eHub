import { useEffect, useState } from 'react'
import { Plus } from 'lucide-react'
import type { ExcelSheetData, OpenedDocument } from '@ehub/shared/types'
import { useAppStore } from '../../stores/useAppStore'
import { ActionMenu, BarButton, BarMeta, IconButton, PaneBar, PrimaryButton } from '../ui/controls'

interface ExcelEditorProps {
  doc: OpenedDocument
}

function colIndexToLetter(index: number): string {
  let n = index
  let label = ''
  while (n >= 0) {
    label = String.fromCharCode((n % 26) + 65) + label
    n = Math.floor(n / 26) - 1
  }
  return label
}

export function ExcelEditor({ doc }: ExcelEditorProps): React.JSX.Element {
  const { refreshActiveDoc, sendFileToChatComposer } = useAppStore()
  const [sheets, setSheets] = useState<ExcelSheetData[]>(
    doc.sheets && doc.sheets.length > 0 ? doc.sheets : [{ name: 'Sheet1', rows: [Array(6).fill('')] }]
  )
  const [activeSheetIdx, setActiveSheetIdx] = useState(0)
  const [selectedRow, setSelectedRow] = useState<number | null>(null)
  const [search, setSearch] = useState('')
  const [dirty, setDirty] = useState(false)
  const [saving, setSaving] = useState(false)
  const [savedToast, setSavedToast] = useState(false)

  useEffect(() => {
    setSheets(
      doc.sheets && doc.sheets.length > 0
        ? doc.sheets.map((s) => ({ name: s.name, rows: s.rows.map((r) => [...r]) }))
        : [{ name: 'Sheet1', rows: [Array(6).fill('')] }]
    )
    setActiveSheetIdx(0)
    setSelectedRow(null)
    setDirty(false)
  }, [doc.path, doc.mtimeMs, doc.sheets])

  const activeSheet = sheets[activeSheetIdx] ?? sheets[0]
  const colCount = activeSheet?.rows[0]?.length ?? 6

  const handleCellChange = (rowIdx: number, colIdx: number, value: string): void => {
    setSheets((prev) =>
      prev.map((sheet, sIdx) => {
        if (sIdx !== activeSheetIdx) return sheet
        const nextRows = sheet.rows.map((r, rIdx) => {
          if (rIdx !== rowIdx) return r
          const copy = [...r]
          copy[colIdx] = value
          return copy
        })
        return { ...sheet, rows: nextRows }
      })
    )
    setDirty(true)
  }

  const handleAddRow = (): void => {
    setSheets((prev) =>
      prev.map((sheet, sIdx) =>
        sIdx === activeSheetIdx
          ? { ...sheet, rows: [...sheet.rows, Array(colCount).fill('')] }
          : sheet
      )
    )
    setDirty(true)
  }

  const handleAddCol = (): void => {
    setSheets((prev) =>
      prev.map((sheet, sIdx) =>
        sIdx === activeSheetIdx
          ? { ...sheet, rows: sheet.rows.map((r) => [...r, '']) }
          : sheet
      )
    )
    setDirty(true)
  }

  const handleDeleteSelectedRow = (): void => {
    if (selectedRow === null || activeSheet.rows.length <= 1) return
    setSheets((prev) =>
      prev.map((sheet, sIdx) =>
        sIdx === activeSheetIdx
          ? { ...sheet, rows: sheet.rows.filter((_, idx) => idx !== selectedRow) }
          : sheet
      )
    )
    setSelectedRow(null)
    setDirty(true)
  }

  const handleAddSheet = (): void => {
    const nextName = `Trang ${sheets.length + 1}`
    setSheets((prev) => [
      ...prev,
      { name: nextName, rows: [Array(6).fill(''), Array(6).fill('')] }
    ])
    setActiveSheetIdx(sheets.length)
    setDirty(true)
  }

  const handleSave = async (): Promise<void> => {
    setSaving(true)
    try {
      await window.googleAI.saveExcelDocument(doc.path, sheets)
      setDirty(false)
      setSavedToast(true)
      setTimeout(() => setSavedToast(false), 1800)
    } finally {
      setSaving(false)
    }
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
  })

  const normalizedSearch = search.trim().toLowerCase()

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <PaneBar label="Công cụ bảng tính">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Lọc dòng"
          aria-label="Lọc dòng theo chữ trong ô"
          className="pane-input max-w-36"
        />
        <BarMeta className="ml-2 @max-[440px]:hidden">
          {savedToast ? 'Đã lưu' : dirty ? 'Chưa lưu' : `${activeSheet.rows.length} dòng, ${colCount} cột`}
        </BarMeta>
        <span className="flex-1" />
        <BarButton
          onClick={() =>
            sendFileToChatComposer(
              { type: 'file', path: doc.path, name: doc.name },
              `Hãy kiểm tra, đối chiếu số liệu và rà soát bảng tính "${doc.name}" này giúp tôi.`
            )
          }
        >
          Hỏi AI
        </BarButton>
        <ActionMenu
          label="Việc khác với bảng tính"
          items={[
            { label: 'Thêm dòng', onSelect: handleAddRow },
            { label: 'Thêm cột', onSelect: handleAddCol },
            {
              label: selectedRow === null ? 'Xóa dòng đang chọn' : `Xóa dòng ${selectedRow + 1}`,
              disabled: selectedRow === null || activeSheet.rows.length <= 1,
              danger: true,
              onSelect: handleDeleteSelectedRow
            },
            { label: 'Mở bằng Excel', onSelect: () => void window.googleAI.openPath(doc.path) },
            { label: 'Tải lại tệp', onSelect: () => void refreshActiveDoc() }
          ]}
        />
        <PrimaryButton onClick={() => void handleSave()} disabled={saving || !dirty} title="Lưu (Ctrl S)">
          Lưu
        </PrimaryButton>
      </PaneBar>

      <div className="min-h-0 flex-1 overflow-auto bg-surface">
        <table className="tabular w-max min-w-full border-collapse text-[13px]">
          <thead className="sticky top-0 z-10">
            <tr className="bg-sunken text-muted">
              <th className="w-10 border border-line px-2 py-1.5 text-center text-[12px] font-normal" aria-label="Số dòng" />
              {Array.from({ length: colCount }).map((_, cIdx) => (
                <th key={cIdx} className="min-w-[120px] border border-line px-2 py-1.5 text-center text-[12px] font-normal">
                  {colIndexToLetter(cIdx)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {activeSheet.rows.map((row, rIdx) => {
              const rowMatches =
                !normalizedSearch || row.some((cell) => cell.toLowerCase().includes(normalizedSearch))
              if (!rowMatches) return null
              const isSelected = selectedRow === rIdx
              return (
                <tr key={rIdx} className={isSelected ? 'bg-brand-soft' : rIdx === 0 ? 'bg-canvas font-medium' : ''}>
                  <td
                    onClick={() => setSelectedRow(isSelected ? null : rIdx)}
                    className={`cursor-pointer select-none border border-line px-2 py-1 text-center text-[12px] font-normal ${
                      isSelected ? 'text-brand' : 'bg-sunken text-muted hover:text-ink'
                    }`}
                  >
                    {rIdx + 1}
                  </td>
                  {row.map((cell, cIdx) => {
                    const isHit = normalizedSearch.length > 0 && cell.toLowerCase().includes(normalizedSearch)
                    return (
                      <td key={cIdx} className={`border border-line p-0 ${isHit ? 'bg-mark' : ''}`}>
                        <input
                          type="text"
                          value={cell}
                          aria-label={`${colIndexToLetter(cIdx)}${rIdx + 1}`}
                          onFocus={() => setSelectedRow(rIdx)}
                          onChange={(e) => handleCellChange(rIdx, cIdx, e.target.value)}
                          className="w-full bg-transparent px-2 py-1.5 text-ink outline-none focus:ring-2 focus:ring-inset focus:ring-brand"
                        />
                      </td>
                    )
                  })}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      <div className="flex h-10 shrink-0 items-center gap-1 overflow-x-auto border-t border-line bg-surface px-2">
        {sheets.map((sheet, idx) => (
          <BarButton
            key={`${sheet.name}-${idx}`}
            aria-pressed={idx === activeSheetIdx}
            onClick={() => {
              setActiveSheetIdx(idx)
              setSelectedRow(null)
            }}
            className={idx === activeSheetIdx ? 'bg-sunken text-ink' : ''}
          >
            {sheet.name}
          </BarButton>
        ))}
        <IconButton label="Thêm trang tính" onClick={handleAddSheet}>
          <Plus className="h-4 w-4" />
        </IconButton>
      </div>
    </div>
  )
}
