import { NextResponse, type NextRequest } from 'next/server';
import { toEvent, type RawNews } from '@/lib/companyEvents';
import { NOTICE_DAYS, NOTICE_MAX_TICKERS, toNotice, type StockNotice } from '@/lib/stockNotices';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const cache = new Map<string, { at: number; items: StockNotice[] }>();
const TTL = 15 * 60_000;
const BATCH = 8;

async function load(ticker: string): Promise<StockNotice[]> {
  const hit = cache.get(ticker);
  if (hit && Date.now() - hit.at < TTL) return hit.items;
  const q = `tagCodes:${ticker}~newsGroup:disclosure,rights_disclosure~locale:VN`;
  const res = await fetch(
    `https://api-finfo.vndirect.com.vn/v4/news?q=${q}&sort=newsDate:desc~newsTime:desc&size=30`,
    { headers: { 'User-Agent': 'Mozilla/5.0' }, cache: 'no-store', signal: AbortSignal.timeout(10_000) },
  );
  if (!res.ok) throw new Error(`VNDirect trả lỗi ${res.status}`);
  const json: { data?: RawNews[] } = await res.json();
  const items = (json.data ?? []).map(r => toNotice(toEvent(r, ticker), ticker));
  cache.set(ticker, { at: Date.now(), items });
  return items;
}

export async function GET(req: NextRequest) {
  const tickers = [...new Set((req.nextUrl.searchParams.get('tickers') ?? '').toUpperCase().split(','))]
    .filter(t => /^[A-Z0-9]{3}$/.test(t))
    .slice(0, NOTICE_MAX_TICKERS);
  const since = new Date(Date.now() - NOTICE_DAYS * 86_400_000).toLocaleDateString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' });

  const items: StockNotice[] = [];
  let failed = 0;
  for (let i = 0; i < tickers.length; i += BATCH) {
    const results = await Promise.allSettled(tickers.slice(i, i + BATCH).map(load));
    for (const r of results) {
      if (r.status === 'fulfilled') items.push(...r.value.filter(n => n.date >= since));
      else failed++;
    }
  }
  if (tickers.length && failed === tickers.length) {
    return NextResponse.json({ error: 'Không tải được tin từ VNDirect' }, { status: 502 });
  }
  items.sort((a, b) => `${b.date} ${b.time}`.localeCompare(`${a.date} ${a.time}`));
  return NextResponse.json({ items, failed });
}
