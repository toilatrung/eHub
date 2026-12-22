/**
 * Thông tin cơ quan của người dùng, do quản trị viên nhập và phát hành qua claim OIDC (scope `profile`)
 * để ứng dụng điền sẵn hồ sơ đơn vị. Tên trường dùng chung cho cơ sở dữ liệu, API và claim.
 */
export const ORG_FIELDS = [
  'parent_agency',
  'agency_name',
  'department',
  'location',
  'job_title',
  'signer_role',
  'signer_name',
] as const;

export type OrgField = (typeof ORG_FIELDS)[number];

/** Giá trị của các trường thông tin cơ quan; trường trống thì không có mặt. */
export type OrgProfile = Partial<Record<OrgField, string>>;

export const ORG_FIELD_MAX_LENGTH = 200;

/** Chép các trường thông tin cơ quan có giá trị từ nguồn sang đích. */
export const pickOrgFields = (source: OrgProfile): OrgProfile => {
  const picked: OrgProfile = {};
  for (const field of ORG_FIELDS) {
    const value = source[field];
    if (value !== undefined && value.length > 0) {
      picked[field] = value;
    }
  }
  return picked;
};
