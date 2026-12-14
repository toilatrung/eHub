/**
 * Sửa tiếp văn bản đã soạn mà không bắt mô hình viết lại toàn văn.
 *
 * Khi người dùng yêu cầu sửa vài chỗ, mô hình trả về khối:
 *
 *   ```egov-edit
 *   <<<<<<< TÌM
 *   đoạn cũ (chép nguyên văn từ văn bản hiện tại)
 *   =======
 *   đoạn mới
 *   >>>>>>> HẾT
 *   ```
 *
 * Ứng dụng áp các cặp TÌM/HẾT lên văn bản hiện tại (kể cả phần người dùng tự sửa trên tab
 * Tài liệu) rồi thay khối sửa bằng toàn văn mới trong khối `egov-doc`, nên lịch sử, thẻ văn
 * bản, xuất Word… vẫn chạy như cũ. Lượt sửa chỉ tốn vài trăm token đầu ra thay vì cả văn bản.
 */

export const EDIT_BLOCK_LANG = 'egov-edit'

export interface DocEditPair {
  find: string
  replace: string
}

export interface ParsedEditBlock {
  /** Vị trí khối trong nội dung tin nhắn (tính cả hàng rào ```). */
  start: number
  end: number
  pairs: DocEditPair[]
  /** false khi khối đang được stream và chưa có dấu đóng. */
  closed: boolean
}

export interface ApplyEditsResult {
  content: string
  applied: number
  failed: DocEditPair[]
}

const OPEN_RE = /^[ \t]{0,3}(`{3,}|~{3,})[ \t]*egov-edit\b.*$/i
const FIND_RE = /^[ \t]*<{5,}[ \t]*(TÌM|TIM|FIND|SEARCH)?[ \t]*$/i
const SEP_RE = /^[ \t]*={5,}[ \t]*$/
const END_RE = /^[ \t]*>{5,}[ \t]*(HẾT|HET|END|REPLACE|THAY)?[ \t]*$/i

/** Tách các cặp TÌM/HẾT trong thân khối sửa (chỉ lấy cặp đã đóng đủ). */
export function parseEditPairs(body: string): DocEditPair[] {
  const lines = body.split(/\r?\n/)
  const pairs: DocEditPair[] = []
  let mode: 'none' | 'find' | 'replace' = 'none'
  let find: string[] = []
  let repl: string[] = []
  for (const line of lines) {
    if (FIND_RE.test(line)) {
      mode = 'find'
      find = []
      repl = []
      continue
    }
    if (mode === 'find' && SEP_RE.test(line)) {
      mode = 'replace'
      continue
    }
    if (mode === 'replace' && END_RE.test(line)) {
      pairs.push({ find: find.join('\n'), replace: repl.join('\n') })
      mode = 'none'
      continue
    }
    if (mode === 'find') find.push(line)
    else if (mode === 'replace') repl.push(line)
  }
  return pairs
}

/** Tìm các khối ```egov-edit``` trong nội dung tin nhắn. */
export function findEditBlocks(content: string): ParsedEditBlock[] {
  const blocks: ParsedEditBlock[] = []
  const lineRe = /[^\n]*(\n|$)/g
  let pos = 0
  let open: { fence: string; start: number; bodyStart: number } | null = null
  while (pos < content.length) {
    lineRe.lastIndex = pos
    const m = lineRe.exec(content)
    if (!m || m[0].length === 0) break
    const raw = m[0]
    const line = raw.replace(/\r?\n$/, '').replace(/\r$/, '')
    const lineStart = pos
    pos += raw.length
    if (!open) {
      const o = line.match(OPEN_RE)
      if (o) open = { fence: o[1], start: lineStart, bodyStart: pos }
      continue
    }
    const t = line.trim()
    if (t.length >= open.fence.length && new RegExp(`^\\${open.fence[0]}{${open.fence.length},}$`).test(t)) {
      blocks.push({
        start: open.start,
        end: pos,
        pairs: parseEditPairs(content.slice(open.bodyStart, lineStart)),
        closed: true
      })
      open = null
    }
  }
  if (open) {
    blocks.push({
      start: open.start,
      end: content.length,
      pairs: parseEditPairs(content.slice(open.bodyStart)),
      closed: false
    })
  }
  return blocks
}

export function hasEditBlock(content: string): boolean {
  return findEditBlocks(content).length > 0
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/** Chuẩn hoá các ký tự hay bị mô hình chép lệch (dấu gạch, ngoặc kép, dấu cách). */
function looseCharClass(ch: string): string {
  if (/[-–—‑]/.test(ch)) return '[-–—‑]'
  if (/["“”]/.test(ch)) return '["“”]'
  if (/['‘’]/.test(ch)) return "['‘’]"
  if (/[…]/.test(ch)) return '(?:…|\\.\\.\\.)'
  return escapeRegExp(ch)
}

function buildLooseRegex(find: string): RegExp | null {
  const trimmed = find.trim()
  if (!trimmed) return null
  let src = ''
  for (const part of trimmed.split(/(\s+)/)) {
    if (!part) continue
    if (/^\s+$/.test(part)) src += '\\s+'
    else for (const ch of part) src += looseCharClass(ch)
  }
  try {
    return new RegExp(src)
  } catch {
    return null
  }
}

/** Một đoạn khớp trong văn bản: vị trí [start, end). */
export interface TextRange {
  start: number
  end: number
}

/**
 * Mọi chỗ trong văn bản khớp với đoạn cần tìm, theo đúng cách khớp của `applyDocEdits`:
 * nguyên văn trước, không thấy mới khớp nới lỏng.
 */
export function findEditRanges(content: string, find: string): TextRange[] {
  if (!find.trim()) return []
  const ranges: TextRange[] = []
  for (let i = content.indexOf(find); i >= 0; i = content.indexOf(find, i + find.length)) {
    ranges.push({ start: i, end: i + find.length })
  }
  if (ranges.length > 0) return ranges
  const re = buildLooseRegex(find)
  if (!re) return []
  return Array.from(content.matchAll(new RegExp(re.source, 'g')), (m) => ({
    start: m.index,
    end: m.index + m[0].length
  }))
}

/**
 * Áp các cặp sửa theo thứ tự. Khớp nguyên văn trước; nếu không được thì khớp nới lỏng
 * (khoảng trắng, xuống dòng, kiểu dấu gạch/ngoặc). Cặp không tìm thấy được trả về ở `failed`.
 */
export function applyDocEdits(content: string, pairs: DocEditPair[]): ApplyEditsResult {
  let out = content
  let applied = 0
  const failed: DocEditPair[] = []
  for (const pair of pairs) {
    if (!pair.find.trim()) {
      failed.push(pair)
      continue
    }
    const idx = out.indexOf(pair.find)
    if (idx >= 0) {
      out = out.slice(0, idx) + pair.replace + out.slice(idx + pair.find.length)
      applied++
      continue
    }
    const re = buildLooseRegex(pair.find)
    const m = re ? re.exec(out) : null
    if (m) {
      out = out.slice(0, m.index) + pair.replace.trim() + out.slice(m.index + m[0].length)
      applied++
      continue
    }
    failed.push(pair)
  }
  // Xoá đoạn để lại nhiều dòng trống liền nhau.
  out = out.replace(/\n{3,}/g, '\n\n')
  return { content: out, applied, failed }
}

export interface BaseDocument {
  title: string
  content: string
}

export interface ResolvedEditMessage {
  /** Nội dung tin nhắn sau khi thay khối sửa bằng khối egov-doc toàn văn. */
  content: string
  /** Văn bản sau khi sửa (null khi không có khối sửa áp được). */
  document: BaseDocument | null
  applied: number
  failed: number
}

function docFence(body: string): string {
  let fence = '```'
  while (body.includes(fence)) fence += '`'
  return fence
}

