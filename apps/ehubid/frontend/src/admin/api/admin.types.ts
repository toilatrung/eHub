import type { UserStatus } from '../../features/user/user.types';

/** Thông tin cơ quan của người dùng; ứng dụng đọc về qua claim OIDC để điền hồ sơ đơn vị. */
export interface OrgFieldValues {
  parent_agency?: string;
  agency_name?: string;
  department?: string;
  location?: string;
  job_title?: string;
  signer_role?: string;
  signer_name?: string;
}

export interface AdminUserView extends OrgFieldValues {
  id: string;
  sub: string;
  email: string;
  email_verified: boolean;
  status: UserStatus;
  name?: string;
  avatar_url?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AdminCreateUserInput extends OrgFieldValues {
  email: string;
  password?: string;
  name?: string;
  avatar_url?: string;
  email_verified?: boolean;
}

/** Với thông tin cơ quan, chuỗi rỗng nghĩa là xóa trường. */
export interface AdminUpdateProfileInput extends OrgFieldValues {
  name?: string;
  avatar_url?: string;
}

export interface AdminClientView {
  clientId: string;
  name?: string;
  redirectUris: string[];
  status: 'active' | 'disabled';
  createdAt: string;
  updatedAt: string;
  source?: 'config';
}

export interface AdminClientWithSecret extends AdminClientView {
  clientSecret: string;
}

export interface AdminCreateClientInput {
  name: string;
  redirectUris: string[];
  allowedScopes?: string[];
  grantTypes?: string[];
  responseTypes?: string[];
}

export interface AdminUpdateClientInput {
  name?: string;
  redirectUris?: string[];
}

export interface AdminPlatformStats {
  health: 'UP' | 'DOWN' | 'DEGRADED';
  readiness: 'READY' | 'NOT_READY';
  // Aggregate counts are currently MISSING_BACKEND
  userCount?: number;
  clientCount?: number;
  activeSessionCount?: number;
}

export interface AdminHealthStatus {
  status: 'UP' | 'DOWN' | 'DEGRADED' | string;
}

export interface AdminReadinessStatus {
  status: 'READY' | 'NOT_READY' | string;
}

export interface AdminAuditLog {
  id: string;
  eventType: string;
  occurredAt: string;
  severity: string;
  outcome: string;
  actor?: {
    adminSub?: string;
    sub?: string;
    type?: string;
  };
  subject?: {
    type?: string;
    sub?: string;
    clientId?: string;
  };
}

export interface AdminSessionView {
  sessionId: string;
  subject: string;
  clientIds: string[];
  status: string;
  lastSeenAt: string;
}

export interface JwksResponse {
  keys?: unknown[];
  [key: string]: unknown;
}

export interface GoogleAccountView {
  email: string;
  hasCredential: boolean;
  credentialUpdatedAt: string | null;
  userSubs: string[];
}
