import React, { useContext, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  Activity,
  Boxes,
  Key,
  LayoutDashboard,
  LogOut,
  Mail,
  MonitorSmartphone,
  PanelLeft,
  ScrollText,
  Users,
} from 'lucide-react';
import { EgovMark } from '../shared/components/Brand';
import { AccountContext } from './account';

const groups = [
  {
    label: 'Quản lý',
    items: [
      { to: '/google-accounts', label: 'Tài khoản Google', icon: Mail },
      { to: '/users', label: 'Người dùng', icon: Users },
      { to: '/clients', label: 'Dịch vụ tích hợp', icon: Boxes },
    ],
  },
  {
    label: 'Hệ thống',
    items: [
      { to: '/overview', label: 'Tổng quan', icon: LayoutDashboard },
      { to: '/sessions', label: 'Phiên truy cập', icon: MonitorSmartphone },
      { to: '/audit', label: 'Nhật ký', icon: ScrollText },
      { to: '/observability', label: 'Giám sát', icon: Activity },
      { to: '/keys', label: 'Khóa ký số', icon: Key },
    ],
  },
];

const narrow = () => window.matchMedia('(max-width: 800px)').matches;

const AdminLayout: React.FC = () => {
  const { email, onSignOut } = useContext(AccountContext);
  const [open, setOpen] = useState(() => !narrow());
  const { pathname } = useLocation();
  const title = groups.flatMap((g) => g.items).find((item) => item.to === pathname)?.label;

  return (
    <div className={`adm ${open ? '' : 'collapsed'}`}>
      <aside className="adm-side">
        <div className="adm-brand">
          <EgovMark size={32} />
          <div>
            <strong>eHub ID</strong>
            <span>Quản trị hệ thống</span>
          </div>
        </div>
        <nav aria-label="Trang quản trị">
          {groups.map((group) => (
            <div key={group.label} className="adm-group">
              <div className="adm-group-label">{group.label}</div>
              {group.items.map(({ to, label, icon: Icon }) => (
                <NavLink
                  key={to}
                  to={to}
                  className="adm-link"
                  onClick={() => narrow() && setOpen(false)}
                >
                  <Icon size={16} aria-hidden />
                  {label}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>
        <div className="adm-account">
          <span className="adm-avatar" aria-hidden>
            {email.slice(0, 1).toUpperCase()}
          </span>
          <span className="adm-account-email" title={email}>
            {email}
          </span>
          <button
            type="button"
            className="adm-icon"
            onClick={onSignOut}
            aria-label="Đăng xuất"
            title="Đăng xuất"
          >
            <LogOut size={16} />
          </button>
        </div>
      </aside>
      <div className="adm-body">
        <div className="adm-top">
          <button
            type="button"
            className="adm-icon"
            onClick={() => setOpen(!open)}
            aria-label="Ẩn hiện thanh bên"
            aria-expanded={open}
          >
            <PanelLeft size={18} />
          </button>
          <span className="adm-top-title">{title}</span>
        </div>
        <main className="adm-main">
          <Outlet />
        </main>
      </div>
    </div>
  );
};

export default AdminLayout;
