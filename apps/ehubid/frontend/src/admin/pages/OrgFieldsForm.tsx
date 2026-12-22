import React from 'react';
import { ORG_FIELDS, ORG_FIELD_MAX_LENGTH, type OrgDraft, type OrgFieldKey } from '../orgFields';

interface Props {
  value: OrgDraft;
  onChange: (key: OrgFieldKey, value: string) => void;
}

/** 7 ô thông tin cơ quan, dùng chung cho hộp thoại tạo và sửa người dùng. */
const OrgFieldsForm: React.FC<Props> = ({ value, onChange }) => (
  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.875rem' }}>
    {ORG_FIELDS.map(({ key, label, placeholder }) => (
      <div key={key}>
        <label
          htmlFor={`org-${key}`}
          style={{ display: 'block', fontSize: '0.8125rem', fontWeight: 600, marginBottom: '0.375rem' }}
        >
          {label}
        </label>
        <input
          id={`org-${key}`}
          value={value[key]}
          maxLength={ORG_FIELD_MAX_LENGTH}
          onChange={(e) => onChange(key, e.target.value)}
          placeholder={placeholder}
          style={{ width: '100%', padding: '0.625rem', borderRadius: 'var(--radius-sm)', border: '1px solid var(--color-border)' }}
        />
      </div>
    ))}
  </div>
);

export default OrgFieldsForm;
