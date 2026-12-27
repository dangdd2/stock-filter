import { useState } from 'react';
import { CheckCheck, Trash2, X } from 'lucide-react';
import { ALERT_CONFIG, type AlertConfig, type SmartAlert } from '@/lib/smartAlerts';

export interface AlertsApi {
  /** Chỉ gồm alert chưa xoá. */
  items: SmartAlert[];
  unread: number;
  markRead: (ids: string[]) => void;
  dismiss: (id: string) => void;
  clear: () => void;
}

type Direction = 'ALL' | AlertConfig['direction'];
type Priority = 'ALL' | AlertConfig['priority'];

const DIRECTIONS: [Direction, string][] = [['ALL', 'Tất cả'], ['bullish', 'Tăng'], ['bearish', 'Giảm'], ['neutral', 'Trung lập']];
const PRIORITIES: [Priority, string][] = [['ALL', 'Mọi mức'], ['high', 'Cao'], ['medium', 'Trung bình'], ['low', 'Thấp']];

function fmtTime(ts: number): string {
  const min = Math.floor((Date.now() - ts) / 60000);
  if (min < 1) return 'vừa xong';
  if (min < 60) return `${min}p trước`;
  if (min < 1440) return `${Math.floor(min / 60)}h trước`;
  return new Date(ts).toLocaleDateString('vi-VN');
}

export default function AlertList({ alerts, onPick }: { alerts: AlertsApi; onPick: (a: SmartAlert) => void }) {
  const [direction, setDirection] = useState<Direction>('ALL');
  const [priority, setPriority] = useState<Priority>('ALL');
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const { items, unread, markRead, dismiss, clear } = alerts;

  if (items.length === 0) {
    return <p className="px-3 py-4 text-sm text-[color:var(--lc-muted)]">Chưa có alert nào. Alert xuất hiện sau mỗi lần Refresh khi có tín hiệu mới.</p>;
  }

  const visible = items
    .filter(a => !unreadOnly || !a.read)
    .filter(a => direction === 'ALL' || ALERT_CONFIG[a.type].direction === direction)
    .filter(a => priority === 'ALL' || ALERT_CONFIG[a.type].priority === priority)
    .sort((a, b) => b.timestamp - a.timestamp);

  const select = 'rounded-md border border-[color:var(--lc-line)] bg-[var(--lc-bg)] px-1.5 py-1';
  const link = 'flex items-center gap-1 font-bold hover:underline';

  return (
    <>
      <div className="sticky -top-2 z-10 -mt-2 space-y-2 bg-[var(--lc-bg)] px-3 py-2 text-xs">
        <div className="flex items-center gap-2">
          <select aria-label="Lọc theo xu hướng" value={direction} onChange={e => setDirection(e.target.value as Direction)} className={select}>
            {DIRECTIONS.map(([v, name]) => <option key={v} value={v}>{name}</option>)}
          </select>
          <select aria-label="Lọc theo mức độ" value={priority} onChange={e => setPriority(e.target.value as Priority)} className={select}>
            {PRIORITIES.map(([v, name]) => <option key={v} value={v}>{name}</option>)}
          </select>
          <label className="ml-auto flex items-center gap-1.5 text-[color:var(--lc-muted)]">
            <input type="checkbox" checked={unreadOnly} onChange={e => setUnreadOnly(e.target.checked)} /> Chỉ chưa đọc
          </label>
        </div>

        <div className="flex items-center gap-3">
          <span className="mr-auto text-[color:var(--lc-muted)]">{unread > 0 ? `${unread} chưa đọc` : 'Đã đọc hết'}</span>
          {confirmClear ? (
            <>
              <span>Xoá tất cả?</span>
              <button type="button" onClick={() => { clear(); setConfirmClear(false); }} className={`${link} text-[color:var(--lc-red)]`}>Xoá</button>
              <button type="button" onClick={() => setConfirmClear(false)} className={link}>Huỷ</button>
            </>
          ) : (
            <>
              {unread > 0 && (
                <button type="button" onClick={() => markRead(items.map(a => a.id))} className={`${link} text-[color:var(--lc-green)]`}>
                  <CheckCheck size={14} /> Đọc tất cả
                </button>
              )}
              <button type="button" onClick={() => setConfirmClear(true)} className={`${link} text-[color:var(--lc-muted)]`}>
                <Trash2 size={13} /> Xoá hết
              </button>
            </>
          )}
        </div>
      </div>

      {visible.length === 0 ? (
        <p className="px-3 py-4 text-sm text-[color:var(--lc-muted)]">Không có alert khớp bộ lọc.</p>
      ) : (
        <ul className="divide-y divide-[color:var(--lc-line)]">
          {visible.map(a => {
            const cfg = ALERT_CONFIG[a.type];
            const tone = cfg.direction === 'bullish' ? 'text-[color:var(--lc-green)]'
              : cfg.direction === 'bearish' ? 'text-[color:var(--lc-red)]' : 'text-[color:var(--lc-muted)]';
            return (
              <li key={a.id} className="flex items-start transition-colors hover:bg-[var(--lc-hover)]">
                <span aria-hidden className={`ml-2 mt-3.5 h-2 w-2 shrink-0 rounded-full ${a.read ? '' : 'bg-[var(--lc-green)]'}`} />
                <button type="button" onClick={() => onPick(a)} className="block min-w-0 flex-1 px-2 py-2 text-left">
                  {!a.read && <span className="sr-only">Chưa đọc. </span>}
                  <p className={`flex items-baseline gap-2 text-sm ${a.read ? 'text-[color:var(--lc-muted)]' : 'font-bold'}`}>
                    <span aria-hidden>{cfg.emoji}</span>
                    <span>{a.ticker}</span>
                    <span className={`text-xs ${tone}`}>{cfg.label}</span>
                    <span className="ml-auto tabular-nums">{a.price.toLocaleString()}</span>
                  </p>
                  <p className="mt-1 flex justify-between gap-3 text-xs text-[color:var(--lc-muted-2)]">
                    <span>{cfg.description}</span>
                    <span className="shrink-0">{fmtTime(a.timestamp)}</span>
                  </p>
                </button>
                <button type="button" onClick={() => dismiss(a.id)} aria-label={`Xoá alert ${a.ticker}`} title="Xoá"
                  className="mr-1 mt-2 shrink-0 rounded-full p-1.5 text-[color:var(--lc-muted)] hover:text-[color:var(--lc-red)]">
                  <X size={14} />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
