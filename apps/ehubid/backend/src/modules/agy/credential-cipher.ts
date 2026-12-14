import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

/** Mã hoá phiên agy trước khi lưu; email là AAD nên bản mã không chép sang tài khoản khác được. */
export const sealCredential = (plain: string, email: string, key: Buffer): string => {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(Buffer.from(email));
  const data = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  return [iv, cipher.getAuthTag(), data].map((part) => part.toString('base64')).join('.');
};

export const openCredential = (sealed: string, email: string, key: Buffer): string => {
  const [iv, tag, data] = sealed.split('.').map((part) => Buffer.from(part, 'base64'));
  if (iv === undefined || tag === undefined || data === undefined || tag.length !== 16) {
    throw new Error('Sealed credential is malformed.');
  }

  const decipher = createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAAD(Buffer.from(email));
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
};
