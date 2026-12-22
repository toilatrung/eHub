import type { AgencyRulesProfile } from './types'

/** Thông tin cơ quan và cán bộ mà eHub ID trả trong `/userinfo` (scope `profile`); mọi trường đều tùy chọn. */
export interface EhubProfileClaims {
  name?: string
  parent_agency?: string
  agency_name?: string
  department?: string
  location?: string
  job_title?: string
  signer_role?: string
  signer_name?: string
}

type AgencyTextField =
  | 'parentAgency'
  | 'agencyName'
  | 'departmentName'
  | 'locationName'
  | 'defaultSignerRole'
  | 'defaultSignerName'
  | 'staffName'
  | 'staffRole'

/** Claim nào điền ô nào của hồ sơ đơn vị. */
export const PROFILE_CLAIM_FIELDS: Record<keyof EhubProfileClaims, AgencyTextField> = {
  name: 'staffName',
  parent_agency: 'parentAgency',
  agency_name: 'agencyName',
  department: 'departmentName',
  location: 'locationName',
  job_title: 'staffRole',
  signer_role: 'defaultSignerRole',
  signer_name: 'defaultSignerName'
}

const CLAIM_KEYS = Object.keys(PROFILE_CLAIM_FIELDS) as (keyof EhubProfileClaims)[]

/** Lấy các claim hợp lệ từ phản hồi `/userinfo`: chỉ chuỗi không rỗng (đã cắt khoảng trắng). */
export function readProfileClaims(raw: unknown): EhubProfileClaims {
  const out: EhubProfileClaims = {}
  if (!raw || typeof raw !== 'object') return out
  const source = raw as Record<string, unknown>
  for (const key of CLAIM_KEYS) {
    const value = source[key]
    if (typeof value === 'string' && value.trim()) out[key] = value.trim()
  }
  return out
}

/**
 * Các ô cần ghi vào hồ sơ đơn vị: claim không rỗng VÀ khác giá trị đã đồng bộ lần trước.
 * Nhờ vậy chỗ người dùng sửa tay được giữ nguyên cho đến khi quản trị viên đổi claim.
 */
export function profileFromClaims(
  claims: EhubProfileClaims,
  previous: EhubProfileClaims = {}
): Partial<AgencyRulesProfile> {
  const patch: Partial<Record<AgencyTextField, string>> = {}
  for (const key of CLAIM_KEYS) {
    const value = claims[key]
    if (value && value !== previous[key]) patch[PROFILE_CLAIM_FIELDS[key]] = value
  }
  return patch
}

/** Các ô của hồ sơ hiện đang mang đúng giá trị lấy từ eHub ID (để giao diện chú thích). */
export function fieldsFromClaims(
  claims: EhubProfileClaims | undefined,
  profile: Partial<AgencyRulesProfile> | undefined
): (keyof AgencyRulesProfile)[] {
  if (!claims || !profile) return []
  return CLAIM_KEYS.filter((key) => {
    const value = claims[key]
    return Boolean(value) && profile[PROFILE_CLAIM_FIELDS[key]] === value
  }).map((key) => PROFILE_CLAIM_FIELDS[key])
}

export function sameProfileClaims(a: EhubProfileClaims, b: EhubProfileClaims): boolean {
  return CLAIM_KEYS.every((key) => (a[key] ?? '') === (b[key] ?? ''))
}
