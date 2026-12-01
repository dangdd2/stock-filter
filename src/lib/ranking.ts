// ─────────────────────────────────────────────────────────────
// Stock Ranking — pure logic layer (no React)
// Điểm 0–100 = 40% Xu hướng + 30% Breakout + 30% Dòng tiền.
// Tất cả đầu vào lấy từ dữ liệu đã fetch (closes6m, mfi, obvTrend...),
// không gọi thêm API. Đây là điểm heuristic, chưa được backtest.
// ─────────────────────────────────────────────────────────────

import type { StockIndicatorResult } from '@/types';

// ── Fixed model parameters (không cho người dùng chỉnh) ───────
export const SCORE_WEIGHTS = { trend: 0.4, breakout: 0.3, moneyFlow: 0.3 } as const;
export const MIN_LIQUIDITY_VND = 1e9; // 1 tỷ VND/phiên (TB 20 phiên) — ngưỡng giả định
export const MAX_RSI = 80;            // loại RSI quá mua cực đoan
export const MIN_BARS = 50;           // cần đủ phiên để tính MA50
export const STRONG_MOVE_PCT = 5;     // 'Biến động mạnh': |% thay đổi trong ngày| >= 5%
export const CANDIDATE_TOP = 10;      // '★ Ứng viên': đủ điều kiện + đang đi lên + nằm trong top 10 điểm

export interface RankedStock {
  ticker: string;
  item: StockIndicatorResult;
  sector: string | null;
  rank: number;
  score: number;        // 0–100
  trend: number;        // 0–100
  breakout: number;     // 0–100
  moneyFlow: number;    // 0–100
  returnPerVol: number | null; // LN/BĐ: lợi nhuận 1 tháng / biến động
  aboveMa50: boolean;
  liquidityVnd: number | null; // giá × volume TB 20 phiên
  eligible: boolean;
  rising: boolean;      // giá > MA20 > MA50 và tuần dương
  strongMove: boolean;  // |% ngày| >= STRONG_MOVE_PCT
  candidate: boolean;   // đủ điều kiện + đang đi lên + hạng <= CANDIDATE_TOP
  rankDelta: number | null; // dương = thăng hạng
  isNew: boolean;       // mới vào tập đủ điều kiện so với phiên trước
}

// ── Helpers ───────────────────────────────────────────────────

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

function sma(values: number[], n: number): number | null {
  if (values.length < n) return null;
  let s = 0;
  for (let i = values.length - n; i < values.length; i++) s += values[i];
  return s / n;
}

function bbPercent(item: StockIndicatorResult): number | null {
  const { bbUpper, bbLower, price } = item;
  if (!bbUpper || !bbLower || bbUpper === bbLower) return null;
  return ((price - bbLower) / (bbUpper - bbLower)) * 100;
}

/** Lợi nhuận 1 tháng chia biến động (độ lệch chuẩn return ngày, quy đổi 21 phiên). */
function returnPerVol(closes: number[], change1m: number | null | undefined): number | null {
  if (change1m == null || closes.length < 22) return null;
  const tail = closes.slice(-61);
  const rets: number[] = [];
  for (let i = 1; i < tail.length; i++) rets.push(((tail[i] - tail[i - 1]) / tail[i - 1]) * 100);
  if (rets.length < 2) return null;
  const mean = rets.reduce((s, v) => s + v, 0) / rets.length;
  const variance = rets.reduce((s, v) => s + (v - mean) ** 2, 0) / (rets.length - 1);
  const sd = Math.sqrt(variance);
  return sd > 0 ? change1m / (sd * Math.sqrt(21)) : null;
}

// ── Component scores (mỗi nhóm tối đa 100 điểm) ───────────────

export function trendScore(item: StockIndicatorResult, ma20: number, ma50: number): number {
  let s = 0;
  if (item.price > ma50) s += 20;
  if (item.price > ma20) s += 10;
  if (ma20 > ma50) s += 15;
  if ((item.macdHistogram ?? 0) > 0) s += 15;
  s += 20 * clamp((item.change1m ?? 0) / 15, 0, 1);
  s += 20 * clamp((item.change3m ?? 0) / 30, 0, 1);
  return s;
}

