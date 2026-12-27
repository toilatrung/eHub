import type { SkillItem } from '@ehub/shared/types'

/** Mã số nghiệp vụ. "★" là dấu nội bộ của kỹ năng điều phối, không phải mã để tra cứu. */
export function skillCode(skill: SkillItem): string {
  return skill.code && skill.code !== '★' ? skill.code : ''
}
