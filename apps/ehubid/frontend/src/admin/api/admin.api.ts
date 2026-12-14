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

  /**
   * Thêm hoặc nạp lại tài khoản: xin vé rồi giao cho công cụ trên máy này. Đăng nhập, dán mã và
   * xác nhận làm ở cửa sổ riêng của công cụ, không làm trên trang máy chủ.
   */
  enrollGoogleAccount: async (email: string) => {
    // Mở cửa sổ ngay trong lúc bấm, nếu không trình duyệt sẽ chặn.
    const tool = window.open('', 'ehub-agent', 'width=520,height=640');
    const fail = (message: string) => {
      tool?.close();
      return new Error(message);
    };
    const missing = 'Chưa thấy công cụ tạo phiên trên máy này. Chạy apps/ehubid/admin-tool/start.cmd rồi thử lại.';
    const health = await fetch(`${agent}/health`).catch(() => null);
    if (!health?.ok) throw fail(missing);
    if (!tool) throw new Error('Trình duyệt đã chặn cửa sổ công cụ. Cho phép cửa sổ bật lên rồi thử lại.');
    const { data } = await apiClient.post<{ data: { ticket: string } }>(
      '/admin/google-accounts/enrollments',
      { email },
    ).catch(() => {
      throw fail('Máy chủ chưa cấp được vé thêm tài khoản.');
    });
    const request = fetch(`${agent}/enroll`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, ticket: data.data.ticket }),
    });
    tool.location.href = `${agent}/`;
    const response = await request;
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
