import React, { useCallback, useEffect, useState } from 'react';
import { createBrowserRouter, Navigate, RouterProvider } from 'react-router-dom';
import { authApi } from '../features/auth/auth.api';
import { userApi } from '../features/user/user.api';
import type { UserProfile } from '../features/user/user.types';
import { getSafeMessage, mapError } from '../shared/api/apiError';
import Alert from '../shared/components/Alert';
import Button from '../shared/components/Button';
import Input from '../shared/components/Input';
import { EgovMark, EhubWordmark } from '../shared/components/Brand';
import AdminLayout from './AdminLayout';
import { AccountContext } from './account';
import AdminOverviewPage from './pages/AdminOverviewPage';
import AdminUsersPage from './pages/AdminUsersPage';
import AdminGoogleAccountsPage from './pages/AdminGoogleAccountsPage';
import AdminClientsPage from './pages/AdminClientsPage';
import AdminSessionsPage from './pages/AdminSessionsPage';
import AdminAuditPage from './pages/AdminAuditPage';
import AdminObservabilityPage from './pages/AdminObservabilityPage';
import AdminKeysPage from './pages/AdminKeysPage';

/** Đăng nhập riêng của trang quản trị; không đi qua trang đăng nhập của người dùng. */
const AdminApp: React.FC = () => {
  const [user, setUser] = useState<UserProfile | null | undefined>(undefined);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      setUser(await userApi.getMe());
    } catch {
      setUser(null);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const signOut = async () => {
    await authApi.logout().catch(() => {});
    setUser(null);
  };

  const signIn = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await authApi.login({ email: email.trim(), password });
      setPassword('');
      await refresh();
    } catch (err) {
      setError(getSafeMessage(mapError(err)));
    } finally {
      setBusy(false);
    }
  };

  if (user === undefined) return <div className="adm-gate">Đang kiểm tra phiên đăng nhập…</div>;

  if (!user?.isAdmin) {
    return (
      <div className="adm-gate">
        <form className="adm-login" onSubmit={signIn}>
          <div className="adm-login-brand">
            <EgovMark size={32} />
            <EhubWordmark />
          </div>
          <h1>Quản trị hệ thống</h1>
          {user ? (
            <>
              <p>{user.email} không có quyền quản trị.</p>
              <Button type="button" variant="outline" onClick={() => void signOut()}>
                Đăng nhập tài khoản khác
              </Button>
            </>
          ) : (
            <>
              {error && <Alert type="error" title="Không đăng nhập được" message={error} />}
              <Input
                label="Email quản trị"
                type="email"
                required
                autoComplete="username"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
              <Input
                label="Mật khẩu"
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <Button type="submit" isLoading={busy}>
                Đăng nhập quản trị
              </Button>
            </>
          )}
        </form>
      </div>
    );
  }

  return <AdminRoutes email={user.email} onSignOut={() => void signOut()} />;
};

const AdminRoutes: React.FC<{ email: string; onSignOut: () => void }> = ({ email, onSignOut }) => {
  const [router] = useState(() =>
    createBrowserRouter(
      [
        {
          path: '/',
          element: <AdminLayout />,
          children: [
            { index: true, element: <Navigate to="/google-accounts" replace /> },
            { path: 'overview', element: <AdminOverviewPage /> },
            { path: 'users', element: <AdminUsersPage /> },
            { path: 'google-accounts', element: <AdminGoogleAccountsPage /> },
            { path: 'clients', element: <AdminClientsPage /> },
            { path: 'sessions', element: <AdminSessionsPage /> },
            { path: 'audit', element: <AdminAuditPage /> },
            { path: 'observability', element: <AdminObservabilityPage /> },
            { path: 'keys', element: <AdminKeysPage /> },
            { path: '*', element: <Navigate to="/google-accounts" replace /> },
          ],
        },
      ],
      { basename: '/admin' },
    ),
  );
  return (
    <AccountContext.Provider value={{ email, onSignOut }}>
      <RouterProvider router={router} />
    </AccountContext.Provider>
  );
};

export default AdminApp;
