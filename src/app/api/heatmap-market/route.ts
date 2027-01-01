import { NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// API công khai nhưng không chính thức của Vietcap: có thể đổi hoặc chặn bất cứ lúc nào.
const VCI = 'https://trading.vietcap.com.vn';
const HEADERS = { 'User-Agent': 'Mozilla/5.0', 'Content-Type': 'application/json', Referer: `${VCI}/`, Origin: VCI };
const FLOORS = ['HOSE', 'HNX', 'UPCOM'] as const;

export type MarketInfo = Record<string, { floor: (typeof FLOORS)[number]; shares: number }>;

let cache: { at: number; value: MarketInfo } | null = null;

async function call<T>(path: string, body?: unknown): Promise<T> {
  const res = await fetch(`${VCI}/api/price/${path}`, {
    method: body ? 'POST' : 'GET', headers: HEADERS, body: body ? JSON.stringify(body) : undefined,
    cache: 'no-store', signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

/** Sàn niêm yết và số cổ phiếu niêm yết của từng mã (để lọc theo sàn, tính vốn hoá). */
export async function GET() {
  if (cache && Date.now() - cache.at < 3600_000) return NextResponse.json(cache.value);
  const value: MarketInfo = {};
  try {
    for (const floor of FLOORS) {
      const symbols = (await call<{ symbol: string }[]>(`symbols/getByGroup?group=${floor}`)).map(s => s.symbol);
      for (const s of symbols) value[s] = { floor, shares: 0 };
      for (let i = 0; i < symbols.length; i += 400) {
        const rows = await call<{ listingInfo?: { symbol?: string; listedShare?: number } }[]>('symbols/getList', { symbols: symbols.slice(i, i + 400) });
        for (const { listingInfo: info } of rows) if (info?.symbol && value[info.symbol]) value[info.symbol].shares = Number(info.listedShare) || 0;
      }
    }
  } catch (e) {
    console.warn('Thông tin niêm yết lỗi', e);
    return NextResponse.json({ error: 'Không lấy được thông tin niêm yết' }, { status: 502 });
  }
  cache = { at: Date.now(), value };
  return NextResponse.json(value);
}