export function breakoutScore(item: StockIndicatorResult): number {
  let s = 0;
  if (item.distFromHigh != null) s += 40 * clamp(1 + item.distFromHigh / 15, 0, 1); // sát đỉnh 6T
  const bb = bbPercent(item);
  if (bb != null) s += 25 * clamp((bb - 50) / 50, 0, 1);
  if (item.relVolume != null) s += 25 * clamp((item.relVolume - 1) / 1.5, 0, 1);
  if (item.bbUpperBreakout) s += 10;
  return s;
}

export function moneyFlowScore(item: StockIndicatorResult): number {
  let s = 0;
  if (item.mfi != null) s += 50 * clamp((item.mfi - 30) / 40, 0, 1);
  if ((item.obvTrend ?? 0) > 0) s += 30;
  // volume chỉ được tính khi giá tăng (tích lũy), không thưởng volume khi bán tháo
  if ((item.changePct ?? 0) > 0 && item.relVolume != null) s += 20 * clamp(item.relVolume / 2, 0, 1);
  return s;
}

// ── Ranking ───────────────────────────────────────────────────

export interface RankingResult {
  rows: RankedStock[];
  sessionDate: string | null; // ngày phiên mới nhất trong dữ liệu (YYYY-MM-DD, giờ VN)
}

export function sessionDateKey(unixSeconds: number): string {
  return new Date(unixSeconds * 1000).toLocaleDateString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' });
}

export function rankStocks(
  data: StockIndicatorResult[],
  sectorOf: (ticker: string) => string | null,
): RankingResult {
  const rows: RankedStock[] = [];
  let latestTs = 0;

  for (const item of data) {
    const closes = item.closes6m;
    if (item.error || !(item.price > 0) || !closes || closes.length < MIN_BARS) continue;
    const ma20 = sma(closes, 20);
    const ma50 = sma(closes, 50);
    if (ma20 == null || ma50 == null) continue;

    const trend = trendScore(item, ma20, ma50);
    const breakout = breakoutScore(item);
    const moneyFlow = moneyFlowScore(item);
    const score =
      trend * SCORE_WEIGHTS.trend + breakout * SCORE_WEIGHTS.breakout + moneyFlow * SCORE_WEIGHTS.moneyFlow;

    const aboveMa50 = item.price > ma50;
    const liquidityVnd = item.avgVolume20d != null ? item.avgVolume20d * item.price : null;
    const eligible =
      aboveMa50 &&
      liquidityVnd != null && liquidityVnd >= MIN_LIQUIDITY_VND &&
      (item.rsi == null || item.rsi <= MAX_RSI);
    const rising = item.price > ma20 && ma20 > ma50 && (item.change1w ?? 0) > 0;

    if (item.timestamp > latestTs) latestTs = item.timestamp;

    rows.push({
      ticker: item.ticker, item, sector: sectorOf(item.ticker),
      rank: 0, score, trend, breakout, moneyFlow,
      returnPerVol: returnPerVol(closes, item.change1m),
      aboveMa50, liquidityVnd, eligible, rising,
      strongMove: Math.abs(item.changePct ?? 0) >= STRONG_MOVE_PCT, candidate: false,
      rankDelta: null, isNew: false,
    });
  }

  rows.sort((a, b) => b.score - a.score || a.ticker.localeCompare(b.ticker));
  rows.forEach((r, i) => {
    r.rank = i + 1;
    r.candidate = r.eligible && r.rising && r.rank <= CANDIDATE_TOP;
  });

  return { rows, sessionDate: latestTs ? sessionDateKey(latestTs) : null };
}

// ── Hạng phiên trước (±HẠNG, MỚI) ─────────────────────────────

/**
 * Dựng lại dữ liệu của phiên giao dịch trước từ `item.prev` (API tính bằng cùng công thức
 * trên chuỗi bỏ phiên cuối). Nhờ vậy ±Hạng có ngay, không cần lưu snapshot trên trình duyệt.
 */
