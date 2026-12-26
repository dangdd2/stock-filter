// ─────────────────────────────────────────────────────────────
// Chuông hôm nay — logic thuần (không React).
// Chuông kêu khi một mã ĐỦ ĐIỀU KIỆN:
//   • đổi từ BELL_MIN_JUMP bậc trở lên so với phiên trước (tối đa 3▲ + 3▼ mỗi ngày), hoặc
//   • vừa ra KQKD hôm nay.
// Ngoài ra, mã đang theo dõi ở tab Cơ hội vừa chuyển sang "Đã kích hoạt" cũng được báo.
// Mỗi ngày một bộ thông báo riêng, tự xoá khi sang ngày mới (00:00 giờ VN).
// ─────────────────────────────────────────────────────────────

import type { RankedStock } from '@/lib/ranking';
import { SETUPS, type Opportunity } from '@/lib/opportunities';

export const BELL_MIN_JUMP = 15;
export const BELL_MAX_PER_SIDE = 3;
export const BELL_STORAGE_KEY = 'vn_stock_bell';

export type BellKind = 'fired' | 'up' | 'down' | 'earnings';

export interface BellEvent {
  id: string;            // `${ticker}:${kind}` — duy nhất trong một ngày
  ticker: string;
  kind: BellKind;
  rank: number;          // hạng hiện tại
  delta: number | null;  // số bậc đổi (dương = thăng hạng); null với KQKD và kích hoạt
  note?: string;         // tên chiến lược vừa kích hoạt
}

export interface BellDay {
  date: string;          // YYYY-MM-DD giờ VN
  events: BellEvent[];   // đã kêu trong ngày
  seen: string[];        // id đã xem
}

export function vnDateKey(d: Date = new Date()): string {
  return d.toLocaleDateString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' });
}

const KIND_ORDER: Record<BellKind, number> = { fired: -1, up: 0, down: 1, earnings: 2 };

export function sortEvents(events: readonly BellEvent[]): BellEvent[] {
  return [...events].sort((a, b) =>
    KIND_ORDER[a.kind] - KIND_ORDER[b.kind] ||
    (a.kind === 'earnings' ? a.rank - b.rank : Math.abs(b.delta ?? 0) - Math.abs(a.delta ?? 0) || a.rank - b.rank));
}

/** Mã đang theo dõi vừa chuyển sang "Đã kích hoạt" so với phiên trước. */
export function pickFiredEvents(opps: readonly Opportunity[], follow: readonly string[]): BellEvent[] {
  return opps.filter(o => o.status === 'fired' && o.isNew && follow.includes(o.ticker))
    .map(o => ({ id: `${o.ticker}:fired:${o.type}`, ticker: o.ticker, kind: 'fired', rank: 0, delta: null, note: SETUPS[o.type] }));
}

/** Các sự kiện đáng kêu ở thời điểm hiện tại (chưa tính giới hạn cộng dồn trong ngày). */
export function pickBellEvents(rows: readonly RankedStock[], earningsToday: ReadonlySet<string>): BellEvent[] {
  const movers = rows.filter(r => r.eligible && r.rankDelta != null && Math.abs(r.rankDelta) >= BELL_MIN_JUMP);
  const mk = (r: RankedStock, kind: BellKind): BellEvent =>
    ({ id: `${r.ticker}:${kind}`, ticker: r.ticker, kind, rank: r.rank, delta: kind === 'earnings' ? null : r.rankDelta });

  const ups = movers.filter(r => (r.rankDelta as number) > 0)
    .sort((a, b) => (b.rankDelta as number) - (a.rankDelta as number) || a.rank - b.rank)
    .slice(0, BELL_MAX_PER_SIDE).map(r => mk(r, 'up'));
  const downs = movers.filter(r => (r.rankDelta as number) < 0)
    .sort((a, b) => (a.rankDelta as number) - (b.rankDelta as number) || a.rank - b.rank)
    .slice(0, BELL_MAX_PER_SIDE).map(r => mk(r, 'down'));
  const earnings = rows.filter(r => r.eligible && earningsToday.has(r.ticker))
    .sort((a, b) => a.rank - b.rank).map(r => mk(r, 'earnings'));

  return [...ups, ...downs, ...earnings];
}

/**
 * Gộp sự kiện mới vào những gì đã kêu trong ngày. Đã kêu thì giữ nguyên dù hạng đảo chiều sau đó;
 * mỗi chiều ▲/▼ tối đa BELL_MAX_PER_SIDE trong cả ngày. Trả về chính `prev` nếu không có gì mới.
 */
export function mergeFired(prev: readonly BellEvent[], picks: readonly BellEvent[]): readonly BellEvent[] {
  const ids = new Set(prev.map(e => e.id));
  let up = prev.filter(e => e.kind === 'up').length;
  let down = prev.filter(e => e.kind === 'down').length;
  const added: BellEvent[] = [];
  for (const e of picks) {
    if (ids.has(e.id)) continue;
    if (e.kind === 'up') { if (up >= BELL_MAX_PER_SIDE) continue; up++; }
    if (e.kind === 'down') { if (down >= BELL_MAX_PER_SIDE) continue; down++; }
    ids.add(e.id);
    added.push(e);
  }
  return added.length ? [...prev, ...added] : prev;
}

// ── Lưu trên trình duyệt (chỉ giữ ngày hiện tại) ──────────────
export function loadBellDay(date: string): BellDay {
  const empty: BellDay = { date, events: [], seen: [] };
  if (typeof window === 'undefined') return empty;
  try {
    const v = JSON.parse(localStorage.getItem(BELL_STORAGE_KEY) ?? 'null');
    if (v && v.date === date && Array.isArray(v.events) && Array.isArray(v.seen)) return v as BellDay;
  } catch { /* hỏng dữ liệu: bắt đầu lại */ }
  return empty;
}

export function saveBellDay(day: BellDay): void {
  try { localStorage.setItem(BELL_STORAGE_KEY, JSON.stringify(day)); } catch { /* quota */ }
}
