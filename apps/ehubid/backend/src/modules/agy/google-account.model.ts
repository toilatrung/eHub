import mongoose, { type Model } from 'mongoose';

const { model, models, Schema } = mongoose;

export interface GoogleAccountDocument {
  email: string;
  /** Phiên agy đã mã hoá (AES-256-GCM): iv.tag.ciphertext, base64. */
  credential_enc?: string;
  credential_updated_at?: Date;
  /** `sub` của những người dùng được gán; mỗi người chỉ nằm ở một tài khoản. */
  user_subs: string[];
}

const schema = new Schema<GoogleAccountDocument>(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    credential_enc: { type: String },
    credential_updated_at: { type: Date },
    user_subs: { type: [String], required: true, default: [] },
  },
  { timestamps: true, collection: 'google_accounts' },
);

export const GoogleAccountModel =
  (models.GoogleAccount as Model<GoogleAccountDocument> | undefined) ??
  model<GoogleAccountDocument>('GoogleAccount', schema);
