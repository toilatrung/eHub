import mongoose from 'mongoose';
import { config } from '@/config/config.js';
import { UserModel, type UserGroup } from '@/modules/users/user.model.js';
import { hashValue } from '@/infrastructure/crypto/index.js';

interface DevUserSpec {
  email: string;
  groups: UserGroup[];
  name: string;
}

const DEV_USERS: DevUserSpec[] = [
  { email: 'admin@thanhhoa.gov.com', groups: ['ehub:admin'], name: 'Admin' },
  { email: 'user@thanhhoa.gov.com', groups: ['ehub:teacher'], name: 'User' },
];

// Kho mã công khai: mật khẩu chỉ lấy từ biến môi trường, không ghi vào mã.
const password = process.env.SEED_DEV_PASSWORD;

async function seedDevUsers() {
  if (!password) {
    console.error('Set SEED_DEV_PASSWORD before seeding dev users.');
    process.exitCode = 1;
    return;
  }
  try {
    await mongoose.connect(config.infrastructure.mongodb.uri);

    for (const spec of DEV_USERS) {
      const email = spec.email.toLowerCase();
      const password_hash = hashValue(password);

      const existing = await UserModel.findOne({ email });
      if (existing) {
        await UserModel.updateOne(
          { email },
          {
            $set: {
              password_hash,
              email_verified: true,
              status: 'active',
              groups: spec.groups,
              name: spec.name,
            },
          },
        );
        console.log(`Dev user updated: ${email} (groups: ${spec.groups.join(', ')})`);
      } else {
        await UserModel.create({
          email,
          password_hash,
          email_verified: true,
          status: 'active',
          groups: spec.groups,
          name: spec.name,
        });
        console.log(`Dev user created: ${email} (groups: ${spec.groups.join(', ')})`);
      }
    }
  } catch (error) {
    console.error('Error seeding dev users:', error);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}

seedDevUsers();
