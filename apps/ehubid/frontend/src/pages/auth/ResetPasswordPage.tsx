import React, { useState } from 'react';
import { useSearchParams, useNavigate, Link } from 'react-router-dom';
import Card from '../../shared/components/Card';
import Input from '../../shared/components/Input';
import Button from '../../shared/components/Button';
import FormError from '../../shared/components/FormError';
import Alert from '../../shared/components/Alert';
import { authApi } from '../../features/auth/auth.api';
import { mapError, getSafeMessage } from '../../shared/api/apiError';

const ResetPasswordPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const navigate = useNavigate();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (newPassword !== confirmPassword) {
      setError('Mật khẩu xác nhận không khớp.');
      return;
    }

    if (!token) {
      setError('Liên kết đặt lại mật khẩu không hợp lệ.');
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      await authApi.confirmPasswordReset({ token, newPassword });
      setSuccess(true);
      setTimeout(() => navigate('/login'), 3000);
    } catch (err) {
      const apiErr = mapError(err);
      setError(getSafeMessage(apiErr));
    } finally {
      setIsLoading(false);
    }
  };

  if (!token && !success) {
    return (
      <Card title="Yêu cầu không hợp lệ">
        <Alert type="error" message="Không tìm thấy mã đặt lại mật khẩu trong liên kết." />
        <Link to="/forgot-password">Yêu cầu liên kết mới</Link>
      </Card>
    );
  }

  return (
    <Card title="Đặt lại mật khẩu" subtitle="Nhập mật khẩu mới cho tài khoản của bạn">
      {success ? (
        <Alert type="success" message="Đã đặt lại mật khẩu. Hệ thống đang chuyển về trang đăng nhập..." />
      ) : (
        <form onSubmit={handleSubmit}>
          <FormError error={error} />

          <Input
            label="Mật khẩu mới"
            type="password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            required
            autoComplete="new-password"
            placeholder="********"
          />

          <Input
            label="Nhập lại mật khẩu mới"
            type="password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            required
            autoComplete="new-password"
            placeholder="********"
          />

          <Button type="submit" isLoading={isLoading}>
            Cập nhật mật khẩu
          </Button>
        </form>
      )}
    </Card>
  );
};

export default ResetPasswordPage;
