import apiClient from '../../shared/api/apiClient';
import { ADMIN_CONFIG } from '../../config/admin';
import type {
  UserProfile,
  UpdateProfilePayload,
  ChangePasswordPayload,
  ApiResponse,
  ConnectedApplication
} from './user.types';

export const userApi = {
  getMe: async () => {
    const response = await apiClient.get<{ data: UserProfile }>('/api/v1/users/me');
    const user = response.data.data;
    
    // Foundation-only Admin Detection:
    // Uses centralized configuration to determine administrative privileges.
    user.isAdmin = ADMIN_CONFIG.checkAdminAccess(user.email);
    
    return user;
  },

  updateProfile: (data: UpdateProfilePayload) => 
    apiClient.patch<ApiResponse<UserProfile>>('/api/v1/users/me/profile', data),

  changePassword: (data: ChangePasswordPayload) => 
    apiClient.post<ApiResponse<UserProfile>>('/api/v1/users/me/password', data),

  signOutFromAllSessions: () => 
    apiClient.delete('/api/v1/users/me/sessions'),

  getConnectedApplications: async () => {
    const response = await apiClient.get<{ data: { applications: ConnectedApplication[] } }>(
      '/api/v1/users/me/connected-applications',
    );
    return response.data.data.applications;
  },

  revokeConnectedApplication: (clientId: string) =>
    apiClient.post<ApiResponse<{ clientId: string; status: 'revoked' }>>(
      `/api/v1/users/me/connected-applications/${encodeURIComponent(clientId)}/revoke`,
    )
};
