import { useState } from 'react';
import { ArrowLeft, ArrowRight } from 'lucide-react';

/** Phân trang cho bảng quản trị; lọc và tìm kiếm làm trước khi đưa dòng vào đây. */
export function usePaged<T>(rows: T[]) {
  const [size, setSize] = useState(10);
  const [wanted, setPage] = useState(1);
  const pages = Math.max(1, Math.ceil(rows.length / size));
  const page = Math.min(wanted, pages);
  return { rows: rows.slice((page - 1) * size, page * size), page, pages, size, setSize, setPage };
}

export function Pager({ page, pages, size, setSize, setPage }: Omit<ReturnType<typeof usePaged>, 'rows'>) {
  return (
    <div className="adm-pager">
      <select aria-label="Số dòng mỗi trang" value={size} onChange={(e) => setSize(Number(e.target.value))}>
        {[10, 20, 50].map((n) => (
          <option key={n} value={n}>
            {n}
          </option>
        ))}
      </select>
      <div className="adm-pages">
        <button type="button" disabled={page === 1} onClick={() => setPage(page - 1)}>
          <ArrowLeft size={14} aria-hidden /> Trước
        </button>
        {Array.from({ length: pages }, (_, i) => i + 1).map((n) => (
          <button
            key={n}
            type="button"
            aria-current={n === page ? 'page' : undefined}
            onClick={() => setPage(n)}
          >
            {n}
          </button>
        ))}
        <button type="button" disabled={page === pages} onClick={() => setPage(page + 1)}>
          Sau <ArrowRight size={14} aria-hidden />
        </button>
      </div>
    </div>
  );
}
