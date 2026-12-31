"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Bell, Moon, Settings, Sun } from 'lucide-react';
import { useFeed, setFeed, type Feed } from '@/lib/feed';
import { getTheme, getServerTheme, setTheme, subscribeTheme } from '@/lib/theme';
import { BELL_MIN_JUMP, BELL_MAX_PER_SIDE, type BellEvent } from '@/lib/bell';
import type { BellApi } from '@/hooks/useBell';
import type { NoticesApi } from '@/hooks/useStockNotices';
import NoticeList from './NoticeList';
import AlertList, { type AlertsApi } from './AlertList';
import NoticeDialog from './NoticeDialog';
import type { StockNotice } from '@/lib/stockNotices';

function ThemeToggle() {
  const theme = useSyncExternalStore(subscribeTheme, getTheme, getServerTheme);
  const next = theme === 'dark' ? 'light' : 'dark';
  const label = next === 'light' ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối';
  return (
    <button type="button" role="switch" aria-checked={theme === 'dark'} onClick={() => setTheme(next)} aria-label="Giao diện tối" title={label}
      className="relative flex h-8 w-[4.25rem] shrink-0 items-center justify-between rounded-full border border-[color:var(--nav-line)] bg-[var(--nav-input)] px-1">
      <span aria-hidden="true" className={`absolute top-[3px] h-6 w-6 rounded-full bg-[var(--nav-bg)] shadow transition-all ${theme === 'dark' ? 'left-[2.4rem]' : 'left-[3px]'}`} />
      <Sun aria-hidden="true" size={22} className={`relative p-1 ${theme === 'light' ? 'text-[#d97706]' : 'text-[color:var(--nav-muted)]'}`} />
      <Moon aria-hidden="true" size={22} className={`relative p-1 ${theme === 'dark' ? 'text-[#f5e663]' : 'text-[color:var(--nav-muted)]'}`} />
    </button>
  );
}

function SettingsMenu() {
  const feed = useFeed();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', close);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', close); };
  }, [open]);
  return (
    <div ref={ref} className="relative">
      <button type="button" onClick={() => setOpen(v => !v)} aria-expanded={open} aria-label="Cài đặt" title="Cài đặt"
        className="flex h-8 w-8 items-center justify-center rounded-full text-[color:var(--nav-muted)]">
        <Settings aria-hidden="true" size={20} />
      </button>
      {open && (
        <div className="absolute right-0 top-10 z-50 w-64 rounded-xl border border-[color:var(--nav-line)] bg-[var(--nav-bg)] p-3 shadow-xl">
          <label className="block text-sm font-bold text-[color:var(--nav-muted)]">Nguồn dữ liệu giá
            <select value={feed} onChange={e => setFeed(e.target.value as Feed)} className="mt-1 w-full rounded-lg border border-[color:var(--nav-line)] bg-[var(--nav-input)] px-2 py-1.5">
              <option value="vietcap">Vietcap</option>
              <option value="yahoo">Yahoo</option>
            </select>
          </label>
          <p className="mt-2 text-xs text-[color:var(--nav-muted)]">Áp dụng cho biểu đồ, watchlist và dashboard.</p>
        </div>
      )}
    </div>
  );
}

function EventRow({ e, onPick }: { e: BellEvent; onPick: (e: BellEvent) => void }) {
  const n = Math.abs(e.delta ?? 0);
  return (
    <li>
      <button type="button" onClick={() => onPick(e)}
        className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left transition-colors hover:bg-[var(--lc-hover)]">
        <span className="w-14 shrink-0 text-sm font-bold tabular-nums">
          {e.kind === 'fired' && <span className="text-[color:var(--lc-green)]">●</span>}
          {e.kind === 'up' && <span className="text-[color:var(--lc-green)]">▲{n}</span>}
          {e.kind === 'down' && <span className="text-[color:var(--lc-red)]">▼{n}</span>}
          {e.kind === 'earnings' && (
            <span className="rounded-full border border-[color:var(--lc-pill-bd)] bg-[var(--lc-pill-bg)] px-2 py-0.5 text-[10px] font-extrabold text-[color:var(--lc-pill-fg)]">KQKD</span>
          )}
        </span>
        <span className="font-bold text-[color:var(--lc-fg)]">{e.ticker}</span>
        <span className="ml-auto text-xs text-[color:var(--lc-muted-2)]">
          {e.kind === 'fired' && `Đã kích hoạt · ${e.note}`}
          {e.kind === 'up' && `Thăng ${n} bậc lên #${e.rank}`}
          {e.kind === 'down' && `Tụt ${n} bậc xuống #${e.rank}`}
          {e.kind === 'earnings' && `Vừa ra KQKD · hạng #${e.rank}`}
        </span>
      </button>
    </li>
  );
}

interface Props {
  bell: BellApi;
  notices: NoticesApi;
  alerts: AlertsApi;
  onPickTicker: (e: BellEvent) => void;
  onPickAlert: (ticker: string) => void;
}

