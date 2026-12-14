import React, { useCallback, useEffect, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { Plus, Search } from 'lucide-react';
import { Pager, usePaged } from '../listing';
import { adminApi } from '../api/admin.api';
import type { AdminUserView, GoogleAccountView } from '../api/admin.types';

const AdminGoogleAccountsPage: React.FC = () => {
  const [accounts, setAccounts] = useState<GoogleAccountView[]>([]);
  const [users, setUsers] = useState<AdminUserView[]>([]);
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState<string | null>(null);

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

  // Tài khoản chỉ được lưu khi công cụ trên máy này đăng nhập xong và gửi phiên lên.
  const enroll = async (accountEmail: string) => {
    setAdding(accountEmail);
    setError(null);
    try {
      await adminApi.enrollGoogleAccount(accountEmail);
      setEmail('');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Chưa thêm được tài khoản.');
    } finally {
      setAdding(null);
    }
  };

  const [query, setQuery] = useState('');
  const [only, setOnly] = useState('all');
  const paged = usePaged(
    accounts.filter(
      (a) =>
        a.email.includes(query.trim().toLowerCase()) &&
        (only === 'all' || a.hasCredential === (only === 'ready')),
    ),
  );
  const report = useOutletContext<(count: number) => void>();
  useEffect(() => report(accounts.length), [accounts.length, report]);

  const nameOf = (sub: string) => {
    const user = users.find((u) => u.sub === sub);
    return user?.name ?? user?.email ?? sub;
  };

  return (
    <div>
      <header>
        <form
          className="adm-add"
          onSubmit={(event) => {
            event.preventDefault();
            void enroll(email.trim());
          }}
        >
          <input
            required
            type="email"
            aria-label="Email Google"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="taikhoan@gmail.com"
          />
          <button type="submit" className="adm-btn primary" disabled={adding !== null}>
            <Plus size={15} aria-hidden /> Thêm tài khoản Google
          </button>
        </form>
      </header>

      {adding !== null && (
        <div className="adm-note" role="status">
          Đang thêm {adding}. Làm tiếp ở cửa sổ “Tạo phiên Google” trên máy này.
        </div>
      )}
      {error && (
        <div className="adm-note error" role="alert">
          {error}
        </div>
      )}

      <div className="adm-card">
      <div className="adm-toolbar">
        <label className="adm-search">
          <Search size={15} aria-hidden />
          <input
            aria-label="Tìm email"
            placeholder="Tìm email"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <select aria-label="Lọc theo phiên" value={only} onChange={(e) => setOnly(e.target.value)}>
          <option value="all">Mọi phiên</option>
          <option value="ready">Sẵn sàng</option>
          <option value="missing">Chưa có phiên</option>
        </select>
      </div>
      <div className="adm-panel">
        <table className="adm-table">
          <thead>
            <tr>
              <th>Email Google</th>
              <th>Phiên agy</th>
              <th>Người dùng được gán</th>
              <th>Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {paged.rows.map((account) => (
              <tr key={account.email}>
                <td>
                  <div className="adm-email">{account.email}</div>
                </td>
                <td>
                  {account.hasCredential ? (
                    <span
                      className="adm-badge ok"
                      title={new Date(account.credentialUpdatedAt ?? '').toLocaleString('vi-VN')}
                    >
                      Sẵn sàng
                    </span>
                  ) : (
                    <span className="adm-badge missing">Chưa có phiên</span>
                  )}
                </td>
                <td>
                  <div className="adm-chips">
                    {account.userSubs.map((sub) => (
                      <span key={sub} className="adm-chip">
                        {nameOf(sub)}
                        <button
                          type="button"
                          aria-label={`Bỏ gán ${nameOf(sub)}`}
                          onClick={() => void run(() => adminApi.assignGoogleAccount(sub, null))}
                        >
                          ×
                        </button>
                      </span>
                    ))}
                    <select
                      aria-label={`Gán người dùng cho ${account.email}`}
                      value=""
                      onChange={(e) =>
                        void run(() => adminApi.assignGoogleAccount(e.target.value, account.email))
                      }
                    >
                      <option value="">+ Gán người dùng</option>
                      {users
                        .filter((user) => !account.userSubs.includes(user.sub))
                        .map((user) => (
                          <option key={user.sub} value={user.sub}>
                            {user.name ?? user.email} ({user.email})
                          </option>
                        ))}
                    </select>
                  </div>
                </td>
                <td>
                  <div className="adm-actions">
                    <button
                      type="button"
                      className="adm-btn"
                      disabled={adding !== null}
                      onClick={() => void enroll(account.email)}
                    >
                      {account.hasCredential ? 'Nạp lại' : 'Tạo phiên'}
                    </button>
                    <button
                      type="button"
                      className="adm-btn danger"
                      onClick={() => {
                        if (window.confirm(`Xoá ${account.email} và phiên đã lưu?`)) {
                          void run(() => adminApi.deleteGoogleAccount(account.email));
                        }
                      }}
                    >
                      Xoá
                    </button>
                  </div>
                </td>
              </tr>
            ))}
            {paged.rows.length === 0 && (
              <tr>
                <td colSpan={4}>
                  {accounts.length === 0 ? 'Chưa có tài khoản. Nhập email Google ở trên để thêm.' : 'Không có dòng nào khớp.'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      </div>
      <Pager {...paged} />
    </div>
  );
};

export default AdminGoogleAccountsPage;
