import React from 'react';
import axios from 'axios';
import { useNavigate } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';
import Button from '../../shared/components/Button';
import Input from '../../shared/components/Input';
import Alert from '../../shared/components/Alert';
import LoadingState from '../../shared/components/LoadingState';
import ConfirmationModal from '../../shared/components/ConfirmationModal';
import ChangePasswordModal from '../../shared/components/ChangePasswordModal';
import { userApi } from '../../features/user/user.api';
import type { UserProfile, ConnectedApplication } from '../../features/user/user.types';
import { authApi } from '../../features/auth/auth.api';
import type { UpdateProfilePayload } from '../../features/user/user.types';
import { projectBrand } from '../../config/branding';

const ProfilePage: React.FC = () => {
  const [profile, setProfile] = React.useState<UserProfile | null>(null);
  const navigate = useNavigate();
  const [isLoading, setIsLoading] = React.useState(true);
  const [isSaving, setIsSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [successMessage, setSuccessMessage] = React.useState<string | null>(null);

  const [displayName, setDisplayName] = React.useState('');
  const [avatarUrl, setAvatarUrl] = React.useState('');

  const [isPasswordModalOpen, setIsPasswordModalOpen] = React.useState(false);
  const [isLogoutModalOpen, setIsLogoutModalOpen] = React.useState(false);

  const [connectedApps, setConnectedApps] = React.useState<ConnectedApplication[]>([]);
  const [isLoadingConnectedApps, setIsLoadingConnectedApps] = React.useState(true);
  const [revokingClientId, setRevokingClientId] = React.useState<string | null>(null);

  React.useEffect(() => {
    let isMounted = true;

    const loadInitialProfile = async () => {
      try {
        const data = await userApi.getMe();
        if (isMounted) {
          setProfile(data);
          setDisplayName(data.name || '');
          setAvatarUrl(data.avatar_url || '');
        }
      } catch (err: unknown) {
        if (axios.isAxiosError(err) && err.response?.status === 401) {
          window.location.href = '/login';
          return;
        }
        if (isMounted) {
          setError('Chưa thể tải thông tin tài khoản. Vui lòng thử lại sau.');
        }
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    };

    void loadInitialProfile();

    return () => {
      isMounted = false;
    };
  }, []);

  React.useEffect(() => {
    let isMounted = true;

    const loadConnectedApps = async () => {
      try {
        const applications = await userApi.getConnectedApplications();
        if (isMounted) {
          setConnectedApps(applications);
        }
      } catch {
        // Non-critical: leave the list empty rather than blocking the profile page.
      } finally {
        if (isMounted) {
          setIsLoadingConnectedApps(false);
        }
      }
    };

    void loadConnectedApps();

    return () => {
      isMounted = false;
    };
  }, []);

  const handleRevokeConnectedApp = async (clientId: string) => {
    setRevokingClientId(clientId);
    setError(null);
    try {
      await userApi.revokeConnectedApplication(clientId);
      setConnectedApps((current) => current.filter((app) => app.clientId !== clientId));
    } catch {
      setError('Chưa thể thu hồi kết nối. Vui lòng thử lại.');
    } finally {
      setRevokingClientId(null);
    }
  };

  const fetchProfile = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await userApi.getMe();
      setProfile(data);
      setDisplayName(data.name || '');
      setAvatarUrl(data.avatar_url || '');
    } catch (err: unknown) {
      if (axios.isAxiosError(err) && err.response?.status === 401) {
        window.location.href = '/login';
        return;
      }
      setError('Chưa thể tải thông tin tài khoản. Vui lòng thử lại sau.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleSaveProfile = async () => {
    setIsSaving(true);
    setError(null);
    setSuccessMessage(null);
    try {
      const payload: UpdateProfilePayload = {};
      if (displayName !== profile?.name) payload.name = displayName;
      if (avatarUrl !== profile?.avatar_url) payload.avatar_url = avatarUrl;

      if (Object.keys(payload).length === 0) {
        setSuccessMessage('Không có thông tin thay đổi.');
        setIsSaving(false);
        return;
      }

      await userApi.updateProfile(payload);
      setSuccessMessage('Đã cập nhật thông tin tài khoản.');
      if (profile) {
        setProfile({ ...profile, ...payload });
      }
    } catch {
      setError('Chưa thể cập nhật thông tin tài khoản. Vui lòng thử lại.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleLogoutAll = async () => {
    try {
      await userApi.signOutFromAllSessions();
      await authApi.logout();
      window.location.href = '/login';
    } catch {
      setError('Chưa thể đăng xuất. Vui lòng thử lại.');
    }
  };

  if (isLoading) {
    return <LoadingState />;
  }

  if (!profile) {
    return (
      <div style={{ padding: '2rem', textAlign: 'center' }}>
        <Alert type="error" message={error || 'Không có thông tin tài khoản.'} />
        <Button onClick={fetchProfile} variant="outline" style={{ marginTop: '1rem' }}>
          Tải lại
        </Button>
      </div>
    );
  }

  return (
    <div style={{ width: '100%', maxWidth: '640px', margin: '0 auto' }}>
      <header style={{ marginBottom: '2.5rem' }}>
        <h1 style={{ fontSize: '1.875rem', fontWeight: 800, color: 'var(--color-text-main)', marginBottom: '0.5rem', letterSpacing: '0' }}>
          Thông tin tài khoản
        </h1>
        <p style={{ color: 'var(--color-text-muted)', fontSize: '0.9375rem' }}>
          Quản lý thông tin cá nhân và thiết lập bảo mật tài khoản phần mềm eHub.
        </p>
      </header>

      <div style={{ marginBottom: '1.5rem' }}>
        {error && <Alert type="error" message={error} />}
        {successMessage && <Alert type="success" message={successMessage} title="Đã cập nhật" />}
      </div>

      <section style={{
        backgroundColor: '#ffffff',
        border: '1px solid var(--color-border)',
        borderRadius: 'var(--radius-md)',
        padding: '2rem',
        marginBottom: '2rem',
        boxShadow: 'var(--shadow-sm)'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '1.25rem', marginBottom: '2rem' }}>
          <div style={{
            width: '64px',
            height: '64px',
            borderRadius: 'var(--radius-sm)',
            backgroundColor: '#f3f4f6',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            overflow: 'hidden',
            border: '1px solid var(--color-border)'
          }}>
            {avatarUrl ? (
              <img src={avatarUrl} alt={profile.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
            ) : (
              <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#9ca3af" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path>
                <circle cx="12" cy="7" r="4"></circle>
              </svg>
            )}
          </div>
          <div>
            <h2 style={{ fontSize: '1.25rem', fontWeight: 700, color: 'var(--color-text-main)', margin: 0 }}>
              {profile.name || 'Người dùng chưa cập nhật tên'}
            </h2>
            <p style={{ fontSize: '0.875rem', color: 'var(--color-text-muted)', marginTop: '0.25rem' }}>
              {profile.status === 'active' ? 'Tài khoản đang hoạt động' : 'Tài khoản hạn chế'}
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
          <Input
            label="Họ và tên hiển thị"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            disabled={isSaving}
            placeholder="Họ và tên đầy đủ"
          />

          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
              <label style={{ display: 'block', fontSize: '0.875rem', fontWeight: 600, color: 'var(--color-text-main)' }}>
                Địa chỉ email
              </label>
              <span style={{
                fontSize: '0.75rem',
                fontWeight: 700,
                padding: '0.25rem 0.5rem',
                borderRadius: '9999px',
                backgroundColor: profile.email_verified ? '#dcfce7' : '#fee2e2',
                color: profile.email_verified ? '#166534' : '#991b1b',
                textTransform: 'uppercase'
              }}>
                {profile.email_verified ? 'Đã xác thực' : 'Chưa xác thực'}
              </span>
            </div>
            <Input
              value={profile.email}
              readOnly
              style={{ backgroundColor: '#f9fafb', cursor: 'not-allowed', color: '#6b7280' }}
            />
          </div>

          <Input
            label="Liên kết ảnh đại diện"
            value={avatarUrl}
            onChange={(e) => setAvatarUrl(e.target.value)}
            disabled={isSaving}
            placeholder="https://example.com/photo.jpg"
          />

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
            <Input
              label="Mã định danh (sub)"
              value={profile.sub}
              readOnly
              style={{ backgroundColor: '#f9fafb', cursor: 'not-allowed', color: '#6b7280', fontSize: '0.75rem' }}
            />
            <Input
              label="Trạng thái tài khoản"
              value={profile.status === 'active' ? 'ĐANG HOẠT ĐỘNG' : profile.status.toUpperCase()}
              readOnly
              style={{ backgroundColor: '#f9fafb', cursor: 'not-allowed', color: '#6b7280' }}
            />
          </div>

          <Button
            onClick={handleSaveProfile}
            isLoading={isSaving}
            style={{ marginTop: '0.5rem', backgroundColor: 'var(--color-text-main)' }}
          >
            Lưu thay đổi
          </Button>
        </div>
      </section>

      <section style={{ display: 'flex', flexDirection: 'column', gap: '1rem', marginBottom: '3rem' }}>
        {profile.isAdmin && (
          <Button
            onClick={() => navigate('/admin/overview')}
            style={{
              justifyContent: 'center',
              fontWeight: 700,
              backgroundColor: 'var(--color-text-main)',
              color: '#ffffff',
              border: 'none'
            }}
          >
            <ShieldCheck size={18} style={{ marginRight: '0.75rem' }} />
            Trang quản trị
          </Button>
        )}

        <Button
          variant="outline"
          onClick={() => setIsPasswordModalOpen(true)}
          style={{ justifyContent: 'center', fontWeight: 700, color: 'var(--color-text-main)', borderColor: 'var(--color-border)' }}
        >
          Đổi mật khẩu
        </Button>

        <Button
          variant="outline"
          onClick={() => setIsLogoutModalOpen(true)}
          style={{ justifyContent: 'center', fontWeight: 700, color: '#dc2626', borderColor: '#fee2e2' }}
        >
          Đăng xuất khỏi tất cả phiên
        </Button>
      </section>

      <section style={{
        borderTop: '1px solid var(--color-border)',
        paddingTop: '2rem'
      }}>
        <h3 style={{ fontSize: '1.125rem', fontWeight: 700, color: 'var(--color-text-main)', marginBottom: '1rem' }}>
          Dịch vụ đã kết nối
        </h3>
        {isLoadingConnectedApps ? (
          <div style={{
            padding: '2rem',
            backgroundColor: '#f9fafb',
            borderRadius: 'var(--radius-md)',
            textAlign: 'center',
            border: '1px dashed var(--color-border)'
          }}>
            <p style={{ color: 'var(--color-text-muted)', fontSize: '0.875rem', margin: 0 }}>
              Đang tải danh sách dịch vụ...
            </p>
          </div>
        ) : connectedApps.length === 0 ? (
          <div style={{
            padding: '2rem',
            backgroundColor: '#f9fafb',
            borderRadius: 'var(--radius-md)',
            textAlign: 'center',
            border: '1px dashed var(--color-border)'
          }}>
            <p style={{ color: 'var(--color-text-muted)', fontSize: '0.875rem', margin: 0 }}>
              Chưa có dịch vụ nào được kết nối.
            </p>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            {connectedApps.map((app) => (
              <div
                key={app.clientId}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: '1rem',
                  padding: '1rem 1.25rem',
                  backgroundColor: '#ffffff',
                  border: '1px solid var(--color-border)',
                  borderRadius: 'var(--radius-md)',
                  overflow: 'hidden'
                }}
              >
                <div style={{ minWidth: 0, flex: '1 1 auto' }}>
                  <p style={{ fontWeight: 700, color: 'var(--color-text-main)', margin: 0 }}>{app.clientName}</p>
                  <p style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)', margin: '0.25rem 0 0' }}>
                    Quyền: {app.grantedScopes.join(', ') || '(không có scope)'}
                  </p>
                  <p style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)', margin: '0.25rem 0 0' }}>
                    Kết nối từ: {new Date(app.grantedAt).toLocaleString('vi-VN')}
                  </p>
                </div>
                <Button
                  variant="outline"
                  isLoading={revokingClientId === app.clientId}
                  onClick={() => handleRevokeConnectedApp(app.clientId)}
                  style={{ color: '#dc2626', borderColor: '#fee2e2', width: 'auto', flexShrink: 0 }}
                >
                  Thu hồi
                </Button>
              </div>
            ))}
          </div>
        )}
      </section>

      <ChangePasswordModal
        isOpen={isPasswordModalOpen}
        onClose={() => setIsPasswordModalOpen(false)}
        onSuccess={setSuccessMessage}
      />

      <ConfirmationModal
        isOpen={isLogoutModalOpen}
        onClose={() => setIsLogoutModalOpen(false)}
        onConfirm={handleLogoutAll}
        title="Đăng xuất khỏi tất cả phiên?"
        body={`Thao tác này sẽ kết thúc các phiên đăng nhập hiện tại trên trình duyệt và thiết bị khác. Bạn cần đăng nhập lại để tiếp tục sử dụng ${projectBrand.name}.`}
        confirmLabel="Đăng xuất tất cả phiên"
        variant="danger"
      />
    </div>
  );
};

export default ProfilePage;
