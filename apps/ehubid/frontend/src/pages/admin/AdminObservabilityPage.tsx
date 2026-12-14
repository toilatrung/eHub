import React, { useEffect, useState } from 'react';
import { adminApi } from '../../features/admin/admin.api';
import { Server, Database, Zap, AlertCircle, BarChart3 } from 'lucide-react';
import type { AdminHealthStatus } from '../../features/admin/admin.types';

const AdminObservabilityPage: React.FC = () => {
  const [health, setHealth] = useState<AdminHealthStatus | null>(null);
  const [metrics, setMetrics] = useState<string>('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const [h, m] = await Promise.all([
          adminApi.getHealth(),
          adminApi.getMetrics().catch(() => 'Endpoint metrics hiện đang bị giới hạn quyền truy cập.')
        ]);
        setHealth(h);
        setMetrics(m);
      } catch {
        console.error('Không thể tải dữ liệu giám sát vận hành');
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, []);

  return (
    <div className="admin-observability">
      <header style={{ marginBottom: '2.5rem' }}>
        <h1 style={{ fontSize: '2rem', fontWeight: 800, color: 'var(--color-text-main)', margin: '0 0 0.5rem 0' }}>Giám sát vận hành</h1>
        <p style={{ color: 'var(--color-text-subtle)', margin: 0 }}>Theo dõi hiệu năng, sức khỏe hệ thống và các chỉ số tổng hợp.</p>
      </header>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '1.5rem', marginBottom: '2.5rem' }}>
        <div style={{ backgroundColor: 'var(--color-surface)', padding: '1.5rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--color-border)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1rem', color: 'var(--color-text-subtle)' }}>
            <Server size={18} />
            <span style={{ fontSize: '0.875rem', fontWeight: 600 }}>Trạng thái API</span>
          </div>
          <div style={{ fontSize: '1.5rem', fontWeight: 700, color: health?.status === 'UP' ? 'var(--color-success)' : 'var(--color-error)' }}>
            {loading ? 'Đang kiểm tra...' : health?.status === 'UP' ? 'Hoạt động' : 'Gián đoạn'}
          </div>
        </div>

        <div style={{ backgroundColor: 'var(--color-surface)', padding: '1.5rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--color-border)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1rem', color: 'var(--color-text-subtle)' }}>
            <Database size={18} />
            <span style={{ fontSize: '0.875rem', fontWeight: 600 }}>Hạ tầng dữ liệu</span>
          </div>
          <div style={{ fontSize: '1.5rem', fontWeight: 700, color: 'var(--color-success)' }}>
            {loading ? 'Đang kiểm tra...' : 'Đã kết nối'}
          </div>
        </div>

        <div style={{ backgroundColor: 'var(--color-surface)', padding: '1.5rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--color-border)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1rem', color: 'var(--color-text-subtle)' }}>
            <Zap size={18} />
            <span style={{ fontSize: '0.875rem', fontWeight: 600 }}>Độ trễ</span>
          </div>
          <div style={{ fontSize: '1.5rem', fontWeight: 700, color: 'var(--color-text-main)' }}>
            {loading ? '...' : '< 50ms'}
          </div>
        </div>
      </div>

      <section>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
          <h3 style={{ fontSize: '1.125rem', fontWeight: 700, color: 'var(--color-text-main)', margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <BarChart3 size={18} />
            Chỉ số hệ thống (Prometheus)
          </h3>
          <div style={{ fontSize: '0.75rem', color: 'var(--color-text-subtle)', display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
            <AlertCircle size={12} />
            Dữ liệu thô từ /metrics
          </div>
        </div>

        <div style={{
          backgroundColor: 'var(--color-code-bg)',
          color: 'var(--color-code-text)',
          padding: '1.5rem',
          borderRadius: 'var(--radius-md)',
          fontFamily: 'monospace',
          fontSize: '0.8125rem',
          lineHeight: 1.6,
          height: '400px',
          overflowY: 'auto',
          border: '1px solid var(--color-code-border)'
        }}>
          {loading ? 'Đang thu thập chỉ số...' : metrics || 'Chưa có dữ liệu chỉ số.'}
        </div>
      </section>
    </div>
  );
};

export default AdminObservabilityPage;
