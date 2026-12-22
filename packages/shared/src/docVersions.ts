/** Lịch sử phiên bản bản nháp (B10): chụp bản cũ trước mỗi lượt AI sửa. */
export interface DocVersion {
  id: string
  title: string
  content: string
  createdAt: number
}

export const MAX_DOC_VERSIONS = 20

/** Thêm một bản cũ vào lịch sử; bỏ qua nếu trùng bản mới nhất, giữ tối đa 20 bản. */
export function addDocVersion(
  list: DocVersion[] | undefined,
  doc: { title: string; content: string },
  now: number
): DocVersion[] {
  const cur = list ?? []
  const content = doc.content
  if (!content.trim()) return cur
  if (cur.length > 0 && cur[cur.length - 1].content === content) return cur
  const next = [...cur, { id: `v${now}-${cur.length + 1}`, title: doc.title, content, createdAt: now }]
  return next.slice(-MAX_DOC_VERSIONS)
}

export interface DiffLine {
  type: 'same' | 'add' | 'del'
  text: string
}

/** So sánh theo dòng (LCS): `del` là dòng chỉ có ở bản cũ, `add` là dòng chỉ có ở bản mới. */
export function diffLines(oldText: string, newText: string): DiffLine[] {
  const a = oldText.split(/\r?\n/)
  const b = newText.split(/\r?\n/)
  const n = a.length
  const m = b.length
  const dp: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0))
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1])
    }
  }
  const out: DiffLine[] = []
  let i = 0
  let j = 0
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      out.push({ type: 'same', text: a[i] })
      i++
      j++
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      out.push({ type: 'del', text: a[i++] })
    } else {
      out.push({ type: 'add', text: b[j++] })
    }
  }
  while (i < n) out.push({ type: 'del', text: a[i++] })
  while (j < m) out.push({ type: 'add', text: b[j++] })
  return out
}
