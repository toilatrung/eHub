export type OidcInteractionResult =
  | {
      status: 'completed';
      redirectUrl: string;
    }
  | {
      status: 'consent_required';
      interactionId: string;
      clientId: string;
      clientName: string;
      requestedScopes: string[];
    };

export interface OidcDecisionResult {
  redirectUrl: string;
}

export type OidcConsentDecision = 'approve' | 'deny';
