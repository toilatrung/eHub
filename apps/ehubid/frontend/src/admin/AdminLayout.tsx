import React, { useContext } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import { EgovMark } from '../shared/components/Brand';
import { AccountContext } from './account';

const groups = [
  {
    label: 'Quản lý',
    items: [
      { to: '/google-accounts', label: 'Tài khoản Google' },
      { to: '/users', label: 'Người dùng' },
      { to: '/clients', label: 'Dịch vụ tích hợp' },
    ],
  },
  {
    label: 'Hệ thống',
    items: [
      { to: '/overview', label: 'Tổng quan' },
      { to: '/sessions', label: 'Phiên truy cập' },
      { to: '/audit', label: 'Nhật ký' },
      { to: '/observability', label: 'Giám sát' },
      { to: '/keys', label: 'Khóa ký số' },
    ],
  },
];

const AdminLayout: React.FC = () => {
  const { email, onSignOut } = useContext(AccountContext);
  return (
    <div className="adm">
      <aside className="adm-side">
        <div className="adm-brand">
          <EgovMark size={28} />
          <span>Quản trị eHub ID</span>
        </div>
        <nav aria-label="Trang quản trị">
          {groups.map((group) => (
            <div key={group.label} className="adm-group">
              <div className="adm-group-label">{group.label}</div>
              {group.items.map((item) => (
                <NavLink key={item.to} to={item.to} className="adm-link">
                  {item.label}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>
        <div className="adm-account">
          <span title={email}>{email}</span>
          <button type="button" onClick={onSignOut}>
            Đăng xuất
          </button>
        </div>
      </aside>
      <main className="adm-main">
        <Outlet />
      </main>
    </div>
  );
};

export default AdminLayout;
