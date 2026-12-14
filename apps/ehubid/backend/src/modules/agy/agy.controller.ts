import type { NextFunction, Request, Response } from 'express';
import { z } from 'zod';

import { config } from '../../config/config.js';
import { BaseError } from '../../shared/errors/index.js';
import { auditService } from '../audit/audit.service.js';
import type { AuditEventType } from '../audit/audit.types.js';
import { oidcKeyService } from '../oidc/services/key.service.js';
import { userService } from '../users/user.service.js';
import { openCredential, sealCredential } from './credential-cipher.js';
import { GoogleAccountModel } from './google-account.model.js';

/** Ứng dụng duy nhất được nhận và nạp phiên agy. */
export const DESKTOP_CLIENT_ID = 'ehub-desktop';
const ADMIN_GROUP = 'ehub:admin';

const email = z.string().trim().toLowerCase().pipe(z.email());
const accountBody = z.object({ email });
// Credential Manager của Windows giới hạn 2560 byte.
const credentialBody = z.object({ email, credential: z.base64().min(1).max(3500) });
const assignBody = z.object({ accountEmail: email.nullable() });

const fail = (statusCode: number, code: string, message: string): BaseError =>
  new BaseError(message, { statusCode, code });

const parse = <T>(schema: z.ZodType<T>, value: unknown): T => {
  const result = schema.safeParse(value);
  if (!result.success) throw fail(400, 'invalid_request', 'Dữ liệu gửi lên không hợp lệ.');
  return result.data;
};

const encryptionKey = (): Buffer => {
  const key = config.agy.credentialKey;
  if (key === undefined) {
    throw fail(503, 'agy_not_configured', 'Máy chủ chưa đặt GOOGLE_TOKEN_KEY.');
  }
  return key;
};

type Handler = (request: Request, response: Response) => Promise<void>;
const handle =
  (handler: Handler) =>
  async (request: Request, response: Response, next: NextFunction): Promise<void> => {
    try {
      response.setHeader('Cache-Control', 'no-store');
      await handler(request, response);
    } catch (error: unknown) {
      next(error);
    }
  };

const audit = async (
  eventType: AuditEventType,
  actorSub: string,
  accountEmail: string,
  targetSub?: string,
): Promise<void> => {
  await auditService.recordEvent({
    eventType,
    category: 'admin',
    severity: 'warning',
    outcome: 'success',
    actor: { type: 'user', sub: actorSub },
    metadata: { accountEmail, ...(targetSub === undefined ? {} : { targetSub }) },
  });
};

// Route quản trị đã qua requireAdmin, nên x-admin-sub là sub của phiên thật.
const adminSub = (request: Request): string => String(request.headers['x-admin-sub']);

const desktopUser = async (request: Request): Promise<{ sub: string; isAdmin: boolean }> => {
  const unauthorized = fail(401, 'UNAUTHORIZED', 'access_token không hợp lệ.');
  const token = /^Bearer (\S+)$/u.exec(request.header('authorization') ?? '')?.[1];
  if (token === undefined) throw unauthorized;

  let payload: Record<string, unknown>;
  try {
    payload = (await oidcKeyService.verifyJwt(token)).payload;
  } catch {
    throw unauthorized;
  }

  const { iss, aud, exp, sub } = payload;
  if (
    iss !== config.app.baseUrl ||
    aud !== DESKTOP_CLIENT_ID ||
    typeof exp !== 'number' ||
    exp * 1000 <= Date.now() ||
    typeof sub !== 'string'
  ) {
    throw unauthorized;
  }

  try {
    const user = await userService.getActiveUserBySub(sub);
    return { sub, isAdmin: user.groups.includes(ADMIN_GROUP) };
  } catch {
    throw unauthorized;
  }
};

export const listGoogleAccountsHandler = handle(async (_request, response) => {
  const accounts = await GoogleAccountModel.find().sort({ email: 1 }).lean();
  response.json({
    data: accounts.map((account) => ({
      email: account.email,
      hasCredential: Boolean(account.credential_enc),
      credentialUpdatedAt: account.credential_updated_at ?? null,
      userSubs: account.user_subs,
    })),
  });
});

export const createGoogleAccountHandler = handle(async (request, response) => {
  const body = parse(accountBody, request.body);
  await GoogleAccountModel.updateOne(
    { email: body.email },
    { $setOnInsert: { email: body.email } },
    { upsert: true },
  );
  await audit('agy.account.saved', adminSub(request), body.email);
  response.status(201).json({ data: { email: body.email } });
});

export const deleteGoogleAccountHandler = handle(async (request, response) => {
  const accountEmail = parse(email, request.params.email);
  await GoogleAccountModel.deleteOne({ email: accountEmail });
  await audit('agy.account.deleted', adminSub(request), accountEmail);
  response.json({ data: null });
});

export const assignGoogleAccountHandler = handle(async (request, response) => {
  const { accountEmail } = parse(assignBody, request.body);
  const sub = String(request.params.sub);
  await userService.getUserBySub(sub);
  if (accountEmail !== null && !(await GoogleAccountModel.exists({ email: accountEmail }))) {
    throw fail(404, 'account_not_found', 'Chưa có tài khoản Google này.');
  }

  await GoogleAccountModel.updateMany({ user_subs: sub }, { $pull: { user_subs: sub } });
  if (accountEmail !== null) {
    await GoogleAccountModel.updateOne({ email: accountEmail }, { $addToSet: { user_subs: sub } });
  }
  await audit('agy.account.assigned', adminSub(request), accountEmail ?? '', sub);
  response.json({ data: { accountEmail } });
});

/** eGovAI (đăng nhập bằng quản trị viên) gửi phiên agy đang có trên máy lên máy chủ. */
export const uploadAgyCredentialHandler = handle(async (request, response) => {
  const user = await desktopUser(request);
  if (!user.isAdmin) throw fail(403, 'FORBIDDEN', 'Chỉ quản trị viên được nạp phiên Google.');

  const body = parse(credentialBody, request.body);
  await GoogleAccountModel.updateOne(
    { email: body.email },
    {
      $set: {
        credential_enc: sealCredential(body.credential, body.email, encryptionKey()),
        credential_updated_at: new Date(),
      },
    },
    { upsert: true },
  );
  await audit('agy.account.saved', user.sub, body.email);
  response.json({ data: { email: body.email } });
});

/** eGovAI lấy phiên agy của chính người đang đăng nhập. */
export const getAgyCredentialHandler = handle(async (request, response) => {
  const user = await desktopUser(request);
  const account = await GoogleAccountModel.findOne({ user_subs: user.sub }).lean();
  if (!account?.credential_enc) {
    response.json({ data: null, isAdmin: user.isAdmin });
    return;
  }

  const credential = openCredential(account.credential_enc, account.email, encryptionKey());
  await audit('agy.credential.issued', user.sub, account.email);
  response.json({ data: { email: account.email, credential }, isAdmin: user.isAdmin });
});
