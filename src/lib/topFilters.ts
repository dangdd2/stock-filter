// Bộ lọc nhanh của tab "Top cổ phiếu" trên Dashboard (hàm thuần).
import type { StockIndicatorResult as Stock } from '@/types';

export const NEAR_HIGH_PCT = 5;      // cách đỉnh 52 tuần không quá 5%
export const BASE_RANGE_PCT = 10;    // biên độ 20 phiên của nền tích luỹ
export const MIN_AVG_VOLUME = 100_000; // bỏ mã gần như không có thanh khoản
export const MIN_RS = 70;            // RS 3 tháng thuộc 30% mạnh nhất
export const MIN_ROE = 15;           // ROE 4 quý gần nhất (%)

const avg = (a: number[] | undefined, n: number, back = 0) => {
  const part = a?.slice(0, a.length - back).slice(-n);
  return part && part.length === n ? part.reduce((s, v) => s + v, 0) / n : null;
};

export const liquid = (s: Stock) => (s.avgVolume20d ?? 0) >= MIN_AVG_VOLUME;

/** high52: giá cao nhất khoảng 250 phiên (chưa có thì không khớp). */
export const nearHigh = (s: Stock, high52: number | undefined) =>
  !!high52 && s.price >= high52 * (1 - NEAR_HIGH_PCT / 100);

/** Nền giá hẹp trong 20 phiên, khối lượng 5 phiên không cao hơn trung bình 20 phiên. */
export function accumulating(s: Stock) {
  const highs = s.highs6m?.slice(-20), lows = s.lows6m?.slice(-20);
  const v5 = avg(s.volumes6m, 5), v20 = avg(s.volumes6m, 20);
  if (!highs || highs.length < 20 || !lows || lows.length < 20 || v5 == null || !v20) return false;
  const low = Math.min(...lows);
  return low > 0 && (Math.max(...highs) / low - 1) * 100 <= BASE_RANGE_PCT && v5 <= v20;
}

/** Phiên trước đóng cửa tại hoặc dưới MA10, phiên này nằm trên MA10. */
export function crossedMa10(s: Stock) {
  const now = avg(s.closes6m, 10), before = avg(s.closes6m, 10, 1), prev = s.closes6m?.at(-2);
  return now != null && before != null && prev != null && prev <= before && s.price > now;
}

/** Giá > MA20 > MA50. */
export function uptrend(s: Stock) {
  const m20 = avg(s.closes6m, 20), m50 = avg(s.closes6m, 50);
  return m20 != null && m50 != null && s.price > m20 && m20 > m50;
}
