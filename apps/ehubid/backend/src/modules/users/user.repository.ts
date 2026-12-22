import mongoose, { type HydratedDocument } from 'mongoose';

import { ORG_FIELDS, type OrgProfile } from './org-fields.js';
import { UserModel, type UserDocument, type UserGroup, type UserStatus } from './user.model.js';

const { isValidObjectId } = mongoose;

export interface UserEntity extends OrgProfile {
  id: string;
  sub: string;
  email: string;
  password_hash: string;
  email_verified: boolean;
  status: UserStatus;
  groups: UserGroup[];
  name?: string;
  avatar_url?: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateUserRecordInput extends OrgProfile {
  email: string;
  password_hash: string;
  email_verified?: boolean;
  status?: UserStatus;
  groups?: UserGroup[];
  name?: string;
  avatar_url?: string;
}

export interface UpdateUserRecordInput {
  password_hash?: string;
  email_verified?: boolean;
  status?: UserStatus;
  groups?: UserGroup[];
  name?: string;
  avatar_url?: string;
  /** Chuỗi để đặt giá trị, null để xóa trường thông tin cơ quan. */
  org?: Partial<Record<(typeof ORG_FIELDS)[number], string | null>>;
}

export type UserLookup = Readonly<{ id: string } | { sub: string }>;

export interface ListUsersOptions {
  skip?: number;
  limit?: number;
}

export interface CountUnverifiedUsersOptions {
  createdBefore?: Date;
}

interface MongoDuplicateKeyError extends Error {
  code?: unknown;
  keyPattern?: Record<string, unknown>;
  keyValue?: Record<string, unknown>;
}

export class DuplicateEmailError extends Error {
  constructor() {
    super('Email already exists.');
    this.name = 'DuplicateEmailError';
  }
}

const hasEmailDuplicateKey = (error: MongoDuplicateKeyError): boolean =>
  error.code === 11000 &&
  (error.keyPattern?.email === 1 ||
    typeof error.keyValue?.email === 'string' ||
    Object.prototype.hasOwnProperty.call(error.keyPattern ?? {}, 'email'));

const isDuplicateEmailError = (error: unknown): error is MongoDuplicateKeyError => {
  if (typeof error !== 'object' || error === null) {
    return false;
  }

  return hasEmailDuplicateKey(error as MongoDuplicateKeyError);
};

const toUserEntity = (document: HydratedDocument<UserDocument>): UserEntity => {
  const user: UserEntity = {
    id: document._id.toString(),
    sub: document.sub,
    email: document.email,
    password_hash: document.password_hash,
    email_verified: document.email_verified,
    status: document.status,
    groups: [...(document.groups ?? [])],
    createdAt: document.createdAt,
    updatedAt: document.updatedAt,
  };

  if (document.name !== undefined) {
    user.name = document.name;
  }

  if (document.avatar_url !== undefined) {
    user.avatar_url = document.avatar_url;
  }

  for (const field of ORG_FIELDS) {
    const value = document[field];
    if (typeof value === 'string' && value.length > 0) {
      user[field] = value;
    }
  }

  return user;
};

const toMongoLookup = (lookup: UserLookup): Record<string, string> | null => {
  if ('id' in lookup) {
    return isValidObjectId(lookup.id) ? { _id: lookup.id } : null;
  }

  return { sub: lookup.sub };
};

const normalizeDuplicateEmail = (error: unknown): never => {
  if (isDuplicateEmailError(error)) {
    throw new DuplicateEmailError();
  }

  throw error;
};

export class UserRepository {
  async createUser(input: CreateUserRecordInput): Promise<UserEntity> {
    try {
      const user = await UserModel.create(input);
      return toUserEntity(user);
    } catch (error: unknown) {
      throw normalizeDuplicateEmail(error);
    }
  }

  async findById(id: string): Promise<UserEntity | null> {
    if (!isValidObjectId(id)) {
      return null;
    }

    const user = await UserModel.findById(id).exec();
    return user === null ? null : toUserEntity(user);
  }

  async findBySub(sub: string): Promise<UserEntity | null> {
    const user = await UserModel.findOne({ sub }).exec();
    return user === null ? null : toUserEntity(user);
  }

  async findByEmail(email: string): Promise<UserEntity | null> {
    const user = await UserModel.findOne({ email }).exec();
    return user === null ? null : toUserEntity(user);
  }

  async updateUser(lookup: UserLookup, patch: UpdateUserRecordInput): Promise<UserEntity | null> {
    const mongoLookup = toMongoLookup(lookup);
    if (mongoLookup === null) {
      return null;
    }

    const { org, ...plain } = patch;
    const set: Record<string, unknown> = { ...plain };
    const unset: Record<string, 1> = {};
    for (const [field, value] of Object.entries(org ?? {})) {
      if (value === null) {
        unset[field] = 1;
      } else if (value !== undefined) {
        set[field] = value;
      }
    }
    const update: Record<string, unknown> = {};
    if (Object.keys(set).length > 0) {
      update.$set = set;
    }
    if (Object.keys(unset).length > 0) {
      update.$unset = unset;
    }

    try {
      const user = await UserModel.findOneAndUpdate(mongoLookup, update, {
        new: true,
        runValidators: true,
      }).exec();

      return user === null ? null : toUserEntity(user);
    } catch (error: unknown) {
      throw normalizeDuplicateEmail(error);
    }
  }

  async listUsers(options: ListUsersOptions = {}): Promise<UserEntity[]> {
    const skip = Math.max(0, Math.floor(options.skip ?? 0));
    const limit = Math.max(1, Math.min(200, Math.floor(options.limit ?? 50)));
    const users = await UserModel.find({})
      .sort({ createdAt: -1, _id: -1 })
      .skip(skip)
      .limit(limit)
      .exec();

    return users.map((user) => toUserEntity(user));
  }

  async countUnverifiedUsers(options: CountUnverifiedUsersOptions = {}): Promise<number> {
    const filter: Record<string, unknown> = {
      email_verified: false,
    };

    if (options.createdBefore !== undefined) {
      filter.createdAt = { $lte: options.createdBefore };
    }

    return UserModel.countDocuments(filter).exec();
  }
}
