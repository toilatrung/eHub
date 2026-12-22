import type { AgencyRulesProfile } from './types'

/** Thông tin đơn vị trích từ lời người dùng gõ, để gợi ý lưu vào hồ sơ đơn vị. */
export type ProfileFacts = Partial<
  Pick<AgencyRulesProfile, 'agencyName' | 'locationName' | 'defaultSignerRole' | 'defaultSignerName'>
>

const CAP = '[A-ZÀ-ỸĐ][a-zà-ỹđ]+'
const NAME = `${CAP}(?:\\s${CAP}){0,3}`

const AGENCY_RE = new RegExp(
  `(?:UBND|Ủy ban nhân dân|Uỷ ban nhân dân)\\s+(xã|phường|thị trấn|đặc khu)\\s+(${NAME})`,
  'u'
)
const ROLES = 'Phó Chủ tịch|Chủ tịch|Phó Giám đốc|Giám đốc|Trưởng phòng|Bí thư'
const SIGNER_A = new RegExp(`(${ROLES})(?:\\s+UBND)?\\s+(?:là\\s+)?(?:ông|bà)\\s+(${NAME})`, 'u')
const SIGNER_B = new RegExp(`(?:ông|bà)\\s+(${NAME})\\s+(?:là\\s+|-\\s*)?(${ROLES})`, 'u')

/** Trích tên cơ quan, địa danh và người ký từ một câu. Chỉ lấy khi khớp rõ ràng. */
export function extractProfileFacts(text: string): ProfileFacts {
  const facts: ProfileFacts = {}
  const a = AGENCY_RE.exec(text)
  if (a) {
    const level = a[1].toLocaleUpperCase('vi')
    const name = a[2].toLocaleUpperCase('vi')
    facts.agencyName = `ỦY BAN NHÂN DÂN ${level} ${name}`
    facts.locationName = a[2]
  }
  const s1 = SIGNER_A.exec(text)
  const s2 = s1 ? null : SIGNER_B.exec(text)
  if (s1) {
    facts.defaultSignerRole = s1[1].toLocaleUpperCase('vi')
    facts.defaultSignerName = s1[2]
  } else if (s2) {
    facts.defaultSignerRole = s2[2].toLocaleUpperCase('vi')
    facts.defaultSignerName = s2[1]
  }
  return facts
}

/** Chỉ giữ những trường khác với hồ sơ hiện có (hồ sơ trống hoặc giá trị mới). */
export function newFactsOnly(profile: AgencyRulesProfile | undefined, facts: ProfileFacts): ProfileFacts {
  const out: ProfileFacts = {}
  for (const k of Object.keys(facts) as (keyof ProfileFacts)[]) {
    const v = facts[k]
    if (!v) continue
    if ((profile?.[k] ?? '').trim() === v.trim()) continue
    out[k] = v
  }
  return out
}

/** Hồ sơ đang bật nhưng chưa có tên cơ quan: cần nhắc người dùng điền. */
export function isProfileBlank(profile: AgencyRulesProfile | undefined): boolean {
  return !profile || !(profile.agencyName ?? '').trim()
}

const LABELS: Record<keyof ProfileFacts, string> = {
  agencyName: 'Cơ quan ban hành',
  locationName: 'Địa danh',
  defaultSignerRole: 'Chức vụ người ký',
  defaultSignerName: 'Người ký'
}

export function describeFacts(facts: ProfileFacts): string {
  return (Object.keys(facts) as (keyof ProfileFacts)[])
    .filter((k) => facts[k])
    .map((k) => `${LABELS[k]}: ${facts[k]}`)
    .join('; ')
}
