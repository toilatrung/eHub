import React, { useEffect, useState } from 'react';
import { adminApi } from '../../features/admin/admin.api';
import { ShieldCheck, RefreshCw, CheckCircle2 } from 'lucide-react';
import type { JwksResponse } from '../../features/admin/admin.types';

const AdminKeysPage: React.FC = () => {
  const [jwks, setJwks] = useState<JwksResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchKeys = async () => {
      try {
        const data = await adminApi.getJwks();
        setJwks(data);
      } catch {
        console.error('Không thể tải JWKS');
      } finally {
        setLoading(false);
      }
    };
    fetchKeys();
  }, []);

  return (
    <div className="admin-keys">
      <header style={{ marginBottom: '2.5rem' }}>
        <h1 style={{ fontSize: '2rem', fontWeight: 800, color: 'var(--color-text-main)', margin: '0 0 0.5rem 0' }}>Quản lý khóa ký</h1>
        <p style={{ color: 'var(--color-text-subtle)', margin: 0 }}>Theo dõi khóa ký OIDC công khai và trạng thái JWKS.</p>
      </header>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.5rem', marginBottom: '2rem' }}>
        <div style={{
          backgroundColor: 'var(--color-surface)',
          padding: '1.5rem',
          borderRadius: 'var(--radius-md)',
          border: '1px solid var(--color-border)'
        }}>
          <h3 style={{ fontSize: '1rem', fontWeight: 700, margin: '0 0 1rem 0', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <ShieldCheck size={18} color="var(--color-success)" />
            Khóa ký đang công bố
          </h3>
          <div style={{ fontSize: '2.5rem', fontWeight: 800, color: 'var(--color-text-main)' }}>
            {loading ? '...' : jwks?.keys?.length || 0}
          </div>
          <p style={{ margin: '0.5rem 0 0 0', fontSize: '0.875rem', color: 'var(--color-text-subtle)' }}>
            Tổng số khóa công khai hiện có trong JWKS.
          </p>
        </div>

        <div style={{
          backgroundColor: 'var(--color-surface)',
          padding: '1.5rem',
          borderRadius: 'var(--radius-md)',
          border: '1px solid var(--color-border)',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center'
        }}>
          <button disabled style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '0.75rem',
            padding: '1rem',
            backgroundColor: 'var(--color-bg-subtle)',
            color: 'var(--color-text-main)',
            border: '1px solid var(--color-border)',
            borderRadius: 'var(--radius-sm)',
            fontWeight: 600,
            cursor: 'not-allowed',
            opacity: 0.7
          }}>
            <RefreshCw size={18} />
            Luân chuyển khóa ký
          </button>
          <p style={{ margin: '0.75rem 0 0 0', fontSize: '0.75rem', color: 'var(--color-text-subtle)', textAlign: 'center' }}>
            Chức năng luân chuyển khóa thủ công chưa được mở.
          </p>
        </div>
      </div>

      <section>
        <h3 style={{ fontSize: '1.125rem', fontWeight: 700, color: 'var(--color-text-main)', marginBottom: '1.5rem' }}>Bộ khóa công khai (JWKS)</h3>
        <div style={{
          backgroundColor: 'var(--color-surface)',
          padding: '1.5rem',
          borderRadius: 'var(--radius-md)',
          border: '1px solid var(--color-border)',
          fontFamily: 'monospace',
          fontSize: '0.8125rem',
          color: 'var(--color-text-subtle)',
          whiteSpace: 'pre-wrap',
          overflowX: 'auto',
          maxHeight: '400px'
        }}>
          {loading ? 'Đang tải khóa công khai...' : JSON.stringify(jwks, null, 2)}
        </div>
        <div style={{ marginTop: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem', color: 'var(--color-success)', fontSize: '0.8125rem', fontWeight: 600 }}>
          <CheckCircle2 size={14} />
          <span>Màn hình này không hiển thị vật liệu khóa riêng tư.</span>
        </div>
      </section>
    </div>
  );
};

export default AdminKeysPage;
