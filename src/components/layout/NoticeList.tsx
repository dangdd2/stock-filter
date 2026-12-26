import { Check, CheckCheck } from 'lucide-react';
import { noticeKey, type NoticesApi } from '@/hooks/useStockNotices';
import { NOTICE_DAYS, NOTICE_LABELS, type StockNotice } from '@/lib/stockNotices';

export type NoticeView = 'unread' | 'read';

interface Props {
  notices: NoticesApi;
  view: NoticeView;
  onViewChange: (v: NoticeView) => void;
  onPick: (n: StockNotice) => void;
}

export default function NoticeList({ notices, view, onViewChange, onPick }: Props) {
  const { items, status, seen, markSeen } = notices;
  if (items.length === 0) {
    const message = {
      empty: 'Thêm mã vào watchlist hoặc theo dõi mã ở tab Cơ hội để nhận sự kiện.',
      loading: 'Đang tải sự kiện…',
      error: 'Không tải được tin từ VNDirect. Hệ thống sẽ thử lại sau 15 phút.',
      ready: `Không có công bố nào trong ${NOTICE_DAYS} ngày qua.`,
    }[status];
    return <p className="px-3 py-4 text-sm text-[color:var(--lc-muted)]">{message}</p>;
  }

  const unread = items.filter(n => !seen.has(noticeKey(n)));
  const read = items.filter(n => seen.has(noticeKey(n)));
  const list = view === 'unread' ? unread : read;

  return (
    <>
      <div className="sticky -top-2 z-10 -mt-2 flex items-center gap-4 bg-[var(--lc-bg)] px-3 py-2 text-xs font-bold">
        {([['unread', 'Chưa xem', unread.length], ['read', 'Đã xem', read.length]] as const).map(([id, name, count]) => (
          <button key={id} type="button" onClick={() => onViewChange(id)} aria-pressed={view === id}
            className={`border-b-2 pb-1 ${view === id
              ? 'border-[color:var(--lc-green)] text-[color:var(--lc-fg)]'
              : 'border-transparent text-[color:var(--lc-muted)]'}`}>
            {name} ({count})
          </button>
        ))}
        {view === 'unread' && unread.length > 0 && (
          <button type="button" onClick={() => markSeen(unread)}
            className="ml-auto flex items-center gap-1 text-[color:var(--lc-green)] hover:underline">
            <CheckCheck size={14} /> Đánh dấu tất cả đã xem
          </button>
        )}
      </div>

      {list.length === 0 ? (
        <p className="px-3 py-4 text-sm text-[color:var(--lc-muted)]">
          {view === 'unread' ? 'Bạn đã xem hết sự kiện.' : 'Chưa có sự kiện nào đã xem.'}
        </p>
      ) : (
        <ul>
          {list.map(n => (
            <li key={noticeKey(n)} className="flex items-start gap-1 rounded-lg transition-colors hover:bg-[var(--lc-hover)]">
              <button type="button" onClick={() => onPick(n)} className="block min-w-0 flex-1 px-3 py-2 text-left">
                <p className={`text-sm leading-snug ${view === 'unread' ? 'font-bold' : 'text-[color:var(--lc-muted)]'}`}>
                  {n.ticker}: {n.title}
                </p>
                <p className="mt-1 flex flex-wrap gap-x-3 text-xs text-[color:var(--lc-muted-2)]">
                  <span className="text-[color:var(--lc-green)]">{NOTICE_LABELS[n.kind]}</span>
                  <span>{n.date.split('-').reverse().join('/')}</span>
                  {n.exDate && <span>Ngày GDKHQ: {n.exDate}</span>}
                </p>
              </button>
              {view === 'unread' && (
                <button type="button" onClick={() => markSeen([n])} aria-label="Đánh dấu đã xem" title="Đánh dấu đã xem"
                  className="mr-1 mt-2 shrink-0 rounded-full p-1.5 text-[color:var(--lc-muted)] hover:text-[color:var(--lc-green)]">
                  <Check size={14} />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
