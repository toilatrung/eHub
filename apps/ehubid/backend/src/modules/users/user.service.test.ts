import assert from 'node:assert/strict';
import test from 'node:test';

import { UserRepository, type UserEntity } from './user.repository.js';
import { UserService } from './user.service.js';

class DisabledUserRepository extends UserRepository {
  override async findBySub(): Promise<UserEntity> {
    return {
      id: 'database-id-redacted',
      sub: 'subject-redacted',
      email: 'user@example.test',
      password_hash: 'hash-redacted',
      email_verified: true,
      status: 'disabled',
      groups: ['ehub:admin'],
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    };
  }
}

test('disabled users cannot be resolved for token issuance or UserInfo', async () => {
  const service = new UserService(new DisabledUserRepository());

  await assert.rejects(
    service.getActiveUserBySub('subject-redacted'),
    (error: unknown) =>
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      error.code === 'USER_DISABLED',
  );
});
