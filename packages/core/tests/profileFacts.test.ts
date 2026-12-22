import { describe, expect, it } from 'vitest'
import { DEFAULT_AGENCY_PROFILE } from '@ehub/shared/types'
import { extractProfileFacts, isProfileBlank, newFactsOnly } from '@ehub/shared/profileFacts'

describe('extractProfileFacts', () => {
  it('lấy tên xã và địa danh', () => {
    const f = extractProfileFacts('Soạn công văn UBND xã Thiệu Toán gửi các thôn về tổng vệ sinh')
    expect(f.agencyName).toBe('ỦY BAN NHÂN DÂN XÃ THIỆU TOÁN')
    expect(f.locationName).toBe('Thiệu Toán')
  })
  it('lấy người ký ở cả hai dạng câu', () => {
    expect(extractProfileFacts('Chủ tịch là ông Lê Văn Nam, số 125/UBND-VP')).toMatchObject({
      defaultSignerRole: 'CHỦ TỊCH',
      defaultSignerName: 'Lê Văn Nam'
    })
    expect(extractProfileFacts('bà Trần Thị Hoa là Phó Chủ tịch')).toMatchObject({
      defaultSignerRole: 'PHÓ CHỦ TỊCH',
      defaultSignerName: 'Trần Thị Hoa'
    })
  })
  it('không đoán khi không rõ', () => {
    expect(extractProfileFacts('Tra cứu mức lương cơ sở hiện hành')).toEqual({})
  })
  it('chỉ gợi ý phần khác hồ sơ', () => {
    const profile = { ...DEFAULT_AGENCY_PROFILE, agencyName: 'ỦY BAN NHÂN DÂN XÃ THIỆU TOÁN' }
    const f = newFactsOnly(profile, extractProfileFacts('UBND xã Thiệu Toán, ông Lê Văn Nam là Chủ tịch'))
    expect(f.agencyName).toBeUndefined()
    expect(f.defaultSignerName).toBe('Lê Văn Nam')
  })
  it('nhận biết hồ sơ trống', () => {
    expect(isProfileBlank(DEFAULT_AGENCY_PROFILE)).toBe(true)
  })
})
