import { describe, expect, it } from 'vitest'
import { DEFAULT_AGENCY_PROFILE } from '../src/types'
import {
  fieldsFromClaims,
  profileFromClaims,
  readProfileClaims,
  sameProfileClaims
} from '../src/ehubProfile'

describe('claim cơ quan từ eHub ID', () => {
  it('chỉ nhận chuỗi không rỗng và cắt khoảng trắng', () => {
    expect(
      readProfileClaims({ name: ' Nguyễn Văn A ', agency_name: '', department: 5, location: ' Thiệu Toán ', x: 'y' })
    ).toEqual({ name: 'Nguyễn Văn A', location: 'Thiệu Toán' })
    expect(readProfileClaims(null)).toEqual({})
  })

  it('ánh xạ đủ 8 claim sang các ô của hồ sơ đơn vị', () => {
    const claims = {
      name: 'A',
      parent_agency: 'UBND TỈNH THANH HÓA',
      agency_name: 'UBND XÃ THIỆU TOÁN',
      department: 'Phòng VH-XH',
      location: 'Thiệu Toán',
      job_title: 'Công chức',
      signer_role: 'CHỦ TỊCH',
      signer_name: 'B'
    }
    expect(profileFromClaims(claims)).toEqual({
      staffName: 'A',
      parentAgency: 'UBND TỈNH THANH HÓA',
      agencyName: 'UBND XÃ THIỆU TOÁN',
      departmentName: 'Phòng VH-XH',
      locationName: 'Thiệu Toán',
      staffRole: 'Công chức',
      defaultSignerRole: 'CHỦ TỊCH',
      defaultSignerName: 'B'
    })
  })

  it('chỉ ghi ô có claim đổi so với lần trước, giữ chỗ người dùng sửa tay', () => {
    const before = { agency_name: 'UBND XÃ A', location: 'A' }
    const now = { agency_name: 'UBND XÃ A', location: 'B', department: 'Phòng X' }
    expect(profileFromClaims(now, before)).toEqual({ locationName: 'B', departmentName: 'Phòng X' })
    expect(profileFromClaims(before, before)).toEqual({})
  })

  it('claim bị xóa không xóa ô đang có', () => {
    expect(profileFromClaims({}, { agency_name: 'X' })).toEqual({})
  })

  it('nhận ra ô đang mang đúng giá trị từ eHub ID', () => {
    const profile = { ...DEFAULT_AGENCY_PROFILE, agencyName: 'X', locationName: 'tự sửa' }
    expect(fieldsFromClaims({ agency_name: 'X', location: 'Y' }, profile)).toEqual(['agencyName'])
    expect(fieldsFromClaims(undefined, profile)).toEqual([])
  })

  it('so sánh hai bản claim', () => {
    expect(sameProfileClaims({ name: 'A' }, { name: 'A' })).toBe(true)
    expect(sameProfileClaims({ name: 'A' }, {})).toBe(false)
  })
})
