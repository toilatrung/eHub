import React from 'react';
import { projectBrand } from '../../config/branding';

const supportGroups = [
  {
    title: 'Hỗ trợ tài khoản và đăng nhập',
    description:
      'Tiếp nhận vướng mắc về đăng nhập, truy cập tài khoản, trạng thái xác thực email và các vấn đề xác thực người dùng.',
  },
  {
    title: 'Xác thực email',
    description:
      'Hỗ trợ trường hợp chưa nhận được email xác thực, liên kết hết hạn hoặc không hoàn tất được bước kích hoạt tài khoản.',
  },
  {
    title: 'Đặt lại mật khẩu',
    description:
      'Hỗ trợ yêu cầu cấp lại mật khẩu, không nhận được email đặt lại mật khẩu hoặc mã đặt lại không còn hiệu lực.',
  },
  {
    title: 'Truy cập phần mềm eHub',
    description:
      `Hỗ trợ lỗi truy cập các phần mềm eHub sau khi xác thực qua hệ thống ${projectBrand.name}.`,
  },
];

const PlatformSupportPage: React.FC = () => {
  return (
    <div style={{ width: '100%', maxWidth: '960px', margin: '0 auto', padding: '0.5rem 0 1.5rem' }}>
      <section
        style={{
          background: 'linear-gradient(135deg, rgba(179, 18, 27, 0.1), rgba(179, 18, 27, 0.04))',
          border: '1px solid rgba(179, 18, 27, 0.2)',
          borderRadius: 'var(--radius-md)',
          padding: '2rem',
          marginBottom: '1.5rem',
        }}
      >
        <h1 style={{ fontSize: '2rem', fontWeight: 800, color: 'var(--color-primary)', marginBottom: '0.75rem' }}>
          Hỗ trợ {projectBrand.name}
        </h1>
        <p style={{ color: 'var(--color-text-main)', fontSize: '1rem', lineHeight: 1.7, marginBottom: '1.25rem' }}>
          Bộ phận quản trị hệ thống tiếp nhận yêu cầu hỗ trợ về tài khoản, xác thực email, đặt lại mật khẩu và truy cập
          phần mềm eHub thuộc eHub.
        </p>
        <a
          href="mailto:hotro@ehub.local"
          style={{
            display: 'inline-block',
            backgroundColor: 'var(--color-primary)',
            color: '#ffffff',
            fontWeight: 700,
            fontSize: '0.9rem',
            padding: '0.75rem 1rem',
            borderRadius: 'var(--radius-sm)',
            textDecoration: 'none',
          }}
        >
          Liên hệ hỗ trợ
        </a>
      </section>

      <section
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
          gap: '1rem',
          marginBottom: '1.5rem',
        }}
      >
        {supportGroups.map((group) => (
          <article
            key={group.title}
            style={{
              border: '1px solid var(--color-border)',
              borderRadius: 'var(--radius-md)',
              padding: '1rem',
              backgroundColor: '#ffffff',
            }}
          >
            <h2 style={{ fontSize: '1rem', color: 'var(--color-primary)', fontWeight: 700, marginBottom: '0.5rem' }}>{group.title}</h2>
            <p style={{ fontSize: '0.9rem', color: 'var(--color-text-subtle)', lineHeight: 1.6 }}>{group.description}</p>
          </article>
        ))}
      </section>

      <section
        style={{
          border: '1px solid var(--color-border)',
          borderRadius: 'var(--radius-md)',
          backgroundColor: '#ffffff',
          padding: '1.25rem',
        }}
      >
        <h2 style={{ fontSize: '1.1rem', color: 'var(--color-primary)', fontWeight: 700, marginBottom: '0.5rem' }}>Đầu mối tiếp nhận</h2>
        <p style={{ color: 'var(--color-text-subtle)', marginBottom: '0.75rem' }}>
          Email hỗ trợ chính thức cho tài khoản và quyền truy cập hệ thống:
        </p>
        <a
          href="mailto:hotro@ehub.local"
          style={{ color: 'var(--color-primary)', fontWeight: 700, textDecoration: 'none', fontSize: '0.95rem' }}
        >
          hotro@ehub.local
        </a>
      </section>
    </div>
  );
};

export default PlatformSupportPage;
