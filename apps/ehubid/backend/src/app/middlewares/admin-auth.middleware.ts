import type { NextFunction, Request, Response } from 'express';

import { config } from '../../config/config.js';
import { oidcService } from '../../modules/oidc/services/oidc.service.js';
import { userService } from '../../modules/users/user.service.js';
import { BaseError } from '../../shared/errors/index.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

export const uiOrigin = (): string => new URL(config.app.publicUiBaseUrl).origin;

/**
 * Chặn /admin/*: cần phiên đăng nhập của người thuộc nhóm ehub:admin. Yêu cầu thay đổi dữ liệu
 * phải xuất phát từ giao diện quản trị (chống CSRF). Ghi đè x-admin-sub bằng sub thật của phiên.
 */
export const requireAdmin = async (
  request: Request,
  _response: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    delete request.headers['x-admin-sub'];
    const session = await oidcService.getActiveSession(request.headers.cookie);
    if (session === null) {
      throw new BaseError('Authentication is required.', {
        code: 'UNAUTHORIZED',
        statusCode: 401,
      });
    }

    const user = await userService.getActiveUserBySub(session.subject);
    if (
      !user.groups.includes('ehub:admin') ||
      (!SAFE_METHODS.has(request.method) && request.header('origin') !== uiOrigin())
    ) {
      throw new BaseError('Administrator access is required.', {
        code: 'FORBIDDEN',
        statusCode: 403,
      });
    }

    request.headers['x-admin-sub'] = session.subject;
    next();
  } catch (error: unknown) {
    next(error);
  }
};
