// Định dạng hiển thị cho Bảng xếp hạng (thuần, không phụ thuộc React)

/** Giá tính theo nghìn đồng, tối đa 2 số lẻ, bỏ số 0 thừa: 13300 → "13.3", 22950 → "22.95", 97000 → "97". */
export function fmtPriceK(price: number): string {
  return String(Number((price / 1000).toFixed(2)));
}

/** Khối lượng cổ phiếu: 5_000_000 → "5.0tr", 360_400 → "360k". */
export function fmtVolume(v: number | null | undefined): string {
  if (v == null || !Number.isFinite(v)) return '—';
  if (v >= 1e6) return `${(v / 1e6).toFixed(1)}tr`;
  if (v >= 1e3) return `${Math.round(v / 1e3)}k`;
  return String(Math.round(v));
}

/** Khoảng thời gian đã trôi qua: 29s, 1m29s, 2h05m. */
export function fmtAgo(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m${String(s % 60).padStart(2, '0')}s`;
  return `${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}m`;
}

/** HH:MM:SS theo giờ Việt Nam. */
export function fmtClock(d: Date): string {
  return d.toLocaleTimeString('vi-VN', { hour12: false, timeZone: 'Asia/Ho_Chi_Minh' });
}

/** Màu chữ cho cột Điểm: >= 70 xanh, 40–70 vàng, < 40 cam. */
export function scoreTone(score: number): 'high' | 'mid' | 'low' {
  return score >= 70 ? 'high' : score >= 40 ? 'mid' : 'low';
}
