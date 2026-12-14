import assert from 'node:assert/strict';
import test from 'node:test';

import { UserInfoService } from './userinfo.service.js';

const now = new Date('2026-01-01T00:00:00.000Z');

const createService = (scope: string): UserInfoService =>
  new UserInfoService(
    'https://issuer.example',
    [{ clientId: 'library-client', redirectUris: ['https://library.example/callback'] }],
    {
      getActiveUserBySub: async () => ({
        sub: 'subject-redacted',
        email: 'user@example.test',
        email_verified: true,
        status: 'active',
        groups: ['ehub:admin', 'ehub:reader'],
      }),
    },
    () => now,
    {
      verifyJwt: async () => ({
        header: { alg: 'RS256', typ: 'JWT', kid: 'kid-redacted' },
        payload: {
          iss: 'https://issuer.example',
          sub: 'subject-redacted',
          aud: 'library-client',
          iat: 1_767_225_000,
          exp: 1_767_226_800,
          scope,
        },
      }),
    },
  );

test('UserInfo returns groups when the groups scope is granted', async () => {
  const claims = await createService('openid groups').resolveClaims('Bearer redacted-token');

  assert.deepEqual(claims.groups, ['ehub:admin', 'ehub:reader']);
});

test('UserInfo omits groups without the groups scope', async () => {
  const claims = await createService('openid profile email').resolveClaims('Bearer redacted-token');

  assert.equal('groups' in claims, false);
  assert.equal(claims.email, 'user@example.test');
});
