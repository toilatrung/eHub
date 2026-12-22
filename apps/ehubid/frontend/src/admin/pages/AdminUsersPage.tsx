import React, { useEffect, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { Pager, usePaged } from '../listing';
import { adminApi } from '../api/admin.api';
import type { AdminUserView } from '../api/admin.types';
import { Plus, AlertCircle, Search, ShieldAlert } from 'lucide-react';
import {
  emptyOrgDraft,
  orgChangesFor,
  orgDraftFrom,
  orgValuesForCreate,
  type OrgDraft,
  type OrgFieldKey,
} from '../orgFields';
import OrgFieldsForm from './OrgFieldsForm';

const AdminUsersPage: React.FC = () => {
  const [users, setUsers] = useState<AdminUserView[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newUserData, setNewUserData] = useState({ email: '', name: '', password: '', emailVerified: true });
  const [newUserOrg, setNewUserOrg] = useState<OrgDraft>(emptyOrgDraft);

  const [editing, setEditing] = useState<AdminUserView | null>(null);
  const [editOrg, setEditOrg] = useState<OrgDraft>(emptyOrgDraft);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let isMounted = true;

    const loadInitialUsers = async () => {
      try {
        const data = await adminApi.listUsers();
        if (isMounted) {
          setUsers(data);
        }
      } catch {
        if (isMounted) {
          setError('Chưa thể tải danh bạ người dùng. Vui lòng kiểm tra kết nối API quản trị.');
        }
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    };

    void loadInitialUsers();

    return () => {
      isMounted = false;
    };
  }, []);

  const refreshUsers = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await adminApi.listUsers();
      setUsers(data);
    } catch {
      setError('Chưa thể tải danh bạ người dùng. Vui lòng kiểm tra kết nối API quản trị.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await adminApi.createUser({
        email: newUserData.email,
        name: newUserData.name,
        password: newUserData.password,
        email_verified: newUserData.emailVerified,
        ...orgValuesForCreate(newUserOrg)
      });
      setShowCreateModal(false);
      setNewUserOrg(emptyOrgDraft());
      refreshUsers();
    } catch {
      alert('Chưa thể cấp tài khoản. Vui lòng bảo đảm email chưa được sử dụng.');
    }
  };

  const openOrgEditor = (user: AdminUserView) => {
    setEditing(user);
    setEditOrg(orgDraftFrom(user));
  };

  const handleSaveOrg = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    const changes = orgChangesFor(editing, editOrg);
    if (Object.keys(changes).length === 0) {
      setEditing(null);
      return;
    }
    setSaving(true);
    try {
      await adminApi.updateUserProfile(editing.sub, changes);
      setEditing(null);
      void refreshUsers();
    } catch {
      alert('Chưa thể lưu thông tin cơ quan. Vui lòng thử lại.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (sub: string, currentStatus: string) => {
    const isActive = currentStatus === 'active';
    if (!window.confirm(`Bạn có chắc chắn muốn ${isActive ? 'khóa' : 'mở khóa'} tài khoản này?`)) return;

    try {
      if (isActive) {
        await adminApi.disableUser(sub);
      } else {
        await adminApi.enableUser(sub);
      }
      refreshUsers();
    } catch {
      alert('Chưa thể cập nhật trạng thái tài khoản.');
    }
  };

  const handlePurgeUnverified = async () => {
    if (!window.confirm('THAO TÁC QUAN TRỌNG: Hệ thống sẽ xóa vĩnh viễn tất cả tài khoản chưa xác thực email. Bạn có chắc chắn tiếp tục?')) return;
    try {
      const result = await adminApi.purgeUnverifiedUsers();
      alert(`Đã xóa ${result.deletedCount} tài khoản chưa xác thực khỏi danh bạ hệ thống.`);
      refreshUsers();
    } catch {
      alert('Chưa thể thực hiện thao tác xóa tài khoản chưa xác thực.');
    }
  };

  const [query, setQuery] = useState('');
  const [only, setOnly] = useState('all');
  const needle = query.trim().toLowerCase();
  const paged = usePaged(
    users.filter(
      (u) =>
        `${u.name ?? ''} ${u.email}`.toLowerCase().includes(needle) &&
        (only === 'all' || (u.status === 'active') === (only === 'active')),
    ),
  );
  const report = useOutletContext<(count: number) => void>();
  useEffect(() => report(users.length), [users.length, report]);

  return (
    <div className="admin-users">
      <header style={{ marginBottom: '2.5rem', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
        <div>
          <h1 style={{ fontSize: '2rem', fontWeight: 800, color: 'var(--color-text-main)', margin: '0 0 0.5rem 0' }}>Quản lý người dùng</h1>
          <p style={{ color: 'var(--color-text-subtle)', margin: 0 }}>Rà soát và quản lý tài khoản sử dụng phần mềm eHub.</p>
        </div>
        <div style={{ display: 'flex', gap: '0.75rem' }}>
          <button
            onClick={handlePurgeUnverified}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
              padding: '0.75rem 1.25rem',
              backgroundColor: 'transparent',
              color: 'var(--color-error)',
              border: '1px solid var(--color-error)',
              borderRadius: 'var(--radius-sm)',
              fontWeight: 600,
              cursor: 'pointer'
            }}
          >
            <ShieldAlert size={18} />
            Xóa tài khoản chưa xác thực
          </button>
          <button
            onClick={() => setShowCreateModal(true)}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
              padding: '0.75rem 1.25rem',
              backgroundColor: 'var(--color-primary)',
              color: 'white',
              border: 'none',
              borderRadius: 'var(--radius-sm)',
              fontWeight: 600,
              cursor: 'pointer'
            }}
          >
            <Plus size={18} />
            Cấp tài khoản mới
          </button>
        </div>
      </header>

      {error ? (
        <div style={{
          backgroundColor: 'var(--color-warning-bg)',
          border: '1px solid var(--color-warning-border)',
          padding: '1.25rem',
          borderRadius: 'var(--radius-sm)',
          display: 'flex',
          gap: '1rem',
          color: 'var(--color-warning)'
        }}>
          <AlertCircle size={20} />
          <p style={{ fontSize: '0.9375rem', margin: 0, fontWeight: 500 }}>{error}</p>
        </div>
      ) : isLoading ? (
        <div style={{ padding: '4rem', textAlign: 'center', color: 'var(--color-text-subtle)' }}>
          <div className="spinner" style={{ margin: '0 auto 1rem' }}></div>
          <p>Đang tải danh bạ người dùng...</p>
        </div>
      ) : (
        <>
        <div className="adm-card">
          <div className="adm-toolbar">
            <label className="adm-search">
              <Search size={15} aria-hidden />
              <input
                aria-label="Tìm người dùng"
                placeholder="Tìm tên hoặc email"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </label>
            <select aria-label="Lọc theo trạng thái" value={only} onChange={(e) => setOnly(e.target.value)}>
              <option value="all">Mọi trạng thái</option>
              <option value="active">Đang hoạt động</option>
              <option value="disabled">Đã khóa</option>
            </select>
          </div>
          <div className="adm-panel">
            <table className="adm-table">
              <thead>
                <tr>
                  <th>Họ và tên</th>
                  <th>Email</th>
                  <th>Cơ quan</th>
                  <th>Xác thực</th>
                  <th>Trạng thái</th>
                  <th>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {paged.rows.map((user) => (
                  <tr key={user.sub}>
                    <td title={user.sub}>{user.name || 'Chưa cập nhật'}</td>
                    <td>{user.email}</td>
                    <td title={user.parent_agency}>
                      {[user.agency_name, user.department].filter(Boolean).join(' · ') || 'Chưa khai báo'}
                    </td>
                    <td>{user.email_verified ? 'Đã xác thực' : 'Chưa'}</td>
                    <td>
                      <span className={`adm-badge ${user.status === 'active' ? 'ok' : 'missing'}`}>
                        {user.status === 'active' ? 'Hoạt động' : 'Đã khóa'}
                      </span>
                    </td>
                    <td>
                      <button type="button" className="adm-action" onClick={() => openOrgEditor(user)}>
                        Thông tin cơ quan
                      </button>{' '}
                      <button
                        type="button"
                        className="adm-action"
                        onClick={() => handleToggleStatus(user.sub, user.status)}
                      >
                        {user.status === 'active' ? 'Khóa' : 'Mở khóa'}
                      </button>
                    </td>
                  </tr>
                ))}
                {paged.rows.length === 0 && (
                  <tr>
                    <td colSpan={6}>Không có người dùng nào khớp.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
        <Pager {...paged} />
        </>
      )}

      {showCreateModal && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: '1rem' }}>
          <div style={{ backgroundColor: 'var(--color-surface)', width: '100%', maxWidth: '640px', maxHeight: '92vh', overflowY: 'auto', borderRadius: 'var(--radius-md)' }}>
            <div style={{ padding: '1.5rem', borderBottom: '1px solid var(--color-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h2 style={{ fontSize: '1.25rem', fontWeight: 700, margin: 0 }}>Cấp tài khoản phần mềm eHub</h2>
              <button onClick={() => setShowCreateModal(false)} style={{ background: 'none', border: 'none', fontSize: '1.5rem', cursor: 'pointer' }}>&times;</button>
            </div>

            <form onSubmit={handleCreateUser} style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.875rem', fontWeight: 600, marginBottom: '0.5rem' }}>Họ và tên</label>
                <input
                  required
                  value={newUserData.name}
                  onChange={e => setNewUserData({...newUserData, name: e.target.value})}
                  placeholder="Nguyễn Văn A"
                  style={{ width: '100%', padding: '0.75rem', borderRadius: 'var(--radius-sm)', border: '1px solid var(--color-border)' }}
                />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.875rem', fontWeight: 600, marginBottom: '0.5rem' }}>Địa chỉ email</label>
                <input
                  required
                  type="email"
                  value={newUserData.email}
                  onChange={e => setNewUserData({...newUserData, email: e.target.value})}
                  placeholder="nguoidung@ehub.local"
                  style={{ width: '100%', padding: '0.75rem', borderRadius: 'var(--radius-sm)', border: '1px solid var(--color-border)' }}
                />
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                <input
                  type="checkbox"
                  id="emailVerified"
                  checked={newUserData.emailVerified}
                  onChange={e => setNewUserData({...newUserData, emailVerified: e.target.checked})}
                />
                <label htmlFor="emailVerified" style={{ margin: 0, fontWeight: 500, cursor: 'pointer' }}>Đánh dấu email đã xác thực</label>
              </div>
              <input
                required
                type="password"
                minLength={12}
                autoComplete="new-password"
                value={newUserData.password}
                onChange={e => setNewUserData({...newUserData, password: e.target.value})}
                placeholder="Mật khẩu tạm (ít nhất 12 ký tự)"
                style={{ width: '100%', padding: '0.75rem', borderRadius: 'var(--radius-sm)', border: '1px solid var(--color-border)' }}
              />
              <details>
                <summary style={{ cursor: 'pointer', fontSize: '0.875rem', fontWeight: 600, marginBottom: '0.75rem' }}>
                  Thông tin cơ quan (tùy chọn, ứng dụng sẽ tự điền vào hồ sơ đơn vị)
                </summary>
                <OrgFieldsForm value={newUserOrg} onChange={(key: OrgFieldKey, v) => setNewUserOrg({ ...newUserOrg, [key]: v })} />
              </details>
              <button type="submit" style={{ marginTop: '0.5rem', padding: '0.875rem', backgroundColor: 'var(--color-primary)', color: 'white', border: 'none', borderRadius: 'var(--radius-sm)', fontWeight: 600, cursor: 'pointer' }}>Cấp tài khoản</button>
            </form>
          </div>
        </div>
      )}

      {editing && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: '1rem' }}>
          <div style={{ backgroundColor: 'var(--color-surface)', width: '100%', maxWidth: '640px', maxHeight: '92vh', overflowY: 'auto', borderRadius: 'var(--radius-md)' }}>
            <div style={{ padding: '1.5rem', borderBottom: '1px solid var(--color-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <h2 style={{ fontSize: '1.25rem', fontWeight: 700, margin: 0 }}>Thông tin cơ quan</h2>
                <p style={{ margin: '0.25rem 0 0', fontSize: '0.875rem', color: 'var(--color-text-subtle)' }}>
                  {editing.name || editing.email}
                </p>
              </div>
              <button onClick={() => setEditing(null)} style={{ background: 'none', border: 'none', fontSize: '1.5rem', cursor: 'pointer' }}>&times;</button>
            </div>
            <form onSubmit={handleSaveOrg} style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              <p style={{ margin: 0, fontSize: '0.875rem', color: 'var(--color-text-subtle)' }}>
                Ứng dụng eGovAI đọc các thông tin này khi người dùng đăng nhập để điền hồ sơ đơn vị. Để trống một ô để xóa giá trị đó.
              </p>
              <OrgFieldsForm value={editOrg} onChange={(key: OrgFieldKey, v) => setEditOrg({ ...editOrg, [key]: v })} />
              <button type="submit" disabled={saving} style={{ padding: '0.875rem', backgroundColor: 'var(--color-primary)', color: 'white', border: 'none', borderRadius: 'var(--radius-sm)', fontWeight: 600, cursor: 'pointer', opacity: saving ? 0.7 : 1 }}>
                {saving ? 'Đang lưu…' : 'Lưu thông tin'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminUsersPage;
