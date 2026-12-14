import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import Card from '../../shared/components/Card';
import Input from '../../shared/components/Input';
import Button from '../../shared/components/Button';
import Alert from '../../shared/components/Alert';
import { authApi } from '../../features/auth/auth.api';

const ResendVerificationPage: React.FC = () => {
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
      await authApi.requestVerification(email.trim());
      setSuccess(true);
    } catch {
      setSuccess(true);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Card
      title="Gửi lại email xác thực"
      subtitle="Nhập địa chỉ email đã đăng ký. Nếu tài khoản đủ điều kiện, hệ thống sẽ gửi liên kết xác thực mới."
    >
      {success ? (
        <div style={{ textAlign: 'center' }}>
          <Alert
            type="success"
            message="Nếu tài khoản tồn tại và đủ điều kiện, liên kết xác thực sẽ được gửi đến địa chỉ email đã khai báo."
          />
          <Link to="/login" style={{
            display: 'inline-block',
            marginTop: 'var(--spacing-lg)',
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
            label="Email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            placeholder="nguoidung@ehub.local"
            disabled={isLoading}
          />

          <Button type="submit" isLoading={isLoading} disabled={isLoading}>
            Gửi liên kết xác thực
          </Button>

          <div style={{ marginTop: 'var(--spacing-lg)', textAlign: 'center' }}>
            <Link to="/login" style={{ fontSize: '0.875rem', color: 'var(--color-text-muted)' }}>
              Đã nhớ mật khẩu? Quay lại đăng nhập
            </Link>
          </div>
        </form>
      )}
    </Card>
  );
};

export default ResendVerificationPage;
