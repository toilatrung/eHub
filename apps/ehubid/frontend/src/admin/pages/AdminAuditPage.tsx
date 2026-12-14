import React, { useEffect, useState } from 'react';
import { adminApi } from '../api/admin.api';
import { AlertCircle, Search } from 'lucide-react';
import { Pager, usePaged } from '../listing';
import type { AdminAuditLog } from '../api/admin.types';

const AdminAuditPage: React.FC = () => {
  const [logs, setLogs] = useState<AdminAuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let isMounted = true;

    const loadLogs = async () => {
      try {
        const data = await adminApi.listAuditLogs();
        if (isMounted) {
          setLogs(data);
          setError(null);
        }
      } catch {
        if (isMounted) {
          setError('Chưa thể tải nhật ký hệ thống. Vui lòng kiểm tra dịch vụ quản trị.');
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    void loadLogs();

    return () => {
      isMounted = false;
    };
  }, []);

  const getOutcomeLabel = (outcome: string) => outcome === 'success' ? 'Thành công' : 'Không thành công';

  const [query, setQuery] = useState('');
  const needle = query.trim().toLowerCase();
  const paged = usePaged(logs.filter((log) => log.eventType.toLowerCase().includes(needle)));

  return (
    <div className="admin-audit">
      <header style={{ marginBottom: '2.5rem' }}>
        <h1 style={{ fontSize: '2rem', fontWeight: 800, color: 'var(--color-text-main)', margin: '0 0 0.5rem 0' }}>Nhật ký hệ thống</h1>
        <p style={{ color: 'var(--color-text-subtle)', margin: 0 }}>Rà soát sự kiện bảo mật và thao tác quản trị đã phát sinh.</p>
      </header>

      {error ? (
        <div style={{ padding: '1.5rem', backgroundColor: 'var(--color-error-bg)', color: 'var(--color-error)', borderRadius: 'var(--radius-md)', border: '1px solid var(--color-error-border)', display: 'flex', gap: '0.75rem' }}>
          <AlertCircle size={20} />
          <p style={{ margin: 0, fontWeight: 600 }}>{error}</p>
        </div>
      ) : loading ? (
        <div style={{ padding: '4rem', textAlign: 'center', color: 'var(--color-text-subtle)' }}>
          <div className="spinner" style={{ margin: '0 auto 1rem' }}></div>
          <p>Đang tải lịch sử sự kiện...</p>
        </div>
      ) : (
        <>
          <div className="adm-card">
            <div className="adm-toolbar">
              <label className="adm-search">
                <Search size={15} aria-hidden />
                <input
                  aria-label="Tìm sự kiện"
                  placeholder="Tìm sự kiện"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
              </label>
            </div>
            <div className="adm-panel">
              <table className="adm-table">
                <thead>
                  <tr>
                    <th>Sự kiện</th>
                    <th>Thời điểm</th>
                    <th>Người thực hiện</th>
                    <th>Đối tượng</th>
                    <th>Mức độ</th>
                    <th>Kết quả</th>
                  </tr>
                </thead>
                <tbody>
                  {paged.rows.map((log) => (
                    <tr key={log.id}>
                      <td>{log.eventType}</td>
                      <td>{new Date(log.occurredAt).toLocaleString('vi-VN')}</td>
                      <td>{log.actor?.adminSub || log.actor?.sub || log.actor?.type}</td>
                      <td>{log.subject?.sub || log.subject?.clientId || log.subject?.type || '—'}</td>
                      <td>{log.severity}</td>
                      <td>
                        <span className={`adm-badge ${log.outcome === 'success' ? 'ok' : 'missing'}`}>
                          {getOutcomeLabel(log.outcome)}
                        </span>
                      </td>
                    </tr>
                  ))}
                  {paged.rows.length === 0 && (
                    <tr>
                      <td colSpan={6}>Không có sự kiện nào.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
          <Pager {...paged} />
        </>
      )}
    </div>
  );
};

export default AdminAuditPage;
