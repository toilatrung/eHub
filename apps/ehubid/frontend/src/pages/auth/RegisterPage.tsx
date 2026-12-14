import React from 'react';
import { Link } from 'react-router-dom';

const RegisterPage: React.FC = () => {
  return (
    <div className="register-disabled-wrapper">
      <div className="register-disabled-icon">
        <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="var(--color-primary, #1a56db)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
          <circle cx="12" cy="7" r="4" />
        </svg>
      </div>

      <h1 className="register-disabled-heading">Đăng ký tài khoản</h1>

      <p className="register-disabled-notice">
        Liên hệ tới <strong>quản trị viên eHub ID</strong> để đăng ký tài khoản người dùng
      </p>

      <Link to="/login">Quay lại đăng nhập</Link>
    </div>
  );
};

export default RegisterPage;