export function renderDocBlock(doc: BaseDocument): string {
  const fence = docFence(doc.content)
  const title = doc.title.replace(/"/g, '”')
  return `${fence}egov-doc title="${title}"\n${doc.content}\n${fence}`
}

/**
 * Áp mọi khối sửa trong tin nhắn lên văn bản gốc. `final` = lượt đã xong: khối sửa được
 * thay bằng toàn văn (egov-doc) để lưu bền và để các tính năng khác đọc như văn bản thường.
 * Khi đang stream chỉ áp các cặp đã đóng để xem trước trực tiếp trên tab Tài liệu.
 */
export function resolveEditMessage(
  content: string,
  base: BaseDocument | null,
  final: boolean
): ResolvedEditMessage {
  const blocks = findEditBlocks(content)
  if (blocks.length === 0 || !base) return { content, document: null, applied: 0, failed: 0 }
  let doc = base.content
  let applied = 0
  let failed = 0
  let out = ''
  let cursor = 0
  for (const block of blocks) {
    const r = applyDocEdits(doc, block.pairs)
    doc = r.content
    applied += r.applied
    failed += r.failed.length
    out += content.slice(cursor, block.start)
    cursor = block.end
    if (final) {
      out += renderDocBlock({ title: base.title, content: doc }) + '\n'
    } else {
      out += content.slice(block.start, block.end)
    }
  }
  out += content.slice(cursor)
  const document = { title: base.title, content: doc }
  if (final && failed > 0) {
    out =
      out.replace(/\s+$/, '') +
      `\n\n> ⚠ Không tìm thấy ${failed} đoạn cần sửa trong văn bản hiện tại nên chưa sửa được các chỗ đó — bạn có thể yêu cầu lại hoặc sửa trực tiếp trên tab Tài liệu.`
  }
  return { content: final ? out : content, document, applied, failed }
}

const DOC_OPEN_RE = /^[ \t]{0,3}(`{3,}|~{3,})[ \t]*egov-doc\b(.*)$/i

/**
 * Thay thân khối egov-doc thứ `docIndex` trong tin nhắn (lưu bền phần người dùng tự sửa trên
 * tab Tài liệu). Trả về nguyên nội dung nếu không tìm thấy khối.
 */
export function replaceDocBlockBody(content: string, docIndex: number, body: string): string {
  const lines = content.split(/\r?\n/)
  let idx = 0
  for (let i = 0; i < lines.length; i++) {
    const open = lines[i].match(DOC_OPEN_RE)
    if (!open) continue
    const fence = open[1]
    const closeRe = new RegExp(`^\\${fence[0]}{${fence.length},}$`)
    let j = i + 1
    while (j < lines.length && !closeRe.test(lines[j].trim())) j++
    if (idx === docIndex) {
      let newFence = fence
      while (body.includes(newFence)) newFence += fence[0]
      const head = lines[i].replace(fence, newFence)
      const tail = lines.slice(j + 1)
      return [...lines.slice(0, i), head, body, newFence, ...tail].join('\n')
    }
    idx++
    i = j
  }
  return content
}

/**
 * Khối ngữ cảnh gửi kèm lượt mới khi văn bản trên tab Tài liệu khác với bản AI đã biết
 * (người dùng tự sửa, hoặc có chỗ sửa không áp được).
 */
export function buildCurrentDocContext(doc: BaseDocument): string {
  return (
    '[Văn bản hiện tại trên tab Tài liệu (người dùng đã tự chỉnh sửa — đây là bản mới nhất, mọi yêu cầu sửa áp lên bản này, các đoạn TÌM phải chép nguyên văn từ bản này):\n' +
    renderDocBlock(doc) +
    '\n]'
  )
}
