import assert from 'node:assert/strict';
import test from 'node:test';

import {
  validateAdminCreateUserInput,
  validateAdminUpdateProfileInput,
} from './admin.validator.js';

const base = { email: 'can.bo@example.test', password: 'Mat-khau-1' };

test('create accepts and trims the seven organisation fields', () => {
  const input = validateAdminCreateUserInput({
    ...base,
    parent_agency: '  UBND tỉnh Thanh Hóa ',
    agency_name: 'UBND xã Thiệu Toán',
    department: 'Phòng Văn hóa - Xã hội',
    location: 'Thiệu Toán',
    job_title: 'Công chức',
    signer_role: 'CHỦ TỊCH',
    signer_name: 'Nguyễn Văn A',
  });

  assert.equal(input.parent_agency, 'UBND tỉnh Thanh Hóa');
  assert.equal(input.signer_name, 'Nguyễn Văn A');
});

test('create still rejects unknown fields', () => {
  assert.throws(() => validateAdminCreateUserInput({ ...base, organisation: 'x' }));
});

test('organisation fields are limited to 200 characters', () => {
  assert.doesNotThrow(() =>
    validateAdminCreateUserInput({ ...base, agency_name: 'a'.repeat(200) }),
  );
  assert.throws(() => validateAdminCreateUserInput({ ...base, agency_name: 'a'.repeat(201) }));
  assert.throws(() => validateAdminUpdateProfileInput({ department: 'a'.repeat(201) }));
});

test('profile update may carry only organisation fields, and an empty string clears one', () => {
  const input = validateAdminUpdateProfileInput({ location: '' });

  assert.equal(input.location, '');
});

test('profile update needs at least one field and rejects unknown ones', () => {
  assert.throws(() => validateAdminUpdateProfileInput({}));
  assert.throws(() => validateAdminUpdateProfileInput({ agency: 'x' }));
});

test('organisation fields must be strings', () => {
  assert.throws(() => validateAdminUpdateProfileInput({ job_title: 5 }));
});
