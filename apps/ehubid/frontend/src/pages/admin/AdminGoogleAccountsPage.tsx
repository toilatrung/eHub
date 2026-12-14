import React, { useCallback, useEffect, useState } from 'react';
import { adminApi, type EnrollStep } from '../../features/admin/admin.api';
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
  const [adding, setAdding] = useState<string | null>(null);
  const [step, setStep] = useState<EnrollStep>(null);
  const [code, setCode] = useState('');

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
      await adminApi.enrollGoogleAccount(accountEmail, setStep);
      setEmail('');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Chưa thêm được tài khoản.');
    } finally {
      setAdding(null);
    }
  };

  const addAccount = (event: React.FormEvent) => {
    event.preventDefault();
    void enroll(email.trim());
  };

  const answer = (value: string) => {
    setStep(null);
    setCode('');
    adminApi.answerEnrollment(value).catch((err: unknown) => {
      setError(err instanceof Error ? err.message : 'Chưa gửi được cho công cụ.');
    });
  };

  return (
    <div>
      <h1 style={{ fontSize: '2rem', fontWeight: 800, margin: '0 0 0.5rem' }}>Tài khoản Google</h1>
      <p style={{ color: 'var(--color-text-subtle)', marginTop: 0 }}>
        Thêm tài khoản Google rồi gán cho người dùng. Cần chạy công cụ tạo phiên trên máy này: trình
        duyệt sẽ mở trang đăng nhập Google, mã xác thực và bước xác nhận làm ngay tại đây. Tài khoản chỉ được lưu khi
        phiên đã gửi lên thành công; eHub ID không nhận mật khẩu Google.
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
        <button
          type="submit"
          disabled={adding !== null}
          style={{ ...field, cursor: 'pointer', fontWeight: 600 }}
        >
          {adding !== null ? 'Đang chờ đăng nhập…' : 'Thêm tài khoản Google'}
        </button>
      </form>

      {step === 'code' && (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            answer(code.trim());
          }}
          style={{ ...card, padding: '1.25rem', display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}
        >
          <input
            required
            autoFocus
            autoComplete="off"
            aria-label="Mã xác thực"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="Dán mã xác thực Google vào đây"
            style={{ ...field, width: '420px' }}
          />
          <button type="submit" style={{ ...field, cursor: 'pointer', fontWeight: 600 }}>
            Gửi mã
          </button>
        </form>
      )}
      {step === 'confirm' && (
        <div style={{ ...card, padding: '1.25rem' }}>
          <p style={{ marginTop: 0 }}>Bạn vừa đăng nhập đúng tài khoản {adding}?</p>
          <button
            onClick={() => answer('yes')}
            style={{ ...field, cursor: 'pointer', fontWeight: 600, marginRight: '0.5rem' }}
          >
            Đúng, lưu lên eHub ID
          </button>
          <button onClick={() => answer('no')} style={{ ...field, cursor: 'pointer' }}>
            Huỷ
          </button>
        </div>
      )}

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
                    onClick={() => void enroll(account.email)}
                    disabled={adding !== null}
                    style={{ ...field, cursor: 'pointer', marginRight: '0.5rem' }}
                  >
                    Nạp lại
                  </button>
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
