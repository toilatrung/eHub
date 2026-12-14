import mongoose from 'mongoose';
import { config } from '@/config/config.js';
import { UserModel } from '@/modules/users/user.model.js';
import { hashValue } from '@/infrastructure/crypto/index.js';

const normalizeRequiredEnv = (name: string): string => {
  const value = process.env[name]?.trim();

  if (value === undefined || value.length === 0) {
    throw new Error(`${name} is required.`);
  }

  return value;
};

async function createAdmin() {
  try {
    await mongoose.connect(config.infrastructure.mongodb.uri);
    const email = normalizeRequiredEnv('ADMIN_EMAIL').toLowerCase();
    const password = normalizeRequiredEnv('ADMIN_PASSWORD');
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
          },
          $addToSet: { groups: 'ehub:admin' },
        },
      );
      console.log(`Admin updated: ${email}`);
    } else {
      await UserModel.create({
        email,
        password_hash,
        email_verified: true,
        status: 'active',
        groups: ['ehub:admin'],
      });
      console.log(`Admin created: ${email}`);
    }
  } catch (error) {
    console.error('Error creating admin:', error);
  } finally {
    await mongoose.disconnect();
  }
}

createAdmin();
