import apiClient from '../../shared/api/apiClient';
import type { OidcConsentDecision, OidcDecisionResult, OidcInteractionResult } from './oidc.types';

// Máy chủ chỉ cho xử lý một phiên xác thực một lần, còn StrictMode chạy effect hai lần:
// hai lời gọi cùng lúc phải dùng chung một yêu cầu.
const pendingInteractions = new Map<string, Promise<OidcInteractionResult>>();

const fetchInteraction = async (interactionId: string): Promise<OidcInteractionResult> => {
  const response = await apiClient.get<{ data: OidcInteractionResult }>('/authorize/interaction', {
    params: { interaction_id: interactionId },
  });
  return response.data.data;
};

export const oidcApi = {
  getInteraction: (interactionId: string): Promise<OidcInteractionResult> => {
    let pending = pendingInteractions.get(interactionId);
    if (!pending) {
      pending = fetchInteraction(interactionId).finally(() =>
        pendingInteractions.delete(interactionId),
      );
      pendingInteractions.set(interactionId, pending);
    }
    return pending;
  },

  decide: async (
    interactionId: string,
    decision: OidcConsentDecision,
  ): Promise<OidcDecisionResult> => {
    const response = await apiClient.post<{ data: OidcDecisionResult }>('/authorize/decision', {
      interaction_id: interactionId,
      decision,
    });
    return response.data.data;
  },
};
