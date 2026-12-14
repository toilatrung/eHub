import assert from 'node:assert/strict';
import test from 'node:test';

import { JwtAccessTokenProvider } from './access-token.provider.js';

test('access tokens do not include groups even when the groups scope is granted', async () => {
  let signedPayload: Record<string, unknown> | undefined;
  const provider = new JwtAccessTokenProvider(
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

  await provider.issueAccessToken({
    subject: 'subject-redacted',
    audience: 'library-client',
    scope: 'openid groups',
  });

  assert.equal(signedPayload === undefined ? undefined : 'groups' in signedPayload, false);
  assert.equal(signedPayload?.scope, 'openid groups');
});
