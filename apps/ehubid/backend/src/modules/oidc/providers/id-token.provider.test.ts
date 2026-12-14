import assert from 'node:assert/strict';
import test from 'node:test';

import { JwtIdTokenProvider } from './id-token.provider.js';

test('includes scoped groups and nonce in the ID token payload', async () => {
  let signedPayload: Record<string, unknown> | undefined;
  const provider = new JwtIdTokenProvider(
    'https://issuer.example',
    900,
    () => new Date('2026-01-01T00:00:00.000Z'),
    {
      signJwt: async (payload) => {
        signedPayload = payload;
        return 'redacted.jwt.value';
      },
    },
  );

  await provider.issueIdToken({
    audience: 'library-client',
    scope: 'openid groups',
    nonce: 'nonce-redacted',
    user: {
      sub: 'subject-redacted',
      email: 'user@example.test',
      emailVerified: true,
      groups: ['ehub:teacher'],
    },
  });

  assert.deepEqual(signedPayload?.groups, ['ehub:teacher']);
  assert.equal(signedPayload?.nonce, 'nonce-redacted');
});

test('omits groups from the ID token without the groups scope', async () => {
  let signedPayload: Record<string, unknown> | undefined;
  const provider = new JwtIdTokenProvider(
    'https://issuer.example',
    900,
    () => new Date('2026-01-01T00:00:00.000Z'),
    {
      signJwt: async (payload) => {
        signedPayload = payload;
        return 'redacted.jwt.value';
      },
    },
  );

  await provider.issueIdToken({
    audience: 'library-client',
    scope: 'openid profile email',
    user: {
      sub: 'subject-redacted',
      email: 'user@example.test',
      emailVerified: true,
      groups: ['ehub:admin'],
    },
  });

  assert.equal(signedPayload === undefined ? undefined : 'groups' in signedPayload, false);
});
