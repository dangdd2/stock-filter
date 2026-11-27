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

const SNAPSHOT_KEY = 'vn_stock_rank_snapshots';
const MAX_SNAPSHOTS = 10;
const COMPARABLE_RATIO: [number, number] = [0.8, 1.25]; // số mã hôm nay / snapshot trước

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
  rankDelta: number | null; // dương = thăng hạng
  isNew: boolean;       // mới vào tập đủ điều kiện so với snapshot trước
}

export interface RankSnapshot {
  date: string;              // YYYY-MM-DD (ngày của phiên giao dịch)
  count: number;
  ranks: Record<string, number>;
  eligible: string[];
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
      rankDelta: null, isNew: false,
    });
  }

  rows.sort((a, b) => b.score - a.score || a.ticker.localeCompare(b.ticker));
  rows.forEach((r, i) => { r.rank = i + 1; });

  return { rows, sessionDate: latestTs ? sessionDateKey(latestTs) : null };
}

// ── Snapshots (±HẠNG, MỚI) ────────────────────────────────────

export function previousSnapshot(snaps: RankSnapshot[], sessionDate: string | null): RankSnapshot | null {
  if (!sessionDate) return null;
  const older = snaps.filter(s => s.date < sessionDate).sort((a, b) => a.date.localeCompare(b.date));
  return older.length ? older[older.length - 1] : null;
}

/**
 * Gắn ±hạng và nhãn MỚI so với snapshot phiên trước.
 * Chỉ so sánh khi số mã gần bằng snapshot trước (tránh so sánh khi người dùng
 * đổi tập mã), nếu không thì trả về comparable=false và không gắn gì.
 */
export function applyRankDeltas(
  rows: RankedStock[],
  prev: RankSnapshot | null,
): { rows: RankedStock[]; comparable: boolean } {
  if (!prev || prev.count === 0) return { rows, comparable: false };
  const ratio = rows.length / prev.count;
  if (ratio < COMPARABLE_RATIO[0] || ratio > COMPARABLE_RATIO[1]) return { rows, comparable: false };

  const prevEligible = new Set(prev.eligible);
  const next = rows.map(r => {
    const pr = prev.ranks[r.ticker];
    return {
      ...r,
      rankDelta: pr != null ? pr - r.rank : null,
      // MỚI = đã có trong snapshot trước nhưng chưa đủ điều kiện, nay đủ điều kiện
      isNew: pr != null && !prevEligible.has(r.ticker) && r.eligible,
    };
  });
  return { rows: next, comparable: true };
}

/** Ghi snapshot của phiên hiện tại; trong cùng phiên không bao giờ ghi đè bằng tập nhỏ hơn. */
export function upsertSnapshot(
  snaps: RankSnapshot[],
  rows: RankedStock[],
  sessionDate: string,
): RankSnapshot[] {
  const existing = snaps.find(s => s.date === sessionDate);
  if (existing && rows.length < existing.count) return snaps;

  const ranks: Record<string, number> = {};
  rows.forEach(r => { ranks[r.ticker] = r.rank; });
  const snap: RankSnapshot = {
    date: sessionDate,
    count: rows.length,
    ranks,
    eligible: rows.filter(r => r.eligible).map(r => r.ticker),
  };
  return [...snaps.filter(s => s.date !== sessionDate), snap]
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-MAX_SNAPSHOTS);
}

// ── localStorage ──────────────────────────────────────────────

export function loadSnapshots(): RankSnapshot[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(SNAPSHOT_KEY);
    return raw ? (JSON.parse(raw) as RankSnapshot[]) : [];
  } catch { return []; }
}

export function saveSnapshots(snaps: RankSnapshot[]): void {
  if (typeof window === 'undefined') return;
  try { localStorage.setItem(SNAPSHOT_KEY, JSON.stringify(snaps)); } catch { /* quota */ }
}
