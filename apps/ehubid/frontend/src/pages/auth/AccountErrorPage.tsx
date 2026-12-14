import React from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import Card from '../../shared/components/Card';
import Alert from '../../shared/components/Alert';

const AccountErrorPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const code = searchParams.get('code');
  const message = searchParams.get('message');

  return (
    <Card title="Lỗi tài khoản" subtitle="Yêu cầu tài khoản của bạn chưa thể được xử lý">
      <Alert
        type="error"
        message={message || 'Đã xảy ra lỗi trong quá trình xác thực tài khoản.'}
      />

      {code && (
        <p style={{
          fontSize: '0.75rem',
          color: 'var(--color-text-muted)',
          textAlign: 'center',
          marginBottom: 'var(--spacing-md)'
        }}>
          Mã lỗi: {code}
        </p>
      )}

      <div style={{ textAlign: 'center' }}>
        <Link to="/login" style={{ fontSize: '0.875rem' }}>
          Quay lại đăng nhập
        </Link>
      </div>
    </Card>
  );
};

export default AccountErrorPage;
