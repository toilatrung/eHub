import { z } from 'zod';

import { BaseError } from '../../shared/errors/index.js';
import { ORG_FIELD_MAX_LENGTH, ORG_FIELDS, type OrgField } from '../users/org-fields.js';
import { USER_GROUPS, type UserGroup } from '../users/user.model.js';

export interface AdminActorInput {
  adminSub: string;
}

export interface AdminUserParams {
  sub: string;
}

export type AdminOrgFieldsInput = Partial<Record<OrgField, string | undefined>>;

export interface AdminCreateUserInput extends AdminOrgFieldsInput {
  email: string;
  password: string;
  email_verified?: boolean | undefined;
  name?: string | undefined;
  avatar_url?: string | undefined;
  groups?: UserGroup[] | undefined;
}

/** Với thông tin cơ quan, chuỗi rỗng nghĩa là xóa trường. */
export interface AdminUpdateProfileInput extends AdminOrgFieldsInput {
  name?: string | undefined;
  avatar_url?: string | undefined;
}

export interface AdminUpdateGroupsInput {
  groups: UserGroup[];
}

export interface AdminClientParams {
  clientId: string;
}

export interface AdminCreateClientInput {
  name: string;
  redirectUris: string[];
  postLogoutRedirectUris?: string[] | undefined;
  allowedScopes: string[];
  grantTypes: string[];
  responseTypes: string[];
  status?: 'active' | 'disabled' | undefined;
}

export interface AdminUpdateClientInput {
  name?: string | undefined;
  redirectUris?: string[] | undefined;
  postLogoutRedirectUris?: string[] | undefined;
  allowedScopes?: string[] | undefined;
  grantTypes?: string[] | undefined;
  responseTypes?: string[] | undefined;
  status?: 'active' | 'disabled' | undefined;
}

export interface AdminListQueryInput {
  skip?: number;
  limit?: number;
}

export interface AdminPurgeUnverifiedUsersInput {
  dryRun?: boolean;
  olderThanDays?: number;
}

const trimmedRequiredString = (fieldName: string) =>
  z
    .string()
    .trim()
    .refine((value) => value.length > 0, `${fieldName} is required.`);

const optionalTrimmedString = z
  .string()
  .trim()
  .refine((value) => value.length > 0)
  .optional();

/** Thông tin cơ quan: tùy chọn, tối đa 200 ký tự, tự bỏ khoảng trắng đầu cuối; rỗng được phép. */
const orgFieldSchema = z.string().trim().max(ORG_FIELD_MAX_LENGTH).optional();

const orgFieldsShape = Object.fromEntries(
  ORG_FIELDS.map((field) => [field, orgFieldSchema]),
) as Record<OrgField, typeof orgFieldSchema>;

const adminActorSchema = z
  .object({
    adminSub: trimmedRequiredString('adminSub'),
  })
  .strict();

const adminUserParamsSchema = z
  .object({
    sub: trimmedRequiredString('sub'),
  })
  .strict();

const adminCreateUserSchema = z
  .object({
    email: z.string().trim().email(),
    password: trimmedRequiredString('password'),
    email_verified: z.boolean().optional(),
    name: optionalTrimmedString,
    avatar_url: optionalTrimmedString,
    groups: z.array(z.enum(USER_GROUPS)).optional(),
    ...orgFieldsShape,
  })
  .strict();

const adminUpdateProfileSchema = z
  .object({
    name: optionalTrimmedString,
    avatar_url: optionalTrimmedString,
    ...orgFieldsShape,
  })
  .strict()
  .refine((value) => Object.values(value).some((field) => field !== undefined));

const adminUpdateGroupsSchema = z
  .object({
    groups: z.array(z.enum(USER_GROUPS)),
  })
  .strict();

const adminClientParamsSchema = z
  .object({
    clientId: trimmedRequiredString('clientId'),
  })
  .strict();

const adminCreateClientSchema = z
  .object({
    name: trimmedRequiredString('name'),
    redirectUris: z.array(trimmedRequiredString('redirectUri')).min(1),
    postLogoutRedirectUris: z.array(trimmedRequiredString('postLogoutRedirectUri')).optional(),
    allowedScopes: z.array(trimmedRequiredString('scope')).min(1),
    grantTypes: z.array(trimmedRequiredString('grantType')).min(1),
    responseTypes: z.array(trimmedRequiredString('responseType')).min(1),
    status: z.enum(['active', 'disabled']).optional(),
  })
  .strict();