function BellMenu({ bell, notices, alerts, onPickTicker, onPickAlert }: Props) {
  const { events, unread, hasToday, markSeen } = bell;
  const [tab, setTab] = useState<'moves' | 'notices' | 'alerts'>('moves');
  const { unread: noticeUnread, markSeen: markNoticesSeen } = notices;
  const total = unread + noticeUnread + alerts.unread;
  const [detail, setDetail] = useState<StockNotice | null>(null);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open]);

  // Đang mở mà có thông báo mới thì coi như đã xem
  useEffect(() => { if (open && tab === 'moves' && unread > 0) markSeen(); }, [open, tab, unread, markSeen]);

  const status = tab === 'alerts' ? `${alerts.items.length} alert` : tab === 'notices' ? `${notices.items.length} sự kiện` : !hasToday ? 'chưa có hạng hôm nay' : events.length ? `${events.length} thông báo` : 'chưa có biến động';
  const label = total > 0 ? `Thông báo, ${total} tin mới` : 'Thông báo';

  return (
    <div ref={ref}>
      <button type="button" onClick={() => setOpen(v => !v)} aria-label={label} title={label}
        aria-haspopup="dialog" aria-expanded={open}
        className={`relative flex h-9 w-9 items-center justify-center rounded-full text-[color:var(--nav-fg)] transition-colors hover:bg-[var(--nav-input)] ${open ? 'bg-[var(--nav-input)]' : ''}`}>
        <Bell size={20} />
        {total > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#f01e5a] px-1 text-[10px] font-extrabold leading-none text-[#fff]">
            {total > 99 ? '99+' : total}
          </span>
        )}
      </button>

      {/* đóng pop-up thì quay lại danh sách sự kiện */}
      {detail && <NoticeDialog notice={detail} onClose={() => { setDetail(null); setOpen(true); }} />}

      {open && (
        <div role="dialog" aria-label="Thông báo"
          className="absolute right-0 top-full z-50 mt-3 w-[min(26rem,calc(100vw-2rem))] overflow-hidden rounded-2xl border border-[color:var(--lc-line-strong)] bg-[var(--lc-bg)] text-[color:var(--lc-fg)] shadow-2xl">
          <div className="flex items-baseline justify-between gap-3 border-b border-[color:var(--lc-line)] px-5 py-4">
            <h2 className="text-sm font-extrabold uppercase tracking-wide">Thông báo</h2>
            <span className="text-xs text-[color:var(--lc-muted-2)]">{status}</span>
          </div>

          <div className="flex gap-2 px-5 pt-3">
            {([['moves', 'Biến động', unread], ['notices', 'Sự kiện', noticeUnread], ['alerts', 'Smart Alert', alerts.unread]] as const).map(([id, name, count]) => (
              <button key={id} type="button" onClick={() => setTab(id)} aria-pressed={tab === id}
                className={`rounded-lg border px-3 py-1 text-xs font-bold ${tab === id
                  ? 'border-[color:var(--lc-pill-bd)] bg-[var(--lc-pill-bg)] text-[color:var(--lc-pill-fg)]'
                  : 'border-[color:var(--lc-line)] text-[color:var(--lc-muted)] hover:bg-[var(--lc-hover)]'}`}>
                {name}{count > 0 ? ` ${count}` : ''}
              </button>
            ))}
          </div>

          <div className="max-h-96 overflow-y-auto px-2 py-2">
            {tab === 'alerts' ? (
              <AlertList alerts={alerts} onPick={a => { alerts.markRead([a.id]); setOpen(false); onPickAlert(a.ticker); }} />
            ) : tab === 'notices' ? <NoticeList notices={notices}  onPick={n => { markNoticesSeen([n]); setOpen(false); setDetail(n); }} /> : events.length > 0 ? (
              <ul>{events.map(e => <EventRow key={e.id} e={e} onPick={ev => { setOpen(false); onPickTicker(ev); }} />)}</ul>
            ) : (
              <p className="px-3 py-4 text-sm text-[color:var(--lc-muted)]">
                {hasToday
                  ? `Hôm nay chưa có mã theo dõi nào kích hoạt, đổi từ ${BELL_MIN_JUMP} bậc trở lên hoặc vừa ra KQKD.`
                  : 'Chuông tự xoá lúc 00:00. Hạng mới có từ phiên hôm nay.'}
              </p>
            )}
          </div>

          {tab === 'moves' && <p className="border-t border-[color:var(--lc-line)] px-5 py-4 text-xs leading-relaxed text-[color:var(--lc-muted-2)]">
            Kêu khi mã bạn theo dõi ở tab Cơ hội chuyển sang Đã kích hoạt, khi một mã đủ điều kiện đổi từ {BELL_MIN_JUMP} bậc trở lên so với phiên trước (tối đa {BELL_MAX_PER_SIDE}▲ + {BELL_MAX_PER_SIDE}▼ mỗi ngày),
            hoặc vừa ra KQKD hôm nay. Bấm một mã để xem chi tiết.
          </p>}
        </div>
      )}
    </div>
  );
}

/** Nút gạt sáng/tối + chuông (góc phải header). */
export default function HeaderTools(props: Props) {
  return (
    <div className="relative flex shrink-0 items-center gap-4">
      <ThemeToggle />
      <SettingsMenu />
      <BellMenu {...props} />
    </div>
  );
}
