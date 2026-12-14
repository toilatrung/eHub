import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import Button from '../../shared/components/Button';
import Alert from '../../shared/components/Alert';
import LoadingState from '../../shared/components/LoadingState';
import { oidcApi } from '../../features/oidc/oidc.api';
import type { OidcInteractionResult } from '../../features/oidc/oidc.types';
import { mapError, getSafeMessage } from '../../shared/api/apiError';

const SCOPE_LABELS: Record<string, { title: string; description: string }> = {
  profile: {
    title: 'Thông tin hồ sơ',
    description: 'Họ tên và ảnh đại diện của bạn.',
  },
  email: {
    title: 'Địa chỉ email',
    description: 'Email và trạng thái xác thực email của bạn.',
  },
  groups: {
    title: 'Vai trò / nhóm quyền',
    description: 'Nhóm quyền (quản trị viên, giáo viên, độc giả...) dùng để phân quyền truy cập.',
  },
};

type PageState =
  | { kind: 'loading' }
  | { kind: 'redirecting' }
  | { kind: 'error'; message: string }
  | {
      kind: 'consent_required';
      interactionId: string;
      clientName: string;
      requestedScopes: string[];
    };

const ConsentPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const interactionId = searchParams.get('interaction_id');
  const [state, setState] = useState<PageState>(() =>
    interactionId
      ? { kind: 'loading' }
      : {
          kind: 'error',
          message:
            'Thiếu thông tin phiên xác thực (interaction_id). Vui lòng thử đăng nhập lại từ ứng dụng gốc.',
        },
  );
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!interactionId) {
      return;
    }
    let isMounted = true;

    const loadInteraction = async () => {
      try {
        const result: OidcInteractionResult = await oidcApi.getInteraction(interactionId);
        if (!isMounted) return;

        if (result.status === 'completed') {
          setState({ kind: 'redirecting' });
          window.location.href = result.redirectUrl;
          return;
        }

        setState({
          kind: 'consent_required',
          interactionId: result.interactionId,
          clientName: result.clientName,
          requestedScopes: result.requestedScopes,
        });
      } catch (err) {
        if (!isMounted) return;
        const apiErr = mapError(err);
        if (apiErr.statusCode === 401) {
          window.location.href = `/login?interaction_id=${encodeURIComponent(interactionId)}`;
          return;
        }
        setState({ kind: 'error', message: getSafeMessage(apiErr) });
      }
    };

    void loadInteraction();

    return () => {
      isMounted = false;
    };
  }, [interactionId]);

  const handleDecision = async (decision: 'approve' | 'deny') => {
    if (state.kind !== 'consent_required') return;
    setIsSubmitting(true);
    try {
      const result = await oidcApi.decide(state.interactionId, decision);
      window.location.href = result.redirectUrl;
    } catch (err) {
      const apiErr = mapError(err);
      setState({ kind: 'error', message: getSafeMessage(apiErr) });
      setIsSubmitting(false);
    }
  };

  if (state.kind === 'loading' || state.kind === 'redirecting') {
    return <LoadingState />;
  }

  if (state.kind === 'error') {
    return (
      <div style={{ width: '100%', maxWidth: '420px' }}>
        <Alert type="error" title="Không thể tiếp tục" message={state.message} />
      </div>
    );
  }

  const visibleScopes = state.requestedScopes.filter((scope) => scope !== 'openid');

  return (
    <div style={{ width: '100%', maxWidth: '420px' }}>
      <h1 style={{ fontSize: '1.5rem', fontWeight: 800, color: 'var(--color-text-main)', marginBottom: '0.5rem' }}>
        Cấp quyền truy cập
      </h1>
      <p style={{ color: 'var(--color-text-muted)', fontSize: '0.875rem', marginBottom: '1.5rem' }}>
        <strong style={{ color: 'var(--color-text-main)' }}>{state.clientName}</strong> muốn truy cập các thông tin sau
        trong tài khoản của bạn:
      </p>

      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: '0.75rem',
          marginBottom: '2rem',
          padding: '1.25rem',
          backgroundColor: '#f9fafb',
          borderRadius: 'var(--radius-md)',
          border: '1px solid var(--color-border)',
        }}
      >
        {visibleScopes.length === 0 ? (
          <p style={{ fontSize: '0.8125rem', color: 'var(--color-text-muted)', margin: 0 }}>
            Xác nhận danh tính cơ bản của bạn.
          </p>
        ) : (
          visibleScopes.map((scope) => {
            const label = SCOPE_LABELS[scope] ?? { title: scope, description: '' };
            return (
              <div key={scope}>
                <p style={{ fontWeight: 700, fontSize: '0.875rem', color: 'var(--color-text-main)', margin: 0 }}>
                  {label.title}
                </p>
                {label.description && (
                  <p
                    style={{
                      fontSize: '0.8125rem',
                      color: 'var(--color-text-muted)',
                      margin: '0.125rem 0 0',
                    }}
                  >
                    {label.description}
                  </p>
                )}
              </div>
            );
          })
        )}
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
        <Button variant="primary" isLoading={isSubmitting} onClick={() => void handleDecision('approve')}>
          Cho phép
        </Button>
        <Button variant="outline" disabled={isSubmitting} onClick={() => void handleDecision('deny')}>
          Từ chối
        </Button>
      </div>
    </div>
  );
};

export default ConsentPage;
