import apiClient from '../../shared/api/apiClient';
import type { OidcConsentDecision, OidcDecisionResult, OidcInteractionResult } from './oidc.types';

export const oidcApi = {
  getInteraction: async (interactionId: string): Promise<OidcInteractionResult> => {
    const response = await apiClient.get<{ data: OidcInteractionResult }>(
      '/authorize/interaction',
      { params: { interaction_id: interactionId } },
    );
    return response.data.data;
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
