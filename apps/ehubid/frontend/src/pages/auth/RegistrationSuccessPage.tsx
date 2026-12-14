import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import Card from '../../shared/components/Card';
import Alert from '../../shared/components/Alert';
import { authApi } from '../../features/auth/auth.api';

const RegistrationSuccessPage: React.FC = () => {
  const location = useLocation();
  const [isResending, setIsResending] = React.useState(false);
  const [resendMessage, setResendMessage] = React.useState<string | null>(null);
  const [resendError, setResendError] = React.useState<string | null>(null);

  const state = (location.state as { email?: string; sub?: string } | null) ?? null;
  const email =
    state?.email ??
    sessionStorage.getItem('pendingVerificationEmail') ??
    'email đã đăng ký';
  const sub = state?.sub ?? sessionStorage.getItem('pendingVerificationSub') ?? '';

  const handleResend = async () => {
    if (!sub) {
      setResendError('Thiếu thông tin xác thực. Vui lòng đăng ký lại hoặc đăng nhập để yêu cầu liên kết mới.');
      return;
    }
    setIsResending(true);
    setResendError(null);
    setResendMessage(null);
    try {
      await authApi.requestVerification(sub);
      setResendMessage('Hệ thống đã tiếp nhận yêu cầu gửi lại email xác thực. Vui lòng kiểm tra hộp thư đến và thư rác.');
    } catch {
      setResendError('Chưa thể gửi lại email xác thực vào lúc này. Vui lòng thử lại sau.');
    } finally {
      setIsResending(false);
    }
  };

  return (
    <Card title="Xác thực email">
      <div style={{ textAlign: 'left', marginTop: 'var(--spacing-md)' }}>
        <p style={{ color: 'var(--color-text-main)', marginBottom: 'var(--spacing-lg)', lineHeight: 1.6 }}>
          Hệ thống đã gửi liên kết xác thực đến <strong>{email}</strong>.
          Vui lòng kiểm tra hộp thư và bấm vào liên kết để kích hoạt tài khoản.
        </p>

        {resendMessage && <Alert type="success" message={resendMessage} />}
        {resendError && <Alert type="error" message={resendError} />}

        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--spacing-md)' }}>
          <button
            onClick={handleResend}
            disabled={isResending}
            style={{
              width: '100%',
              padding: '0.75rem',
              backgroundColor: 'transparent',
              border: '1px solid var(--color-primary)',
              color: 'var(--color-primary)',
              borderRadius: 'var(--radius-sm)',
              fontWeight: 600,
              cursor: 'pointer',
              fontSize: '0.9375rem',
              opacity: isResending ? 0.7 : 1
            }}>
            {isResending ? 'Đang gửi yêu cầu...' : 'Gửi lại email xác thực'}
          </button>

          <div style={{ textAlign: 'center', marginTop: 'var(--spacing-sm)' }}>
            <Link to="/register" style={{ fontSize: '0.875rem', color: 'var(--color-primary)', textDecoration: 'none', fontWeight: 600 }}>
              Thay đổi địa chỉ email
            </Link>
          </div>
        </div>
      </div>
    </Card>
  );
};

export default RegistrationSuccessPage;
