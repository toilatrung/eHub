import mongoose, { type Model } from 'mongoose';

import { ORG_FIELD_MAX_LENGTH, ORG_FIELDS, type OrgProfile } from './org-fields.js';

const { model, models, Schema, Types } = mongoose;

export const USER_GROUPS = ['ehub:admin', 'ehub:teacher', 'ehub:reader'] as const;

export type UserGroup = (typeof USER_GROUPS)[number];

export interface UserDocument extends OrgProfile {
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

export const USER_STATUSES = ['active', 'disabled'] as const;

export type UserStatus = (typeof USER_STATUSES)[number];

const userSchema = new Schema<UserDocument>(
  {
    sub: {
      type: String,
      required: true,
      default: () => new Types.ObjectId().toHexString(),
      trim: true,
    },
    email: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
    },
    password_hash: {
      type: String,
      required: true,
    },
    email_verified: {
      type: Boolean,
      required: true,
      default: false,
    },
    status: {
      type: String,
      enum: [...USER_STATUSES],
      required: true,
      default: 'active',
    },
    groups: {
      type: [{ type: String, enum: [...USER_GROUPS] }],
      required: true,
      default: [],
    },
    name: {
      type: String,
      trim: true,
    },
    avatar_url: {
      type: String,
      trim: true,
    },
    ...Object.fromEntries(
      ORG_FIELDS.map((field) => [
        field,
        { type: String, trim: true, maxlength: ORG_FIELD_MAX_LENGTH },
      ]),
    ),
  },
  {
    timestamps: true,
  },
);

userSchema.index({ sub: 1 }, { unique: true });
userSchema.index({ email: 1 }, { unique: true });

export const UserModel =
  (models.User as Model<UserDocument> | undefined) ?? model<UserDocument>('User', userSchema);
