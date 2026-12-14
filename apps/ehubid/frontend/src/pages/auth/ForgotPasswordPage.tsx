import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import Card from '../../shared/components/Card';
import Input from '../../shared/components/Input';
import Button from '../../shared/components/Button';
import Alert from '../../shared/components/Alert';
import { authApi } from '../../features/auth/auth.api';
import { mapError, getSafeMessage } from '../../shared/api/apiError';

const ForgotPasswordPage: React.FC = () => {
  const [email, setEmail] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setError(null);
    setSuccess(false);

    try {
      await authApi.requestPasswordReset(email);
      setSuccess(true);
    } catch (err) {
      const apiErr = mapError(err);
      setError(getSafeMessage(apiErr));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Card title="Quên mật khẩu" subtitle="Nhập email đã đăng ký để nhận liên kết đặt lại mật khẩu">
      {success ? (
        <div style={{ textAlign: 'center' }}>
          <Alert type="success" message="Nếu tài khoản đủ điều kiện, hệ thống sẽ gửi liên kết đặt lại mật khẩu đến email đã khai báo." />
          <Link to="/login" style={{
            display: 'inline-block',
            marginTop: 'var(--spacing-md)',
            color: 'var(--color-primary)',
            fontWeight: 700,
            textDecoration: 'underline'
          }}>
            Quay lại đăng nhập
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit}>
          {error && <Alert type="error" message={error} />}

          <Input
            label="Địa chỉ email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            autoComplete="email"
            placeholder="nguoidung@ehub.local"
          />

          <Button type="submit" isLoading={isLoading}>
            Gửi liên kết đặt lại mật khẩu
          </Button>

          <div style={{ marginTop: 'var(--spacing-lg)', textAlign: 'center', fontSize: '1rem', color: 'var(--color-text-main)' }}>
            <Link to="/login" style={{ color: 'var(--color-primary)', fontWeight: 700, textDecoration: 'underline' }}>Quay lại đăng nhập</Link>
          </div>
        </form>
      )}
    </Card>
  );
};

export default ForgotPasswordPage;
