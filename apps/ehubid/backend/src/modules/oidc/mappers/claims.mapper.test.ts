import assert from 'node:assert/strict';
import test from 'node:test';

import { mapOidcClaimsByScope, toOidcUserIdentity } from './claims.mapper.js';
import type { OidcUserIdentity } from '../types/oidc.types.js';

const identity = (groups: string[]): OidcUserIdentity => ({
  sub: 'subject-redacted',
  email: 'user@example.test',
  emailVerified: true,
  name: 'Redacted User',
  avatarUrl: 'https://example.test/avatar.png',
  groups,
});

test('maps all allowed groups when the groups scope is granted', () => {
  const claims = mapOidcClaimsByScope(
    identity(['ehub:reader', 'ehub:teacher', 'ehub:admin']),
    'openid groups',
  );

  assert.deepEqual(claims.groups, ['ehub:reader', 'ehub:teacher', 'ehub:admin']);
});

test('omits groups when the user has no groups', () => {
  const claims = mapOidcClaimsByScope(identity([]), 'openid groups');

  assert.equal('groups' in claims, false);
});

test('does not emit groups outside the allowlist', () => {
  const claims = mapOidcClaimsByScope(
    identity(['ehub:reader', 'untrusted:admin']),
    'openid groups',
  );

  assert.deepEqual(claims.groups, ['ehub:reader']);
});

test('does not emit groups without the groups scope', () => {
  const claims = mapOidcClaimsByScope(identity(['ehub:admin']), 'openid profile email');

  assert.equal('groups' in claims, false);
});

test('preserves existing profile and email claim behavior', () => {
  const claims = mapOidcClaimsByScope(identity(['ehub:reader']), 'openid profile email');

  assert.deepEqual(claims, {
    sub: 'subject-redacted',
    email: 'user@example.test',
    email_verified: true,
    name: 'Redacted User',
    picture: 'https://example.test/avatar.png',
  });
});

const orgIdentity = (): OidcUserIdentity => ({
  ...identity([]),
  org: {
    parent_agency: 'ỦY BAN NHÂN DÂN TỈNH THANH HÓA',
    agency_name: 'ỦY BAN NHÂN DÂN XÃ THIỆU TOÁN',
    department: 'Phòng Văn hóa - Xã hội',
    location: 'Thiệu Toán',
    job_title: 'Công chức Văn hóa - Xã hội',
    signer_role: 'CHỦ TỊCH',
    signer_name: 'Nguyễn Văn A',
  },
});

test('emits the organisation claims when the profile scope is granted', () => {
  const claims = mapOidcClaimsByScope(orgIdentity(), 'openid profile');

  assert.equal(claims.parent_agency, 'ỦY BAN NHÂN DÂN TỈNH THANH HÓA');
  assert.equal(claims.agency_name, 'ỦY BAN NHÂN DÂN XÃ THIỆU TOÁN');
  assert.equal(claims.department, 'Phòng Văn hóa - Xã hội');
  assert.equal(claims.location, 'Thiệu Toán');
  assert.equal(claims.job_title, 'Công chức Văn hóa - Xã hội');
  assert.equal(claims.signer_role, 'CHỦ TỊCH');
  assert.equal(claims.signer_name, 'Nguyễn Văn A');
});

test('does not emit organisation claims without the profile scope', () => {
  const claims = mapOidcClaimsByScope(orgIdentity(), 'openid email');

  for (const field of [
    'parent_agency',
    'agency_name',
    'department',
    'location',
    'job_title',
    'signer_role',
    'signer_name',
  ]) {
    assert.equal(field in claims, false, field);
  }
});

test('omits organisation claims that are empty or missing', () => {
  const claims = mapOidcClaimsByScope(
    { ...identity([]), org: { agency_name: 'Cơ quan A', department: '' } },
    'openid profile',
  );

  assert.equal(claims.agency_name, 'Cơ quan A');
  assert.equal('department' in claims, false);
  assert.equal('signer_name' in claims, false);
});

test('toOidcUserIdentity keeps only non-empty organisation fields', () => {
  const user = toOidcUserIdentity({
    sub: 's',
    email: 'a@b.test',
    email_verified: true,
    groups: [],
    agency_name: 'Cơ quan A',
    department: '',
  });

  assert.deepEqual(user.org, { agency_name: 'Cơ quan A' });
  assert.equal(
    'org' in toOidcUserIdentity({ sub: 's', email: 'a@b.test', email_verified: true, groups: [] }),
    false,
  );
});
