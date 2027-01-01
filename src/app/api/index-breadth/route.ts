import { NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// API công khai nhưng không chính thức của Vietcap: có thể đổi hoặc chặn bất cứ lúc nào.
const VCI = 'https://trading.vietcap.com.vn';
const HEADERS = { 'User-Agent': 'Mozilla/5.0', 'Content-Type': 'application/json', Referer: `${VCI}/`, Origin: VCI };
const GROUPS: [index: string, group: string][] = [['VNINDEX', 'HOSE'], ['VN30', 'VN30'], ['UPCOM', 'UPCOM']];

export type Breadth = { up: number; flat: number; down: number; volume: number; value: number /* tỷ đồng, khớp lệnh */ };
type Row = { listingInfo?: { refPrice?: number }; matchPrice?: { matchPrice?: number; avgMatchPrice?: number; accumulatedVolume?: number } };

let cache: { at: number; value: Record<string, Breadth> } | null = null;

async function call<T>(path: string, body?: unknown): Promise<T> {
  const res = await fetch(`${VCI}/api/price/${path}`, {
    method: body ? 'POST' : 'GET', headers: HEADERS, body: body ? JSON.stringify(body) : undefined,
    cache: 'no-store', signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

async function load(group: string): Promise<Breadth | null> {
  const symbols = (await call<{ symbol: string }[]>(`symbols/getByGroup?group=${group}`)).map(s => s.symbol);
  const total: Breadth = { up: 0, flat: 0, down: 0, volume: 0, value: 0 };
  for (let i = 0; i < symbols.length; i += 400) {
    for (const r of await call<Row[]>('symbols/getList', { symbols: symbols.slice(i, i + 400) })) {
      const price = Number(r.matchPrice?.matchPrice) || 0, ref = Number(r.listingInfo?.refPrice) || 0;
      const volume = Number(r.matchPrice?.accumulatedVolume) || 0;
      if (!price || !ref) continue; // chưa khớp lệnh
      total[price > ref ? 'up' : price < ref ? 'down' : 'flat']++;
      total.volume += volume;
      total.value += volume * (Number(r.matchPrice?.avgMatchPrice) || price) / 1e9;
    }
  }
  return total.volume > 0 ? total : null;
}

/** Số mã tăng / đứng / giảm, khối lượng và giá trị khớp của từng rổ chỉ số. Rổ nào lỗi thì bỏ qua. */
export async function GET() {
  if (cache && Date.now() - cache.at < 30_000) return NextResponse.json(cache.value);
  const value: Record<string, Breadth> = {};
  await Promise.all(GROUPS.map(async ([index, group]) => {
    try {
      const b = await load(group);
      if (b) value[index] = b;
    } catch (e) {
      console.warn(`Độ rộng ${group} lỗi`, e);
    }
  }));
  cache = { at: Date.now(), value };
  return NextResponse.json(value);
}
