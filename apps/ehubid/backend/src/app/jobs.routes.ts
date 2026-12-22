import { timingSafeEqual } from 'node:crypto';

import type { NextFunction, Request, Response, Router } from 'express';
import { Router as createRouter } from 'express';

import { config } from '../config/config.js';
import { oidcKeyService } from '../modules/oidc/services/key.service.js';
import { BaseError } from '../shared/errors/index.js';

const matchesSecret = (header: string | undefined, secret: string): boolean => {
  const expected = Buffer.from(`Bearer ${secret}`);
  const actual = Buffer.from(header ?? '');
  return actual.length === expected.length && timingSafeEqual(actual, expected);
};

const requireCronSecret = (request: Request, _response: Response, next: NextFunction): void => {
  const { cronSecret } = config.app;
  if (cronSecret === undefined || !matchesSecret(request.header('authorization'), cronSecret)) {
    next(new BaseError('Job access denied.', { code: 'FORBIDDEN', statusCode: 403 }));
    return;
  }
  next();
};

/**
 * Route nội bộ cho Vercel Cron thay các job nền. Chỉ có xoay khóa ký: job dọn dẹp chưa có nội dung
 * (`src/jobs/cleanup.job.ts` rỗng) và phiên/mã hết hạn đã tự hết hạn trong Redis/Mongo.
 */
export const createJobsRouter = (): Router => {
  const router = createRouter();
  router.use(requireCronSecret);
  router.get('/key-rotation', (_request, response, next): void => {
    oidcKeyService
      .rotateSigningKey('SCHEDULED_ROTATION')
      .then((result) => {
        response.status(200).json({ data: result });
      })
      .catch(next);
  });
  return router;
};
