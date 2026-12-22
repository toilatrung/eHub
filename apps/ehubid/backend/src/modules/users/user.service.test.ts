import assert from 'node:assert/strict';
import test from 'node:test';

import { UserRepository, type UserEntity } from './user.repository.js';
import { ORG_FIELDS, type OrgField } from './org-fields.js';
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

/** Kho trong bộ nhớ, đủ cho các thao tác tạo, đọc và sửa người dùng. */
class MemoryUserRepository extends UserRepository {
  readonly users = new Map<string, UserEntity>();

  override async findByEmail(email: string): Promise<UserEntity | null> {
    return [...this.users.values()].find((user) => user.email === email) ?? null;
  }

  override async findBySub(sub: string): Promise<UserEntity | null> {
    return this.users.get(sub) ?? null;
  }

  override async createUser(
    input: Parameters<UserRepository['createUser']>[0],
  ): Promise<UserEntity> {
    const now = new Date('2026-01-01T00:00:00.000Z');
    const user: UserEntity = {
      id: `id-${this.users.size}`,
      sub: `sub-${this.users.size}`,
      email: input.email,
      password_hash: input.password_hash,
      email_verified: input.email_verified ?? false,
      status: input.status ?? 'active',
      groups: input.groups ?? [],
      createdAt: now,
      updatedAt: now,
    };
    for (const field of ORG_FIELDS) {
      const value = input[field];
      if (value !== undefined) {
        user[field] = value;
      }
    }
    this.users.set(user.sub, user);
    return user;
  }

  override async updateUser(
    lookup: Parameters<UserRepository['updateUser']>[0],
    patch: Parameters<UserRepository['updateUser']>[1],
  ): Promise<UserEntity | null> {
    const user = 'sub' in lookup ? this.users.get(lookup.sub) : undefined;
    if (user === undefined) {
      return null;
    }
    if (patch.name !== undefined) {
      user.name = patch.name;
    }
    for (const [field, value] of Object.entries(patch.org ?? {})) {
      if (value === null) {
        delete user[field as OrgField];
      } else if (value !== undefined) {
        user[field as OrgField] = value;
      }
    }
    return user;
  }
}

const newUser = { email: 'can.bo@example.test', password: 'Mat-khau-1' };

test('admin-provisioned users keep trimmed organisation fields and drop empty ones', async () => {
  const service = new UserService(new MemoryUserRepository());

  const view = await service.createAdminProvisionedUser({
    ...newUser,
    agency_name: '  UBND xã Thiệu Toán ',
    department: '   ',
    signer_role: 'CHỦ TỊCH',
  });

  assert.equal(view.agency_name, 'UBND xã Thiệu Toán');
  assert.equal(view.signer_role, 'CHỦ TỊCH');
  assert.equal('department' in view, false);

  const profile = await service.getUserBySub(view.sub);
  assert.equal(profile.agency_name, 'UBND xã Thiệu Toán');
});

test('admin profile update sets, keeps and clears organisation fields', async () => {
  const service = new UserService(new MemoryUserRepository());
  const created = await service.createAdminProvisionedUser({
    ...newUser,
    location: 'Thiệu Toán',
    job_title: 'Công chức',
  });

  const changed = await service.updateAdminProfileBySub(created.sub, {
    location: '',
    department: ' Phòng Tư pháp ',
  });

  assert.equal('location' in changed, false);
  assert.equal(changed.department, 'Phòng Tư pháp');
  assert.equal(changed.job_title, 'Công chức');
});

test('organisation fields reject non-strings and over-long values', async () => {
  const service = new UserService(new MemoryUserRepository());

  await assert.rejects(service.createAdminProvisionedUser({ ...newUser, location: 5 }));
  await assert.rejects(
    service.createAdminProvisionedUser({ ...newUser, agency_name: 'a'.repeat(201) }),
  );
});

test('a user cannot set organisation fields on their own profile', async () => {
  const service = new UserService(new MemoryUserRepository());
  const created = await service.createAdminProvisionedUser(newUser);

  await assert.rejects(
    service.updateProfile(created.sub, { name: 'A', agency_name: 'Tự khai' } as never),
    (error: unknown) => error instanceof Error && error.message.includes('Unsupported field'),
  );
});
