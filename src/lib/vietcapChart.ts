// Nến ngày từ Vietcap (API công khai, không chính thức; định dạng theo thư viện vnstock-js).
// Dùng chung cho HOSE, HNX, UPCoM, không cần đuôi mã như Yahoo. Giá tính bằng đồng.
const VCI = 'https://trading.vietcap.com.vn';
const BARS: Record<'6mo' | '2y' | '5y' | '10y', number> = { '6mo': 130, '2y': 520, '5y': 1300, '10y': 2600 };

export type RawBar = { time: number; open: number; high: number; low: number; close: number; volume: number };
type Gap = { symbol?: string; t?: (number | string)[]; o?: number[]; h?: number[]; l?: number[]; c?: number[]; v?: number[] };

/** Đưa mốc giờ về 09:00 giờ VN của ngày đó (như Yahoo), để hai nguồn khớp nhau khi so sánh mã. */
export const sessionTime = (t: number) => Math.floor((t + 7 * 3600) / 86400) * 86400 + 2 * 3600;

/** Một lệnh gọi cho nhiều mã. Mã không có dữ liệu thì không có trong kết quả. */
export async function fetchVietcapMany(tickers: string[], range: '6mo' | '2y' | '5y' | '10y'): Promise<Map<string, RawBar[]>> {
  const symbols = tickers.map(t => t.trim().toUpperCase());
  const to = Math.floor(Date.now() / 1000);
  const countBack = BARS[range];
  const res = await fetch(`${VCI}/api/chart/OHLCChart/gap-chart`, {
    method: 'POST', cache: 'no-store', signal: AbortSignal.timeout(8_000),
    headers: { 'User-Agent': 'Mozilla/5.0', Accept: 'application/json', 'Content-Type': 'application/json', Origin: VCI, Referer: `${VCI}/` },
    body: JSON.stringify({ symbols, from: to - countBack * 2 * 86400, to, timeFrame: 'ONE_DAY', countBack }),
  });
  if (!res.ok) throw new Error(`Vietcap trả lỗi ${res.status}`);
  const out = new Map<string, RawBar[]>();
  for (const d of ((await res.json()) as Gap[] | null) ?? []) {
    const bars = (d.t ?? []).map((t, i) => ({
      time: sessionTime(Number(t)),
      open: Number(d.o?.[i]), high: Number(d.h?.[i]), low: Number(d.l?.[i]), close: Number(d.c?.[i]),
      volume: Number(d.v?.[i]) || 0,
    })).filter(b => b.time > 0 && b.open > 0 && b.high > 0 && b.low > 0 && b.close > 0);
    if (d.symbol && bars.length) out.set(d.symbol.toUpperCase(), bars.sort((a, b) => a.time - b.time));
  }
  return out;
}

export async function fetchVietcapBars(ticker: string, range: '6mo' | '2y' | '5y' | '10y'): Promise<RawBar[]> {
  const symbol = ticker.trim().toUpperCase();
  const bars = (await fetchVietcapMany([symbol], range)).get(symbol);
  if (!bars) throw new Error(`Vietcap không có dữ liệu ${symbol}`);
  return bars;
}