const adminUpdateClientSchema = z
  .object({
    name: optionalTrimmedString,
    redirectUris: z.array(trimmedRequiredString('redirectUri')).min(1).optional(),
    postLogoutRedirectUris: z.array(trimmedRequiredString('postLogoutRedirectUri')).optional(),
    allowedScopes: z.array(trimmedRequiredString('scope')).min(1).optional(),
    grantTypes: z.array(trimmedRequiredString('grantType')).min(1).optional(),
    responseTypes: z.array(trimmedRequiredString('responseType')).min(1).optional(),
    status: z.enum(['active', 'disabled']).optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0);

const optionalIntegerFromQuery = (fieldName: string, max: number) =>
  z.preprocess(
    (value) => {
      if (value === undefined) {
        return undefined;
      }

      if (typeof value === 'string') {
        const parsed = Number.parseInt(value, 10);
        return Number.isNaN(parsed) ? value : parsed;
      }

      return value;
    },
    z
      .number()
      .int()
      .min(0, `${fieldName} must be >= 0`)
      .max(max, `${fieldName} is too large`)
      .optional(),
  );

const adminListQuerySchema = z
  .object({
    skip: optionalIntegerFromQuery('skip', 100000),
    limit: optionalIntegerFromQuery('limit', 200),
  })
  .strict();

const adminPurgeUnverifiedUsersSchema = z
  .object({
    dryRun: z.boolean().optional(),
    olderThanDays: z.number().int().min(0).max(3650).optional(),
  })
  .strict();

const invalidAdminInput = (): BaseError =>
  new BaseError('Invalid admin request input.', {
    code: 'INVALID_INPUT',
    statusCode: 400,
  });

const parseAdminInput = <T>(schema: z.ZodType<T>, input: unknown): T => {
  const parsed = schema.safeParse(input);

  if (!parsed.success) {
    throw invalidAdminInput();
  }

  return parsed.data;
};

export const validateAdminActor = (input: unknown): AdminActorInput =>
  parseAdminInput(adminActorSchema, input);

export const validateAdminUserParams = (input: unknown): AdminUserParams =>
  parseAdminInput(adminUserParamsSchema, input);

export const validateAdminCreateUserInput = (input: unknown): AdminCreateUserInput =>
  parseAdminInput(adminCreateUserSchema, input);

export const validateAdminUpdateProfileInput = (input: unknown): AdminUpdateProfileInput =>
  parseAdminInput(adminUpdateProfileSchema, input);

export const validateAdminUpdateGroupsInput = (input: unknown): AdminUpdateGroupsInput =>
  parseAdminInput(adminUpdateGroupsSchema, input);

export const validateAdminClientParams = (input: unknown): AdminClientParams =>
  parseAdminInput(adminClientParamsSchema, input);

export const validateAdminCreateClientInput = (input: unknown): AdminCreateClientInput =>
  parseAdminInput(adminCreateClientSchema, input);

export const validateAdminUpdateClientInput = (input: unknown): AdminUpdateClientInput =>
  parseAdminInput(adminUpdateClientSchema, input);

export const validateAdminListQueryInput = (input: unknown): AdminListQueryInput =>
  (() => {
    const parsed = parseAdminInput(adminListQuerySchema, input);
    return {
      ...(parsed.skip === undefined ? {} : { skip: parsed.skip }),
      ...(parsed.limit === undefined ? {} : { limit: parsed.limit }),
    };
  })();

export const validateAdminPurgeUnverifiedUsersInput = (
  input: unknown,
): AdminPurgeUnverifiedUsersInput =>
  (() => {
    const parsed = parseAdminInput(adminPurgeUnverifiedUsersSchema, input);
    return {
      ...(parsed.dryRun === undefined ? {} : { dryRun: parsed.dryRun }),
      ...(parsed.olderThanDays === undefined ? {} : { olderThanDays: parsed.olderThanDays }),
    };
  })();
