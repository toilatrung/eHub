import type { OrgFieldValues } from './api/admin.types';

export type OrgFieldKey = keyof OrgFieldValues;

export const ORG_FIELD_MAX_LENGTH = 200;

/** Nhãn và gợi ý nhập của 7 trường thông tin cơ quan, theo thứ tự hiển thị. */
export const ORG_FIELDS: ReadonlyArray<{ key: OrgFieldKey; label: string; placeholder: string }> = [
  { key: 'parent_agency', label: 'Cơ quan chủ quản', placeholder: 'ỦY BAN NHÂN DÂN TỈNH THANH HÓA' },
  { key: 'agency_name', label: 'Cơ quan/đơn vị ban hành', placeholder: 'ỦY BAN NHÂN DÂN XÃ THIỆU TOÁN' },
  { key: 'department', label: 'Phòng/bộ phận', placeholder: 'Phòng Văn hóa - Xã hội' },
  { key: 'location', label: 'Địa danh', placeholder: 'Thiệu Toán' },
  { key: 'job_title', label: 'Chức danh/vị trí công tác', placeholder: 'Công chức Văn hóa - Xã hội' },
  { key: 'signer_role', label: 'Chức vụ người ký', placeholder: 'CHỦ TỊCH' },
  { key: 'signer_name', label: 'Họ tên người ký', placeholder: 'Nguyễn Văn A' },
];

export type OrgDraft = Record<OrgFieldKey, string>;

export const emptyOrgDraft = (): OrgDraft =>
  Object.fromEntries(ORG_FIELDS.map(({ key }) => [key, ''])) as OrgDraft;

export const orgDraftFrom = (values: OrgFieldValues): OrgDraft => {
  const draft = emptyOrgDraft();
  for (const { key } of ORG_FIELDS) draft[key] = values[key] ?? '';
  return draft;
};

/** Khi tạo: chỉ gửi trường có giá trị. */
export const orgValuesForCreate = (draft: OrgDraft): OrgFieldValues => {
  const values: OrgFieldValues = {};
  for (const { key } of ORG_FIELDS) {
    const value = draft[key].trim();
    if (value) values[key] = value;
  }
  return values;
};

/** Khi sửa: chỉ gửi trường đã đổi; trường bị xóa trắng gửi chuỗi rỗng để máy chủ xóa. */
export const orgChangesFor = (current: OrgFieldValues, draft: OrgDraft): OrgFieldValues => {
  const changes: OrgFieldValues = {};
  for (const { key } of ORG_FIELDS) {
    const next = draft[key].trim();
    if (next !== (current[key] ?? '')) changes[key] = next;
  }
  return changes;
};
