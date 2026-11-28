import { describe, expect, it } from 'vitest'
import {
  applyDocEdits,
  buildCurrentDocContext,
  findEditBlocks,
  parseEditPairs,
  replaceDocBlockBody,
  resolveEditMessage
} from '../src/shared/docEdits'
import { getDocSegments, splitDocBlocks } from '../src/shared/docBlocks'
import { buildDraftingRules } from '../src/main/services/agent/agyAdapter'

const DOC = [
  '| **ỦY BAN NHÂN DÂN**<br>**XÃ THIỆU TOÁN** | **CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM** |',
  '',
  '## GIẤY MỜI',
  '',
  'Thời gian: 8h00 ngày 25/12/2026.',
  'Địa điểm: Hội trường UBND xã Thiệu Toán.',
  '',
  '**CHỦ TỊCH**<br>Lê Văn Nam'
].join('\n')

const base = { title: 'Giấy mời – Hội nghị tổng kết', content: DOC }

const editReply = [
  'Đã đổi giờ và địa điểm.',
  '',
  '```egov-edit',
  '<<<<<<< TÌM',
  'Thời gian: 8h00 ngày 25/12/2026.',
  '=======',
  'Thời gian: 7h30 ngày 25/12/2026.',
  '>>>>>>> HẾT',
  '<<<<<<< TÌM',
  'Địa điểm: Hội trường UBND xã Thiệu Toán.',
  '=======',
  'Địa điểm: Nhà văn hóa thôn 3.',
  '>>>>>>> HẾT',
  '```'
].join('\n')

describe('docEdits', () => {
  it('parses TÌM/HẾT pairs, ignoring an unfinished trailing pair', () => {
    const pairs = parseEditPairs('<<<<<<< TÌM\na\n=======\nb\n>>>>>>> HẾT\n<<<<<<< TÌM\nc\n=====')
    expect(pairs).toEqual([{ find: 'a', replace: 'b' }])
  })

  it('applies exact edits and reports failures', () => {
    const r = applyDocEdits(DOC, [
      { find: 'Lê Văn Nam', replace: 'Trần Văn Bình' },
      { find: 'không có trong văn bản', replace: 'x' }
    ])
    expect(r.applied).toBe(1)
    expect(r.failed).toHaveLength(1)
    expect(r.content).toContain('Trần Văn Bình')
  })

  it('falls back to loose matching (whitespace, dashes, quotes)', () => {
    const r = applyDocEdits('Kế hoạch – năm 2026\ncủa  “UBND” xã', [
      { find: 'Kế hoạch - năm 2026 của "UBND" xã', replace: 'Kế hoạch năm 2027' }
    ])
    expect(r.applied).toBe(1)
    expect(r.content).toBe('Kế hoạch năm 2027')
  })

  it('resolves a finished edit reply into a full egov-doc block', () => {
    const r = resolveEditMessage(editReply, base, true)
    expect(r.applied).toBe(2)
    expect(r.failed).toBe(0)
    expect(findEditBlocks(r.content)).toHaveLength(0)
    const docs = getDocSegments(r.content)
    expect(docs).toHaveLength(1)
    expect(docs[0].title).toBe(base.title)
    expect(docs[0].body).toContain('7h30')
    expect(docs[0].body).toContain('Nhà văn hóa thôn 3')
    expect(docs[0].body).toContain('Lê Văn Nam')
    expect(r.content.startsWith('Đã đổi giờ và địa điểm.')).toBe(true)
  })

  it('previews closed pairs while streaming without rewriting the message', () => {
    const partial = editReply.split('\n').slice(0, 9).join('\n')
    const r = resolveEditMessage(partial, base, false)
    expect(r.content).toBe(partial)
    expect(r.document?.content).toContain('7h30')
    expect(r.document?.content).toContain('Hội trường UBND xã Thiệu Toán')
  })

  it('adds a warning when some pairs cannot be applied', () => {
    const bad = editReply.replace('Thời gian: 8h00', 'Thời gian: 9h00')
    const r = resolveEditMessage(bad, base, true)
    expect(r.failed).toBe(1)
    expect(r.content).toContain('Không tìm thấy 1 đoạn')
  })

  it('splitDocBlocks marks edit blocks; getDocSegments skips them', () => {
    const segs = splitDocBlocks(editReply)
    expect(segs.some((s) => s.type === 'doc' && s.edit)).toBe(true)
    expect(getDocSegments(editReply)).toHaveLength(0)
    // Dấu mở khối sửa bị cắt dở cuối luồng không lộ ra chat.
    expect(splitDocBlocks('Đang sửa.\n```egov-ed')).toEqual([{ type: 'text', text: 'Đang sửa.' }])
  })

  it('replaces the body of the n-th egov-doc block (persisting manual edits)', () => {
    const msg = 'Mở đầu\n```egov-doc title="A"\ncũ A\n```\nGiữa\n```egov-doc title="B"\ncũ B\n```\nCuối'
    const out = replaceDocBlockBody(msg, 1, 'mới B')
    const docs = getDocSegments(out)
    expect(docs.map((d) => d.body)).toEqual(['cũ A', 'mới B'])
    expect(out).toContain('Cuối')
    expect(replaceDocBlockBody(msg, 5, 'x')).toBe(msg)
  })

  it('wraps the current document as context for the AI', () => {
    const ctx = buildCurrentDocContext(base)
    expect(getDocSegments(ctx)[0].body).toBe(DOC)
  })

  it('drafting rules teach the model the edit block', () => {
    const rules = buildDraftingRules('ngày 28 tháng 11 năm 2026')
    expect(rules).toContain('```egov-edit')
    expect(rules).toContain('<<<<<<< TÌM')
    expect(rules).toContain('>>>>>>> HẾT')
  })
})
