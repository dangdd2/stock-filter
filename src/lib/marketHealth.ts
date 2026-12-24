import type { StockIndicatorResult } from '@/types';

export interface HealthPoint { ago: number; mood: number; risk: number }

/**
 * Lịch sử tâm lý và rủi ro của rổ theo dõi, canh theo số phiên tính từ phiên mới nhất.
 * Tâm lý: trung bình của tỷ lệ mã tăng và RSI14 (dạng trung bình đơn). Rủi ro: tỷ lệ mã đóng cửa dưới MA20.
 */
export function marketHealth(data: StockIndicatorResult[], sessions = 100): HealthPoint[] {
  const series = data.filter(d => !d.error && (d.closes6m?.length ?? 0) > 20).map(d => d.closes6m!);
  const out: HealthPoint[] = [];
  for (let ago = sessions - 1; ago >= 0; ago--) {
    let n = 0, up = 0, down = 0, rsi = 0, below = 0;
    for (const c of series) {
      const end = c.length - 1 - ago;
      if (end < 20) continue;
      n++;
      if (c[end] > c[end - 1]) up++;
      if (c[end] < c[end - 1]) down++;
      let gain = 0, loss = 0;
      for (let i = end - 13; i <= end; i++) {
        const diff = c[i] - c[i - 1];
        if (diff > 0) gain += diff; else loss -= diff;
      }
      rsi += gain + loss ? (gain / (gain + loss)) * 100 : 50;
      let sum = 0;
      for (let i = end - 19; i <= end; i++) sum += c[i];
      if (c[end] < sum / 20) below++;
    }
    if (!n) continue;
    const breadth = up + down ? (up / (up + down)) * 100 : 50;
    out.push({ ago, mood: Math.round((breadth + rsi / n) * 50) / 100, risk: Math.round((below / n) * 100) / 100 });
  }
  return out;
}