export function previousSessionItem(item: StockIndicatorResult): StockIndicatorResult | null {
  const p = item.prev;
  if (item.error || !p || !item.closes6m || item.closes6m.length < 2) return null;
  return {
    ...item,
    timestamp: p.timestamp, price: p.price, rsi: p.rsi, macdHistogram: p.macdHistogram,
    bbUpper: p.bbUpper, bbLower: p.bbLower, bbUpperBreakout: p.bbUpperBreakout,
    changePct: p.changePct, change1w: p.change1w, change1m: p.change1m, change3m: p.change3m,
    distFromHigh: p.distFromHigh, avgVolume20d: p.avgVolume20d, relVolume: p.relVolume,
    mfi: p.mfi, obvTrend: p.obvTrend,
    closes6m: item.closes6m.slice(0, -1),
    prev: undefined,
  };
}

export interface RankingWithPrevious extends RankingResult {
  prevSessionDate: string | null; // null = chưa có mã nào đủ dữ liệu phiên trước
}

/**
 * Xếp hạng hiện tại + xếp hạng lại ở phiên trước (cùng công thức, cùng tập mã) để gắn
 * ±hạng (dương = thăng hạng) và nhãn MỚI (vừa vào tập đủ điều kiện).
 */
export function rankWithPrevious(
  data: StockIndicatorResult[],
  sectorOf: (ticker: string) => string | null,
): RankingWithPrevious {
  const cur = rankStocks(data, sectorOf);
  const inCurrent = new Set(cur.rows.map(r => r.ticker));

  const prevItems: StockIndicatorResult[] = [];
  for (const item of data) {
    if (!inCurrent.has(item.ticker)) continue;
    const pi = previousSessionItem(item);
    if (pi) prevItems.push(pi);
  }
  const prev = rankStocks(prevItems, sectorOf);
  const prevByTicker = new Map(prev.rows.map(r => [r.ticker, r]));

  const rows = cur.rows.map(r => {
    const pr = prevByTicker.get(r.ticker);
    if (!pr) return r;
    return { ...r, rankDelta: pr.rank - r.rank, isNew: r.eligible && !pr.eligible };
  });

  return { rows, sessionDate: cur.sessionDate, prevSessionDate: prev.rows.length ? prev.sessionDate : null };
}

// ── Bộ lọc chip / tìm kiếm (thuần, dễ test) ───────────────────

export type RankChip =
  | 'all' | 'strong' | 'watch' | 'candidate' | 'eligible' | 'rising'
  | 'up' | 'down' | 'new' | 'adverse';

export interface ChipContext {
  bookmarks: ReadonlySet<string>; // mã người dùng đang theo dõi
  adverse: ReadonlySet<string>;   // mã có tin bất lợi gần đây
}

export function matchesChip(r: RankedStock, chip: RankChip, ctx: ChipContext): boolean {
  switch (chip) {
    case 'all':       return true;
    case 'strong':    return r.strongMove;
    case 'watch':     return ctx.bookmarks.has(r.ticker);
    case 'candidate': return r.candidate;
    case 'eligible':  return r.eligible;
    case 'rising':    return r.rising;
    case 'up':        return (r.rankDelta ?? 0) > 0;
    case 'down':      return (r.rankDelta ?? 0) < 0;
    case 'new':       return r.isNew;
    case 'adverse':   return ctx.adverse.has(r.ticker);
  }
}

export function matchesSearch(r: RankedStock, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return r.ticker.toLowerCase().includes(q) || (r.sector ?? '').toLowerCase().includes(q);
}

export function countChips(rows: RankedStock[], ctx: ChipContext): Record<RankChip, number> {
  const chips: RankChip[] = ['all', 'strong', 'watch', 'candidate', 'eligible', 'rising', 'up', 'down', 'new', 'adverse'];
  const out = {} as Record<RankChip, number>;
  for (const c of chips) out[c] = rows.filter(r => matchesChip(r, c, ctx)).length;
  return out;
}
