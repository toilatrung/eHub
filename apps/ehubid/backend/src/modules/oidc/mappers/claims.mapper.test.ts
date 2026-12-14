import assert from 'node:assert/strict';
import test from 'node:test';

import { mapOidcClaimsByScope } from './claims.mapper.js';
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
