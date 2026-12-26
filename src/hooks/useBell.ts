"use client";

import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { getFollow, getServerFollow, subscribeFollow } from '@/lib/follow';
import { findOpportunities } from '@/lib/opportunities';
import type { StockIndicatorResult } from '@/types';
import { rankWithPrevious } from '@/lib/ranking';
import {
  vnDateKey, pickBellEvents, pickFiredEvents, mergeFired, sortEvents, loadBellDay, saveBellDay,
  type BellDay, type BellEvent,
} from '@/lib/bell';

const EARNINGS_CANDIDATES = 40; // chỉ kiểm tra KQKD cho top mã đủ điều kiện (mỗi mã = 1 request Yahoo phía server)

export interface BellApi {
  events: BellEvent[];
  unread: number;
  /** Đã có hạng của phiên hôm nay (phiên mới nhất trong dữ liệu = ngày hôm nay giờ VN). */
  hasToday: boolean;
  markSeen: () => void;
}

/** @param ready dữ liệu cả rổ đã tải xong (tránh kêu chuông trên một rổ nhỏ chưa đầy đủ) */
export function useBell(data: StockIndicatorResult[], ready: boolean): BellApi {
  const [date, setDate] = useState<string | null>(null); // đặt sau khi mount để SSR/hydration khớp nhau
  const [day, setDay] = useState<BellDay>({ date: '', events: [], seen: [] });
  const [earningsToday, setEarningsToday] = useState<ReadonlySet<string>>(() => new Set());

  // Ngày giờ VN; kiểm tra mỗi 30s để chuông tự xoá khi qua 00:00
  useEffect(() => {
    const tick = () => setDate(vnDateKey());
    tick();
    const id = setInterval(tick, 30_000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (!date) return;
    setDay(loadBellDay(date));
    setEarningsToday(new Set());
  }, [date]);

  const ranking = useMemo(() => (ready ? rankWithPrevious(data, () => null) : null), [data, ready]);
  const hasToday = !!date && ranking?.sessionDate === date;

  const follow = useSyncExternalStore(subscribeFollow, getFollow, getServerFollow);
  // chỉ quét các mã đang theo dõi
  const fired = useMemo(() => pickFiredEvents(findOpportunities(data.filter(d => follow.includes(d.ticker))), follow), [data, follow]);

  // KQKD hôm nay: chỉ kiểm tra mỗi mã một lần trong ngày
  const candidates = useMemo(() => {
    if (!hasToday || !ranking) return [];
    return ranking.rows.filter(r => r.eligible).slice(0, EARNINGS_CANDIDATES).map(r => r.ticker).sort();
  }, [hasToday, ranking]);
  const candidatesKey = candidates.join(',');

  useEffect(() => {
    if (!date || candidates.length === 0) return;
    const w = window as unknown as { __bellChecked?: { date: string; set: Set<string> } };
    if (!w.__bellChecked || w.__bellChecked.date !== date) w.__bellChecked = { date, set: new Set() };
    const checked = w.__bellChecked.set;
    const todo = candidates.filter(t => !checked.has(t));
    if (todo.length === 0) return;

    let cancelled = false;
    fetch(`/api/earnings?tickers=${encodeURIComponent(todo.join(','))}`)
      .then(r => (r.ok ? r.json() : null))
      .then(json => {
        if (cancelled || !json || !Array.isArray(json.entries)) return;
        todo.forEach(t => checked.add(t));
        const hits = (json.entries as { ticker: string; reportDate: string | null; hasData: boolean }[])
          .filter(e => e.hasData && e.reportDate === date).map(e => e.ticker);
        if (hits.length) setEarningsToday(prev => new Set([...prev, ...hits]));
      })
      .catch(() => { /* bổ sung tùy chọn: lỗi mạng thì chỉ còn thông báo đổi hạng */ });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date, candidatesKey]);

  // Ghi nhận sự kiện mới vào bộ thông báo của ngày
  useEffect(() => {
    if (!date || !hasToday || !ranking) return;
    const picks = [...fired, ...pickBellEvents(ranking.rows, earningsToday)];
    setDay(prev => {
      if (prev.date !== date) return prev;
      const merged = mergeFired(prev.events, picks);
      if (merged === prev.events) return prev;
      const next = { ...prev, events: [...merged] };
      saveBellDay(next);
      return next;
    });
  }, [date, hasToday, ranking, earningsToday, fired]);

  const markSeen = useCallback(() => {
    setDay(prev => {
      if (prev.events.every(e => prev.seen.includes(e.id))) return prev;
      const next = { ...prev, seen: prev.events.map(e => e.id) };
      saveBellDay(next);
      return next;
    });
  }, []);

  const events = useMemo(() => (hasToday ? sortEvents(day.events) : []), [hasToday, day.events]);
  const unread = useMemo(() => events.filter(e => !day.seen.includes(e.id)).length, [events, day.seen]);

  return { events, unread, hasToday, markSeen };
}
