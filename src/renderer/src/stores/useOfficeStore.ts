import { create } from 'zustand'
import type { OfficeCellBefore, OfficeWrittenEvent } from '../../../shared/types'

/** Các ô AI vừa thay đổi trong một tệp, chờ cán bộ Giữ hoặc Hoàn tác. */
export interface PendingAiChange {
  path: string
  sheet: string
  refs: string[]
  /** Giá trị trước lần ghi đầu tiên của AI cho từng ô. */
  before: OfficeCellBefore[]
  createdNew: boolean
  at: number
}

interface OfficeState {
  pending: Record<string, PendingAiChange[]>
  addWritten: (evt: OfficeWrittenEvent) => void
  clear: (path: string) => void
}

export function pathKey(p: string): string {
  return p.replace(/\//g, '\\').toLowerCase()
}

export const useOfficeStore = create<OfficeState>((set) => ({
  pending: {},
  addWritten: (evt) =>
    set((s) => {
      const key = pathKey(evt.path)
      const list = [...(s.pending[key] ?? [])]
      const same = list.find((c) => c.sheet === evt.sheet)
      if (same) {
        // Gộp nhiều lần ghi liên tiếp: giữ giá trị "trước" của lần đầu cho mỗi ô.
        const known = new Set(same.before.map((b) => b.ref))
        const merged: PendingAiChange = {
          ...same,
          refs: [...new Set([...same.refs, ...evt.changedRefs])],
          before: [...same.before, ...evt.before.filter((b) => !known.has(b.ref))],
          at: Date.now()
        }
        list[list.indexOf(same)] = merged
      } else {
        list.push({
          path: evt.path,
          sheet: evt.sheet,
          refs: [...evt.changedRefs],
          before: [...evt.before],
          createdNew: evt.createdNew,
          at: Date.now()
        })
      }
      return { pending: { ...s.pending, [key]: list } }
    }),
  clear: (path) =>
    set((s) => {
      const next = { ...s.pending }
      delete next[pathKey(path)]
      return { pending: next }
    })
}))
