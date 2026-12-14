import apiClient from '../../shared/api/apiClient';
import type { 
  AdminUserView, 
  AdminCreateUserInput, 
  AdminUpdateProfileInput, 
  AdminClientView, 
  AdminClientWithSecret, 
  AdminCreateClientInput, 
  AdminUpdateClientInput,
  AdminHealthStatus,
  AdminReadinessStatus,
  AdminAuditLog,
  AdminSessionView,
  JwksResponse,
  GoogleAccountView
} from './admin.types';

/**
 * Admin API Adapter
 * 
 * Centralizes all administrative control endpoints.
 * Note: These endpoints require administrative authorization.
 * Current implementation uses 'x-admin-sub' header for context.
 */

const agent = 'http://127.0.0.1:47832';
/** Việc công cụ tạo phiên đang chờ: dán mã, xác nhận, hoặc không chờ gì. */
export type EnrollStep = 'code' | 'confirm' | null;

const getAdminHeaders = (adminSub?: string) => ({
  'x-admin-sub': adminSub || 'system-admin', // Default placeholder for dev/foundation
});

export const adminApi = {
  // --- Platform / Observability ---
  getHealth: async () => {
    const response = await apiClient.get<AdminHealthStatus>('/health');
    return response.data;
  },
  
  getReadiness: async () => {
    const response = await apiClient.get<AdminReadinessStatus>('/ready');
    return response.data;
  },

  getMetrics: async () => {
    // Returns Prometheus text format
    const response = await apiClient.get<string>('/metrics');
    return response.data;
  },

  // --- User Management ---
  listUsers: async (adminSub?: string) => {
    const response = await apiClient.get<{ data: AdminUserView[] }>('/admin/users', {
      headers: getAdminHeaders(adminSub),
    });
    return response.data.data;
  },

  getUser: async (sub: string, adminSub?: string) => {
    const response = await apiClient.get<{ data: AdminUserView }>(`/admin/users/${sub}`, {
      headers: getAdminHeaders(adminSub),
    });
    return response.data.data;
  },

  createUser: async (input: AdminCreateUserInput, adminSub?: string) => {
    const response = await apiClient.post<{ data: AdminUserView }>('/admin/users', input, {
      headers: getAdminHeaders(adminSub),
    });
    return response.data.data;
  },

  updateUserProfile: async (sub: string, input: AdminUpdateProfileInput, adminSub?: string) => {
    const response = await apiClient.patch<{ data: AdminUserView }>(`/admin/users/${sub}/profile`, input, {
      headers: getAdminHeaders(adminSub),
    });
    return response.data.data;
  },

  disableUser: async (sub: string, adminSub?: string) => {
    const response = await apiClient.post<{ data: AdminUserView }>(`/admin/users/${sub}/disable`, {}, {
      headers: getAdminHeaders(adminSub),
    });
    return response.data.data;
  },

  enableUser: async (sub: string, adminSub?: string) => {
    const response = await apiClient.post<{ data: AdminUserView }>(`/admin/users/${sub}/enable`, {}, {
      headers: getAdminHeaders(adminSub),
    });
    return response.data.data;
  },

  markEmailVerified: async (sub: string, adminSub?: string) => {
    const response = await apiClient.post<{ data: AdminUserView }>(`/admin/users/${sub}/email-verification/mark-verified`, {}, {
      headers: getAdminHeaders(adminSub),
    });
    return response.data.data;
  },

  // --- Tài khoản Google cho agy ---
  listGoogleAccounts: async () => {
    const response = await apiClient.get<{ data: GoogleAccountView[] }>('/admin/google-accounts');
    return response.data.data;
  },

  /** Thêm hoặc nạp lại tài khoản: xin vé rồi giao cho công cụ tạo phiên trên máy này. */
  enrollGoogleAccount: async (email: string, onStep: (step: EnrollStep) => void) => {
    const missing = new Error(
      'Chưa thấy công cụ tạo phiên trên máy này. Chạy apps/ehubid/admin-tool/start.cmd rồi thử lại.',
    );
    await fetch(`${agent}/health`).then(
      (response) => {
        if (!response.ok) throw missing;
      },
      () => {
        throw missing;
      },
    );
    const { data } = await apiClient.post<{ data: { ticket: string } }>(
      '/admin/google-accounts/enrollments',
      { email },
    );
    // Trong lúc công cụ đăng nhập, hỏi xem nó đang chờ mã hay chờ xác nhận.
    const poll = window.setInterval(() => {
      void fetch(`${agent}/status`)
        .then((response) => response.json() as Promise<{ step: EnrollStep }>)
        .then(({ step }) => onStep(step))
        .catch(() => {});
    }, 1000);
    try {
      const response = await fetch(`${agent}/enroll`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, ticket: data.data.ticket }),
      });
      if (!response.ok) {
        const body = (await response.json()) as { error: string };
        throw new Error(body.error);
      }
    } finally {
      window.clearInterval(poll);
      onStep(null);
    }
  },

  answerEnrollment: async (value: string) => {
    const response = await fetch(`${agent}/input`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ value }),
    });
    if (!response.ok) throw new Error(((await response.json()) as { error: string }).error);
  },

  deleteGoogleAccount: async (email: string) => {
    await apiClient.delete(`/admin/google-accounts/${encodeURIComponent(email)}`);
  },

  assignGoogleAccount: async (sub: string, accountEmail: string | null) => {
    await apiClient.put(`/admin/users/${sub}/google-account`, { accountEmail });
  },

  // --- Client Management ---
  listClients: async (adminSub?: string) => {
    const response = await apiClient.get<{ data: AdminClientView[] }>('/admin/clients', {
      headers: getAdminHeaders(adminSub),
    });
    return response.data.data;
  },

  getClient: async (clientId: string, adminSub?: string) => {
    const response = await apiClient.get<{ data: AdminClientView }>(`/admin/clients/${clientId}`, {
      headers: getAdminHeaders(adminSub),
    });
    return response.data.data;
  },

  createClient: async (input: AdminCreateClientInput, adminSub?: string) => {
    const payload = {
      ...input,
      allowedScopes: input.allowedScopes || ['openid', 'profile', 'email'],
      grantTypes: input.grantTypes || ['authorization_code', 'refresh_token'],
      responseTypes: input.responseTypes || ['code'],
    };
    const response = await apiClient.post<{ data: AdminClientWithSecret }>('/admin/clients', payload, {
      headers: getAdminHeaders(adminSub),
    });
    return response.data.data;
  },

  updateClient: async (clientId: string, input: AdminUpdateClientInput, adminSub?: string) => {
    const response = await apiClient.patch<{ data: AdminClientView }>(`/admin/clients/${clientId}`, input, {
      headers: getAdminHeaders(adminSub),
    });
    return response.data.data;
  },

  disableClient: async (clientId: string, adminSub?: string) => {
    const response = await apiClient.post<{ data: AdminClientView }>(`/admin/clients/${clientId}/disable`, {}, {
      headers: getAdminHeaders(adminSub),
    });
    return response.data.data;
  },

  enableClient: async (clientId: string, adminSub?: string) => {
    const response = await apiClient.post<{ data: AdminClientView }>(`/admin/clients/${clientId}/enable`, {}, {
      headers: getAdminHeaders(adminSub),
    });
    return response.data.data;
  },

  rotateClientSecret: async (clientId: string, adminSub?: string) => {
    const response = await apiClient.post<{ data: AdminClientWithSecret }>(`/admin/clients/${clientId}/rotate-secret`, {}, {
      headers: getAdminHeaders(adminSub),
    });
    return response.data.data;
  },

  // --- JWKS / Key Rotation ---
  getJwks: async () => {
    const response = await apiClient.get<JwksResponse>('/jwks');
    return response.data;
  },

  // --- Audit Logs ---
  listAuditLogs: async (adminSub?: string) => {
    const response = await apiClient.get<{ data: AdminAuditLog[] }>('/admin/audit-logs', {
      headers: getAdminHeaders(adminSub),
    });
    return response.data.data;
  },

  // --- Sessions / Token Controls ---
  listSessions: async (adminSub?: string) => {
    const response = await apiClient.get<{ data: AdminSessionView[] }>('/admin/sessions', {
      headers: getAdminHeaders(adminSub),
    });
    return response.data.data;
  },

  // --- Maintenance ---
  purgeUnverifiedUsers: async (adminSub?: string) => {
    const response = await apiClient.post<{ data: { deletedCount: number } }>('/admin/maintenance/purge-unverified-users', {}, {
      headers: getAdminHeaders(adminSub),
    });
    return response.data.data;
  }
};
