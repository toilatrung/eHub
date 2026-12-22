import { describe, expect, it } from 'vitest'
import { MAX_DOC_VERSIONS, addDocVersion, diffLines } from '@ehub/shared/docVersions'

describe('addDocVersion', () => {
  it('bỏ qua bản trống và bản trùng bản mới nhất', () => {
    let v = addDocVersion(undefined, { title: 'A', content: '  ' }, 1)
    expect(v).toEqual([])
    v = addDocVersion(v, { title: 'A', content: 'x' }, 2)
    v = addDocVersion(v, { title: 'A', content: 'x' }, 3)
    expect(v).toHaveLength(1)
  })
  it('giữ tối đa số bản quy định, bỏ bản cũ nhất', () => {
    let v = undefined as ReturnType<typeof addDocVersion> | undefined
    for (let i = 0; i < MAX_DOC_VERSIONS + 5; i++) v = addDocVersion(v, { title: 'A', content: `n${i}` }, i)
    expect(v).toHaveLength(MAX_DOC_VERSIONS)
    expect(v![0].content).toBe('n5')
  })
})

describe('diffLines', () => {
  it('đánh dấu dòng thêm và xoá', () => {
    const d = diffLines('a\nb\nc', 'a\nc\nd')
    expect(d.filter((x) => x.type === 'del').map((x) => x.text)).toEqual(['b'])
    expect(d.filter((x) => x.type === 'add').map((x) => x.text)).toEqual(['d'])
    expect(d.filter((x) => x.type === 'same').map((x) => x.text)).toEqual(['a', 'c'])
  })
})
