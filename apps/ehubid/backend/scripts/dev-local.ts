/**
 * Chạy thử eHub ID trên máy, không cần Docker: MongoDB tạm (dữ liệu giữ ở .local-data) và Redis
 * trong bộ nhớ. KHÔNG dùng cho máy chủ thật.
 */
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const dataDir = resolve(import.meta.dirname, '../.local-data');
mkdirSync(resolve(dataDir, 'mongo'), { recursive: true });

const secretsPath = resolve(dataDir, 'secrets.json');
if (!existsSync(secretsPath)) {
  writeFileSync(
    secretsPath,
    JSON.stringify(
      {
        adminEmail: 'admin@ehub.local',
        adminPassword: randomBytes(12).toString('base64url'),
        googleTokenKey: randomBytes(32).toString('base64'),
      },
      null,
      2,
    ),
  );
}
const secrets = JSON.parse(readFileSync(secretsPath, 'utf8')) as Record<string, string>;

// Có sẵn MongoDB (vd chạy trong WSL) thì đặt MONGO_URI; không thì tự tải và chạy bản tạm.
const mongoUri =
  process.env.MONGO_URI ??
  (
    await (
      await import('mongodb-memory-server')
    ).MongoMemoryServer.create({
      instance: { dbPath: resolve(dataDir, 'mongo'), storageEngine: 'wiredTiger', port: 27777 },
    })
  ).getUri('ehubid');

Object.assign(process.env, {
  NODE_ENV: 'development',
  PORT: '3010',
  MONGO_URI: mongoUri,
  REDIS_URL: 'redis://memory.local',
  APP_BASE_URL: 'http://localhost:3010',
  OIDC_CLIENTS_JSON: JSON.stringify([
    { clientId: 'ehubid-web', redirectUris: ['http://localhost:5173/callback'] },
    { clientId: 'ehub-desktop', redirectUris: ['http://127.0.0.1:47831/callback'] },
  ]),
  GOOGLE_TOKEN_KEY: secrets.googleTokenKey,
  MAIL_HOST: 'localhost',
  MAIL_PORT: '2525',
  MAIL_SECURE: 'false',
  MAIL_USER: 'local',
  MAIL_PASSWORD: 'local',
  MAIL_FROM: 'eHub ID <no-reply@ehub.local>',
});

const { startServer } = await import('../src/app/server.js');
await startServer();

const { UserModel } = await import('../src/modules/users/user.model.js');
const { hashValue } = await import('../src/infrastructure/crypto/index.js');
if (!(await UserModel.exists({ email: secrets.adminEmail }))) {
  await UserModel.create({
    email: secrets.adminEmail,
    password_hash: hashValue(secrets.adminPassword ?? ''),
    email_verified: true,
    status: 'active',
    groups: ['ehub:admin'],
    name: 'Quản trị eHub',
  });
}
process.stdout.write(`Tài khoản quản trị thử nghiệm: xem ${secretsPath}\n`);
