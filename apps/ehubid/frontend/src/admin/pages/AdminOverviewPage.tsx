import React, { useEffect, useState } from 'react';
import { adminApi } from '../api/admin.api';

type State = { ok: boolean; text: string };
const checking: State = { ok: false, text: 'Đang kiểm tra' };

const AdminOverviewPage: React.FC = () => {
  const [health, setHealth] = useState<State>(checking);
  const [ready, setReady] = useState<State>(checking);
  const [clients, setClients] = useState<number | null>(null);

  useEffect(() => {
    adminApi.getHealth().then(
      (r) => setHealth(r.status === 'ok' ? { ok: true, text: 'Ổn định' } : { ok: false, text: 'Cần kiểm tra' }),
      () => setHealth({ ok: false, text: 'Không gọi được' }),
    );
    adminApi.getReadiness().then(
      (r) => setReady(r.status === 'ready' ? { ok: true, text: 'Sẵn sàng' } : { ok: false, text: 'Có vấn đề' }),
      () => setReady({ ok: false, text: 'Không gọi được' }),
    );
    adminApi.listClients().then(
      (list) => setClients(list.length),
      () => setClients(null),
    );
  }, []);

  const rows: Array<[string, State]> = [
    ['Máy chủ eHub ID', health],
    ['Cơ sở dữ liệu và phiên', ready],
  ];

  return (
    <div className="adm-panel">
      <table className="adm-table">
        <thead>
          <tr>
            <th>Thành phần</th>
            <th>Tình trạng</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([name, state]) => (
            <tr key={name}>
              <td>{name}</td>
              <td>
                <span className={`adm-badge ${state.ok ? 'ok' : 'missing'}`}>{state.text}</span>
              </td>
            </tr>
          ))}
          <tr>
            <td>Dịch vụ tích hợp đã đăng ký</td>
            <td>{clients ?? '—'}</td>
          </tr>
        </tbody>
      </table>
    </div>
  );
};

export default AdminOverviewPage;
