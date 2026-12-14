import React, { useCallback, useContext, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  Activity,
  Boxes,
  ChevronRight,
  House,
  Key,
  LayoutDashboard,
  LogOut,
  Mail,
  MonitorSmartphone,
  PanelLeft,
  ScrollText,
  Search,
  Users,
} from 'lucide-react';
import { EgovMark } from '../shared/components/Brand';
import { AccountContext } from './account';

const items = [
  { to: '/overview', label: 'Tổng quan', icon: LayoutDashboard },
  { to: '/users', label: 'Người dùng', icon: Users },
  { to: '/google-accounts', label: 'Tài khoản Google', icon: Mail },
  { to: '/clients', label: 'Dịch vụ tích hợp', icon: Boxes },
  { to: '/sessions', label: 'Phiên truy cập', icon: MonitorSmartphone },
  { to: '/audit', label: 'Nhật ký', icon: ScrollText },
  { to: '/observability', label: 'Giám sát', icon: Activity },
  { to: '/keys', label: 'Khóa ký số', icon: Key },
];

const narrow = () => window.matchMedia('(max-width: 800px)').matches;

const AdminLayout: React.FC = () => {
  const { email, onSignOut } = useContext(AccountContext);
  const [open, setOpen] = useState(() => !narrow());
  const { pathname } = useLocation();
  const title = items.find((item) => item.to === pathname)?.label;
  const [query, setQuery] = useState('');
  const [count, setCount] = useState<{ path: string; value: number } | null>(null);
  const report = useCallback((value: number) => setCount({ path: pathname, value }), [pathname]);
  const shown = items.filter((item) => item.label.toLowerCase().includes(query.trim().toLowerCase()));

  return (
    <div className={`adm ${open ? '' : 'collapsed'}`}>
      <aside className="adm-side">
        <div className="adm-brand">
          <EgovMark size={28} />
          <strong>eHub ID</strong>
        </div>
        <label className="adm-search">
          <Search size={15} aria-hidden />
          <input
            aria-label="Tìm mục quản trị"
            placeholder="Tìm kiếm"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <nav aria-label="Trang quản trị">
          {shown.map(({ to, label, icon: Icon }) => (
            <NavLink key={to} to={to} className="adm-link" onClick={() => narrow() && setOpen(false)}>
              <Icon size={16} aria-hidden />
              {label}
            </NavLink>
          ))}
        </nav>
        <div className="adm-account">
          <span className="adm-avatar" aria-hidden>
            {email.slice(0, 1).toUpperCase()}
          </span>
          <span className="adm-account-email" title={email}>
            <strong>Quản trị viên</strong>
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
      <main className="adm-main">
        <button
          type="button"
          className="adm-icon adm-menu"
          onClick={() => setOpen(!open)}
          aria-label="Ẩn hiện thanh bên"
          aria-expanded={open}
        >
          <PanelLeft size={18} />
        </button>
        <div className="adm-title">
          <h1>{title}</h1>
          {count?.path === pathname && <span>{count.value}</span>}
        </div>
        <div className="adm-crumbs">
          <Link to="/overview" aria-label="Tổng quan">
            <House size={14} />
          </Link>
          <ChevronRight size={14} aria-hidden />
          {title}
        </div>
        <Outlet context={report} />
      </main>
    </div>
  );
};

export default AdminLayout;
