import type { NextFunction, Request, Response } from 'express';

import { BaseError } from '../../shared/errors/index.js';

const WINDOW_MS = 15 * 60 * 1000;

/**
 * Chặn dò mật khẩu: tối đa `limit` lần đăng nhập sai trong 15 phút cho mỗi cặp địa chỉ IP + email.
 * Đếm trong bộ nhớ, đủ cho một tiến trình máy chủ; chạy nhiều tiến trình thì chuyển sang Redis.
 */
export const createLoginRateLimit = (limit = 10, now: () => number = Date.now) => {
  const attempts = new Map<string, { count: number; resetAt: number }>();

  return (request: Request, response: Response, next: NextFunction): void => {
    const at = now();
    for (const [key, entry] of attempts) {
      if (entry.resetAt <= at) attempts.delete(key);
    }

    const email = (request.body as { email?: unknown } | undefined)?.email;
    const key = `${request.ip}|${typeof email === 'string' ? email.trim().toLowerCase() : ''}`;
    const entry = attempts.get(key) ?? { count: 0, resetAt: at + WINDOW_MS };
    if (entry.count >= limit) {
      response.setHeader('Retry-After', String(Math.ceil((entry.resetAt - at) / 1000)));
      next(
        new BaseError('Đăng nhập sai quá nhiều lần. Vui lòng thử lại sau ít phút.', {
          code: 'too_many_requests',
          statusCode: 429,
        }),
      );
      return;
    }

    // Tính ngay để các yêu cầu gửi song song không lọt qua; đăng nhập đúng thì xoá.
    entry.count += 1;
    attempts.set(key, entry);
    response.on('finish', () => {
      if (response.statusCode < 400) attempts.delete(key);
    });
    next();
  };
};
