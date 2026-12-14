import React, { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import Input from '../../shared/components/Input';
import Button from '../../shared/components/Button';
import Alert from '../../shared/components/Alert';
import { authApi } from '../../features/auth/auth.api';
import { mapError, getSafeMessage } from '../../shared/api/apiError';

const LoginPage: React.FC = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setError(null);

    try {
      await authApi.login({ email: email.trim(), password });
      const interactionId = searchParams.get('interaction_id');
      navigate(
        interactionId ? `/oidc/consent?interaction_id=${encodeURIComponent(interactionId)}` : '/',
      );
    } catch (err) {
      const apiErr = mapError(err);
      setError(getSafeMessage(apiErr));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div style={{ width: '100%', maxWidth: '420px' }}>
      <h1 style={{ fontSize: '1.5rem', fontWeight: 800, color: 'var(--color-text-main)', marginBottom: '0.5rem' }}>
        Đăng nhập hệ thống
      </h1>
      <p style={{ color: 'var(--color-text-muted)', fontSize: '0.875rem', marginBottom: '2rem' }}>
        Vui lòng nhập tài khoản được cấp để truy cập các phần mềm eHub.
      </p>

      <form onSubmit={handleSubmit} noValidate>
        {error && <Alert type="error" title="Không đăng nhập được" message={error} />}

        <Input
          label="Email"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          autoComplete="email"
          placeholder="nguoidung@ehub.local"
          disabled={isLoading}
        />

        <Input
          label="Mật khẩu"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          autoComplete="current-password"
          placeholder="********"
          disabled={isLoading}
        />

        <div style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.75rem',
          marginBottom: '2rem',
          marginTop: '1rem'
        }}>
          <label className="switch">
            <input type="checkbox" id="remember" />
            <span className="slider"></span>
          </label>
          <label htmlFor="remember" style={{ fontSize: '0.875rem', color: 'var(--color-text-muted)', fontWeight: 500, margin: 0, cursor: 'pointer' }}>
            Ghi nhớ phiên làm việc
          </label>
        </div>

        <Button type="submit" isLoading={isLoading} variant="primary">
          Đăng nhập
        </Button>
      </form>

    </div>
  );
};

export default LoginPage;
