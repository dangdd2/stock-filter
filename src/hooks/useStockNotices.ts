"use client";

import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { getFollow, getServerFollow, subscribeFollow } from '@/lib/follow';
import { NOTICE_MAX_TICKERS, type StockNotice } from '@/lib/stockNotices';
import { HNX_TO_HOSE_WATCHLIST_ID } from '@/data/hnxToHose';
import { MASTER_ID, type Watchlist } from '@/types';

const SEEN_KEY = 'vn_stock_notices_seen';
const REFRESH = 15 * 60_000;

export interface NoticesApi {
  items: StockNotice[];
  seen: ReadonlySet<string>;
  unread: number;
  status: 'empty' | 'loading' | 'error' | 'ready';
  /** Đánh dấu đã xem các tin được truyền vào. */
  markSeen: (list: readonly StockNotice[]) => void;
  markUnseen: (n: StockNotice) => void;
}

export const noticeKey = (n: StockNotice) => `${n.ticker}:${n.id}`;

function loadSeen(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(SEEN_KEY) ?? '[]');
    return Array.isArray(v) ? v : [];
  } catch { return []; } // SSR hoặc dữ liệu hỏng
}

/** Mã lấy từ danh sách theo dõi (tab Cơ hội) và các watchlist tự tạo. */
export function useStockNotices(watchlists: Watchlist[]): NoticesApi {
  const follow = useSyncExternalStore(subscribeFollow, getFollow, getServerFollow);
  const tickers = useMemo(() => {
    const own = watchlists.filter(w => w.id !== MASTER_ID && w.id !== HNX_TO_HOSE_WATCHLIST_ID).flatMap(w => w.tickers);
    return [...new Set([...follow, ...own])].slice(0, NOTICE_MAX_TICKERS).join(',');
  }, [follow, watchlists]);

  const [result, setResult] = useState<{ tickers: string; items: StockNotice[] | null }>({ tickers: '', items: null });
  // server không có localStorage; lúc hydrate chưa có tin nào nên không lệch giao diện
  const [seenList, setSeenList] = useState<string[]>(loadSeen);

  useEffect(() => {
    if (!tickers) return;
    let cancelled = false;
    const run = () => fetch(`/api/events?tickers=${tickers}`)
      .then(r => (r.ok ? r.json() : Promise.reject(new Error())))
      .then((j: { items: StockNotice[] }) => { if (!cancelled) setResult({ tickers, items: j.items }); })
      // lỗi khi làm mới thì giữ tin đang có
      .catch(() => { if (!cancelled) setResult(p => (p.tickers === tickers && p.items ? p : { tickers, items: null })); });
    run();
    const id = setInterval(run, REFRESH);
    return () => { cancelled = true; clearInterval(id); };
  }, [tickers]);

  const current = !!tickers && result.tickers === tickers;
  const items = useMemo(() => (current ? result.items ?? [] : []), [current, result.items]);
  const seen = useMemo(() => new Set(seenList), [seenList]);
  const unread = items.filter(n => !seen.has(noticeKey(n))).length;

  const markSeen = useCallback((list: readonly StockNotice[]) => {
    setSeenList(prev => {
      const next = [...new Set([...prev, ...list.map(noticeKey)])].slice(-2000);
      try { localStorage.setItem(SEEN_KEY, JSON.stringify(next)); } catch { /* quota */ }
      return next;
    });
  }, []);

  const markUnseen = useCallback((n: StockNotice) => {
    setSeenList(prev => {
      const next = prev.filter(k => k !== noticeKey(n));
      try { localStorage.setItem(SEEN_KEY, JSON.stringify(next)); } catch { /* quota */ }
      return next;
    });
  }, []);

  const status = !tickers ? 'empty' : !current ? 'loading' : result.items ? 'ready' : 'error';
  return { items, seen, unread, status, markSeen, markUnseen };
}
