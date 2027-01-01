// Nến 1 giờ khoảng 1 năm: VNDirect, lỗi thì Vietcap. Giá trả về tính bằng đồng như nến ngày.
// Mốc giờ đã cộng 7 tiếng vì thư viện vẽ biểu đồ hiển thị theo UTC.
import type { RawBar } from '@/lib/vietcapChart';

const VCI = 'https://trading.vietcap.com.vn';
const cache = new Map<string, { at: number; bars: RawBar[] }>();
type Series = { t?: (number | string)[]; o?: number[]; h?: number[]; l?: number[]; c?: number[]; v?: number[] };

const toBars = (d: Series | undefined, unit: number): RawBar[] => (d?.t ?? []).map((t, i) => ({
  time: Number(t) + 7 * 3600,
  open: Number(d?.o?.[i]) * unit, high: Number(d?.h?.[i]) * unit, low: Number(d?.l?.[i]) * unit, close: Number(d?.c?.[i]) * unit,
  volume: Number(d?.v?.[i]) || 0,
})).filter(b => b.time > 0 && b.open > 0 && b.close > 0).sort((a, b) => a.time - b.time);

async function vndirect(symbol: string, from: number, to: number) {
  const res = await fetch(`https://dchart-api.vndirect.com.vn/dchart/history?symbol=${symbol}&resolution=60&from=${from}&to=${to}`,
    { headers: { 'User-Agent': 'Mozilla/5.0' }, cache: 'no-store', signal: AbortSignal.timeout(8_000) });
  if (!res.ok) throw new Error(`VNDirect trả lỗi ${res.status}`);
  return toBars(await res.json(), 1000);
}

async function vietcap(symbol: string, from: number, to: number) {
  const res = await fetch(`${VCI}/api/chart/OHLCChart/gap-chart`, {
    method: 'POST', cache: 'no-store', signal: AbortSignal.timeout(8_000),
    headers: { 'User-Agent': 'Mozilla/5.0', 'Content-Type': 'application/json', Origin: VCI, Referer: `${VCI}/` },
    body: JSON.stringify({ symbols: [symbol], from, to, timeFrame: 'ONE_HOUR', countBack: 1300 }),
  });
  if (!res.ok) throw new Error(`Vietcap trả lỗi ${res.status}`);
  return toBars(((await res.json()) as Series[] | null)?.[0], 1);
}

export async function fetchHourlyBars(symbol: string): Promise<RawBar[]> {
  const hit = cache.get(symbol);
  if (hit && Date.now() - hit.at < 60_000) return hit.bars;
  const to = Math.floor(Date.now() / 1000), from = to - 365 * 86400;
  let bars = await vndirect(symbol, from, to).catch(() => [] as RawBar[]);
  if (!bars.length) bars = await vietcap(symbol, from, to);
  if (!bars.length) throw new Error(`Không có dữ liệu giờ của ${symbol}`);
  cache.set(symbol, { at: Date.now(), bars });
  return bars;
}
