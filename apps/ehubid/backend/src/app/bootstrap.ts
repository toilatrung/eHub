import { connectDatabase } from '../infrastructure/database/index.js';
import { getRedisClient } from '../infrastructure/redis/index.js';
import { oidcKeyService } from '../modules/oidc/services/key.service.js';

let readyPromise: Promise<void> | null = null;

/**
 * Kết nối MongoDB, Redis và bảo đảm có khóa ký đang hoạt động. Gọi nhiều lần vẫn chỉ chạy một lần
 * trên mỗi tiến trình; nếu lỗi thì lần gọi sau thử lại (không thoát tiến trình).
 */
export const ensureInfrastructure = (): Promise<void> => {
  readyPromise ??= (async (): Promise<void> => {
    await connectDatabase();
    await getRedisClient();
    await oidcKeyService.initializeActiveSigningKey();
  })().catch((error: unknown) => {
    readyPromise = null;
    throw error;
  });

  return readyPromise;
};
