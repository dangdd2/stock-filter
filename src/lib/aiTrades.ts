// "AI Mua/Bán": bộ quy tắc cố định chạy lại trên nến ngày, khớp lệnh ở giá đóng cửa.
import type { StockIndicatorResult } from '@/types';

export const AI_RULES = 'Mua mới: đóng cửa vượt đỉnh 20 phiên, trên MA50, khối lượng từ 1,5 lần trung bình 20 phiên. Mua thêm (tối đa 3 lệnh): cách lệnh trước ít nhất 3 phiên, vượt đỉnh 10 phiên và cao hơn giá mua trước, khối lượng trên trung bình. Bán hết: lỗ 7% so với giá vốn hoặc đóng cửa dưới MA20 quá 2%, sau ít nhất 2 phiên từ lệnh mua cuối.';

export interface Buy { i: number; time: number; price: number }
export interface Trade { buys: Buy[]; cost: number; exit?: Buy }

const avg = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;

export function runAiTrades(c: number[], h: number[], v: number[], t: number[]): Trade[] {
  const trades: Trade[] = [];
  let open: Trade | undefined;
  for (let i = 49; i < c.length; i++) {
    const at = { i, time: t[i], price: c[i] };
    const ma20 = avg(c.slice(i - 19, i + 1));
    const vol20 = avg(v.slice(i - 20, i));
    const breaks = (n: number) => c[i] > Math.max(...h.slice(i - n, i));
    if (!open) {
      if (breaks(20) && c[i] > avg(c.slice(i - 49, i + 1)) && v[i] >= 1.5 * vol20) {
        open = { buys: [at], cost: c[i] };
        trades.push(open);
      }
      continue;
    }
    const last = open.buys[open.buys.length - 1];
    if (i - last.i >= 2 && (c[i] <= open.cost * 0.93 || c[i] < ma20 * 0.98)) {
      open.exit = at;
      open = undefined;
    } else if (open.buys.length < 3 && i - last.i >= 3 && c[i] > last.price && breaks(10) && v[i] > vol20) {
      open.buys.push(at);
      open.cost = avg(open.buys.map(b => b.price)); // mỗi lệnh cùng khối lượng
    }
  }
  return trades;
}

export interface Position extends Trade { ticker: string; item: StockIndicatorResult; now: number; pnl: number }

/** Vị thế đang mở, hoặc các vị thế đã bán trong 20 phiên gần nhất. */
export function findPositions(data: StockIndicatorResult[], sold: boolean): Position[] {
  return data.flatMap(item => {
    const { closes6m: c, highs6m: h, volumes6m: v, times6m: t } = item;
    if (item.error || !c || !h || !v || !t) return [];
    return runAiTrades(c, h, v, t)
      .filter(x => sold ? x.exit && x.exit.i >= c.length - 20 : !x.exit)
      .map(x => {
        const now = x.exit?.price ?? item.price;
        return { ...x, ticker: item.ticker, item, now, pnl: (now / x.cost - 1) * 100 };
      });
  });
}
