import { CheckCheck, Mail, MailOpen } from 'lucide-react';
import { noticeKey, type NoticesApi } from '@/hooks/useStockNotices';
import { NOTICE_DAYS, NOTICE_LABELS, type StockNotice } from '@/lib/stockNotices';

export default function NoticeList({ notices, onPick }: { notices: NoticesApi; onPick: (n: StockNotice) => void }) {
  const { items, status, seen, markSeen, markUnseen } = notices;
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

  return (
    <>
      <div className="sticky -top-2 z-10 -mt-2 flex items-center justify-between bg-[var(--lc-bg)] px-3 py-2 text-xs">
        <span className="text-[color:var(--lc-muted)]">{unread.length > 0 ? `${unread.length} chưa đọc` : 'Đã đọc hết'}</span>
        {unread.length > 0 && (
          <button type="button" onClick={() => markSeen(unread)}
            className="flex items-center gap-1 font-bold text-[color:var(--lc-green)] hover:underline">
            <CheckCheck size={14} /> Đánh dấu tất cả đã đọc
          </button>
        )}
      </div>

      <ul className="divide-y divide-[color:var(--lc-line)]">
        {items.map(n => {
          const isUnread = !seen.has(noticeKey(n));
          const action = isUnread ? 'Đánh dấu đã đọc' : 'Đánh dấu chưa đọc';
          const Icon = isUnread ? MailOpen : Mail;
          return (
            <li key={noticeKey(n)} className="flex items-start transition-colors hover:bg-[var(--lc-hover)]">
              <span aria-hidden className={`ml-2 mt-3.5 h-2 w-2 shrink-0 rounded-full ${isUnread ? 'bg-[var(--lc-green)]' : ''}`} />
              <button type="button" onClick={() => onPick(n)} className="block min-w-0 flex-1 px-2 py-2 text-left">
                {isUnread && <span className="sr-only">Chưa đọc. </span>}
                <p className={`text-sm leading-snug ${isUnread ? 'font-bold' : 'font-normal text-[color:var(--lc-muted)]'}`}>
                  {n.ticker}: {n.title}
                </p>
                <p className={`mt-1 flex flex-wrap gap-x-3 text-xs ${isUnread ? 'font-bold' : 'text-[color:var(--lc-muted-2)]'}`}>
                  <span className="text-[color:var(--lc-green)]">{NOTICE_LABELS[n.kind]}</span>
                  <span>{n.date.split('-').reverse().join('/')}</span>
                  {n.exDate && <span>Ngày GDKHQ: {n.exDate}</span>}
                </p>
              </button>
              <button type="button" onClick={() => (isUnread ? markSeen([n]) : markUnseen(n))} aria-label={action} title={action}
                className="mr-1 mt-2 shrink-0 rounded-full p-1.5 text-[color:var(--lc-muted)] hover:text-[color:var(--lc-green)]">
                <Icon size={14} />
              </button>
            </li>
          );
        })}
      </ul>
    </>
  );
}
