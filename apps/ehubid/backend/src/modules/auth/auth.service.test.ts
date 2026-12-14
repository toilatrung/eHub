import assert from 'node:assert/strict';
import test from 'node:test';

import { hashValue } from '../../infrastructure/crypto/index.js';
import { AuthService } from './auth.service.js';

test('disabled users cannot log in', async () => {
  const service = new AuthService({
    getCredentialIdentityByEmail: async () => ({
      sub: 'subject-redacted',
      email: 'user@example.test',
      email_verified: true,
      status: 'disabled',
      groups: ['ehub:admin'],
      passwordHash: hashValue('correct-password'),
    }),
  });

  await assert.rejects(
    service.validateCredentials('user@example.test', 'correct-password'),
    (error: unknown) =>
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      error.code === 'INVALID_CREDENTIALS',
  );
});
