import type { NoticesApi } from '@/hooks/useStockNotices';
import { NOTICE_DAYS, NOTICE_LABELS, type StockNotice } from '@/lib/stockNotices';

export default function NoticeList({ notices, onPick }: { notices: NoticesApi; onPick: (n: StockNotice) => void }) {
  const { items, status, seen } = notices;
  if (items.length === 0) {
    const message = {
      empty: 'Thêm mã vào watchlist hoặc theo dõi mã ở tab Cơ hội để nhận sự kiện.',
      loading: 'Đang tải sự kiện…',
      error: 'Không tải được tin từ VNDirect. Hệ thống sẽ thử lại sau 15 phút.',
      ready: `Không có công bố nào trong ${NOTICE_DAYS} ngày qua.`,
    }[status];
    return <p className="px-3 py-4 text-sm text-[color:var(--lc-muted)]">{message}</p>;
  }
  return (
    <ul>
      {items.map(n => (
        <li key={`${n.ticker}:${n.id}`}>
          <button type="button" onClick={() => onPick(n)}
            className="block w-full text-left rounded-lg px-3 py-2 transition-colors hover:bg-[var(--lc-hover)]">
            <p className={`text-sm leading-snug ${seen.has(`${n.ticker}:${n.id}`) ? '' : 'font-bold'}`}>
              {n.ticker}: {n.title}
            </p>
            <p className="mt-1 flex flex-wrap gap-x-3 text-xs text-[color:var(--lc-muted-2)]">
              <span className="text-[color:var(--lc-green)]">{NOTICE_LABELS[n.kind]}</span>
              <span>{n.date.split('-').reverse().join('/')}</span>
              {n.exDate && <span>Ngày GDKHQ: {n.exDate}</span>}
            </p>
          </button>
        </li>
      ))}
    </ul>
  );
}
