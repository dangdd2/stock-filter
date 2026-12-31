"use client";
// Nguồn giá người dùng chọn (Vietcap/Yahoo), dùng chung cho biểu đồ, watchlist và dashboard.
import { useSyncExternalStore } from 'react';

export type Feed = 'vietcap' | 'yahoo';
const KEY = 'prochart:source';
const listeners = new Set<() => void>();
let chosen: Feed | null = null; // giữ lựa chọn khi trình duyệt chặn localStorage

export function getFeed(): Feed {
  if (chosen) return chosen;
  try { return JSON.parse(localStorage.getItem(KEY) ?? '') === 'yahoo' ? 'yahoo' : 'vietcap'; } catch { return 'vietcap'; }
}

export function setFeed(feed: Feed): void {
  chosen = feed;
  try { localStorage.setItem(KEY, JSON.stringify(feed)); } catch { /* bộ nhớ bị chặn */ }
  listeners.forEach(f => f());
}

const subscribe = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
export const useFeed = () => useSyncExternalStore(subscribe, getFeed, () => 'vietcap' as Feed);
