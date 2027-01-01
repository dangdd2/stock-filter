import { NextResponse, type NextRequest } from 'next/server';
import { fillSides } from '@/lib/ticks';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// API công khai nhưng không chính thức của Vietcap: có thể đổi hoặc chặn bất cứ lúc nào.
const VCI = 'https://trading.vietcap.com.vn';
const HEADERS = { 'User-Agent': 'Mozilla/5.0', 'Content-Type': 'application/json', Referer: `${VCI}/`, Origin: VCI };
const cache = new Map<string, { at: number; value: unknown }>();

async function call(url: string, body?: unknown) {
  const res = await fetch(url, { method: body ? 'POST' : 'GET', headers: HEADERS, body: body ? JSON.stringify(body) : undefined, cache: 'no-store', signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

type Raw = Record<string, unknown>;
const n = (v: unknown) => Number(v) || 0;

async function quote(symbol: string) {
  const [row] = await call(`${VCI}/api/price/symbols/getList`, { symbols: [symbol] });
  const info: Raw = row.listingInfo ?? {}, match: Raw = row.matchPrice ?? {}, book: Raw = row.bidAsk ?? {};
  const levels = (v: unknown) => ((v ?? []) as Raw[]).slice(0, 3).map(x => ({ price: n(x.price), volume: n(x.volume) }));
  return {
    name: String(info.organName ?? ''), board: String(info.board ?? ''),
    ceiling: n(info.ceiling), floor: n(info.floor), ref: n(info.refPrice), shares: n(info.listedShare),
    price: n(match.matchPrice), high: n(match.highest), low: n(match.lowest), open: n(match.openPrice), avg: n(match.avgMatchPrice),
    volume: n(match.accumulatedVolume), foreignBuy: n(match.foreignBuyVolume), foreignSell: n(match.foreignSellVolume),
    bids: levels(book.bidPrices), asks: levels(book.askPrices),
  };
}

async function ticks(symbol: string) {
  const rows: Raw[] = await call(`${VCI}/api/market-watch/LEData/getAll`, { symbol, limit: 30000, truncTime: null });
  return rows.map(r => {
    const side = String(r.matchType ?? '').toLowerCase()[0];
    return { t: n(r.truncTime), price: n(r.matchPrice), vol: n(r.matchVol), side: (side === 'b' ? 'M' : side === 's' ? 'B' : '') as 'M' | 'B' | '' };
  }).sort((a, b) => a.t - b.t);
}

/** Nến 1 phút của phiên gần nhất (giá tính bằng nghìn đồng). */
async function intraday(symbol: string) {
  const now = Math.floor(Date.now() / 1000);
  const j = await call(`https://dchart-api.vndirect.com.vn/dchart/history?symbol=${symbol}&resolution=1&from=${now - 14 * 86400}&to=${now}`);
  const all = ((j.t ?? []) as number[]).map((t, i) => ({ t, c: n(j.c?.[i]), v: n(j.v?.[i]) }));
  const day = (t: number) => Math.floor((t + 7 * 3600) / 86400);
  const last = all.at(-1);
  return last ? all.filter(b => day(b.t) === day(last.t)) : [];
}

export async function GET(_req: NextRequest, { params }: { params: Promise<{ ticker: string }> }) {
  const symbol = (await params).ticker.toUpperCase();
  if (!/^[A-Z0-9]{3,10}$/.test(symbol)) return NextResponse.json({ error: 'Mã không hợp lệ' }, { status: 400 });
  const hit = cache.get(symbol);
  if (hit && Date.now() - hit.at < 10_000) return NextResponse.json(hit.value);
  const [q, t, i] = await Promise.allSettled([quote(symbol), ticks(symbol), intraday(symbol)]);
  const value = {
    quote: q.status === 'fulfilled' ? q.value : null,
    ticks: t.status === 'fulfilled' ? fillSides(t.value, q.status === 'fulfilled' ? q.value.ref : 0) : null,
    intraday: i.status === 'fulfilled' ? i.value : null,
  };
  cache.set(symbol, { at: Date.now(), value });
  return NextResponse.json(value);
}
