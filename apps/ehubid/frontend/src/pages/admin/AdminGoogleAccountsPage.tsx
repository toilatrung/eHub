import React, { useCallback, useEffect, useState } from 'react';
import { adminApi } from '../../features/admin/admin.api';
import type { AdminUserView, GoogleAccountView } from '../../features/admin/admin.types';

const cell: React.CSSProperties = { padding: '0.875rem 1.25rem', textAlign: 'left' };
const card: React.CSSProperties = {
  backgroundColor: 'var(--color-surface)',
  border: '1px solid var(--color-border)',
  borderRadius: 'var(--radius-md)',
  marginBottom: '2rem',
  overflow: 'auto',
};
const field: React.CSSProperties = {
  padding: '0.625rem',
  borderRadius: 'var(--radius-sm)',
  border: '1px solid var(--color-border)',
};

const AdminGoogleAccountsPage: React.FC = () => {
  const [accounts, setAccounts] = useState<GoogleAccountView[]>([]);
  const [users, setUsers] = useState<AdminUserView[]>([]);
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [nextAccounts, nextUsers] = await Promise.all([
        adminApi.listGoogleAccounts(),
        adminApi.listUsers(),
      ]);
      setAccounts(nextAccounts);
      setUsers(nextUsers);
      setError(null);
    } catch {
      setError('Chưa tải được danh sách. Vui lòng kiểm tra kết nối và quyền quản trị.');
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const run = async (action: () => Promise<void>) => {
    try {
      await action();
      await load();
    } catch {
      setError('Thao tác chưa thực hiện được. Vui lòng thử lại.');
    }
  };

  const addAccount = (event: React.FormEvent) => {
    event.preventDefault();
    void run(async () => {
      await adminApi.createGoogleAccount(email);
      setEmail('');
    });
  };

  return (
    <div>
      <h1 style={{ fontSize: '2rem', fontWeight: 800, margin: '0 0 0.5rem' }}>Tài khoản Google</h1>
      <p style={{ color: 'var(--color-text-subtle)', marginTop: 0 }}>
        Gán tài khoản Google cho người dùng. Khi họ đăng nhập eGovAI, lõi AI (agy) tự đăng nhập tài
        khoản đó. Để nạp phiên: đăng nhập tài khoản Google trên eGovAI, rồi dùng tài khoản quản trị
        bấm “Nạp phiên Google lên eHub ID” trong Cài đặt.
      </p>
      {error && <p style={{ color: 'var(--color-error)' }}>{error}</p>}

      <form onSubmit={addAccount} style={{ display: 'flex', gap: '0.75rem', marginBottom: '1.5rem' }}>
        <input
          required
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="taikhoan@gmail.com"
          style={{ ...field, width: '320px' }}
        />
        <button type="submit" style={{ ...field, cursor: 'pointer', fontWeight: 600 }}>
          Thêm tài khoản
        </button>
      </form>

      <div style={card}>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr>
              <th style={cell}>Email Google</th>
              <th style={cell}>Phiên agy</th>
              <th style={cell}>Số người dùng</th>
              <th style={cell} />
            </tr>
          </thead>
          <tbody>
            {accounts.map((account) => (
              <tr key={account.email}>
                <td style={cell}>{account.email}</td>
                <td style={cell}>
                  {account.hasCredential
                    ? `Đã nạp ${new Date(account.credentialUpdatedAt ?? '').toLocaleString('vi-VN')}`
                    : 'Chưa nạp'}
                </td>
                <td style={cell}>{account.userSubs.length}</td>
                <td style={cell}>
                  <button
                    onClick={() => {
                      if (window.confirm(`Xoá ${account.email} và phiên đã lưu?`)) {
                        void run(() => adminApi.deleteGoogleAccount(account.email));
                      }
                    }}
                    style={{ ...field, cursor: 'pointer', color: 'var(--color-error)' }}
                  >
                    Xoá
                  </button>
                </td>
              </tr>
            ))}
            {accounts.length === 0 && (
              <tr>
                <td style={cell} colSpan={4}>
                  Chưa có tài khoản Google nào.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div style={card}>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr>
              <th style={cell}>Người dùng</th>
              <th style={cell}>Tài khoản Google được gán</th>
            </tr>
          </thead>
          <tbody>
            {users.map((user) => (
              <tr key={user.sub}>
                <td style={cell}>
                  {user.name ?? user.email}
                  <div style={{ fontSize: '0.75rem', color: 'var(--color-text-subtle)' }}>
                    {user.email}
                  </div>
                </td>
                <td style={cell}>
                  <select
                    value={accounts.find((a) => a.userSubs.includes(user.sub))?.email ?? ''}
                    onChange={(e) =>
                      void run(() => adminApi.assignGoogleAccount(user.sub, e.target.value || null))
                    }
                    style={{ ...field, minWidth: '280px' }}
                  >
                    <option value="">Không gán</option>
                    {accounts.map((account) => (
                      <option key={account.email} value={account.email}>
                        {account.email}
                      </option>
                    ))}
                  </select>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default AdminGoogleAccountsPage;
