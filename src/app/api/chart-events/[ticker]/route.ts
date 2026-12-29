import { NextResponse, type NextRequest } from 'next/server';
import { toEvent, type RawNews } from '@/lib/companyEvents';
import { toNotice } from '@/lib/stockNotices';
import { toChartEvent } from '@/lib/chartEvents';
import { fromCafef, type CafefRow } from '@/lib/insiderTrades';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const cache = new Map<string, { at: number; items: unknown[] }>();
const TTL = 15 * 60_000;

async function cafef(ticker: string) {
  const res = await fetch(
    `https://cafef.vn/du-lieu/Ajax/PageNew/DataHistory/GDCoDong.ashx?Symbol=${ticker}&StartDate=&EndDate=&PageIndex=1&PageSize=500`,
    { headers: { 'User-Agent': 'Mozilla/5.0', Referer: 'https://cafef.vn/' }, cache: 'no-store', signal: AbortSignal.timeout(8_000) },
  );
  if (!res.ok) throw new Error(`CafeF trả lỗi ${res.status}`);
  const json: { Data?: { Data?: CafefRow[] } } = await res.json();
  const rows = json.Data?.Data;
  if (!Array.isArray(rows)) throw new Error('CafeF đổi định dạng dữ liệu');
  const items = fromCafef(rows);
  // có dòng mà không đọc được dòng nào: coi như sai định dạng để dùng nguồn dự phòng
  if (rows.length && !items.length) throw new Error('Không đọc được dữ liệu CafeF');
  return items;
}

export async function GET(_req: NextRequest, { params }: { params: Promise<{ ticker: string }> }) {
  const ticker = (await params).ticker.toUpperCase();
  if (!/^[A-Z0-9]{3}$/.test(ticker)) return NextResponse.json([]);
  const hit = cache.get(ticker);
  if (hit && Date.now() - hit.at < TTL) return NextResponse.json(hit.items);
  try {
    const items = await cafef(ticker);
    cache.set(ticker, { at: Date.now(), items });
    return NextResponse.json(items);
  } catch (e) {
    console.warn(`CafeF ${ticker}, chuyển sang VNDirect:`, e);
  }
  try {
    const q = `tagCodes:${ticker}~newsGroup:disclosure,rights_disclosure~locale:VN`;
    const res = await fetch(
      `https://api-finfo.vndirect.com.vn/v4/news?q=${q}&sort=newsDate:desc~newsTime:desc&size=500`,
      { headers: { 'User-Agent': 'Mozilla/5.0' }, cache: 'no-store', signal: AbortSignal.timeout(10_000) },
    );
    if (!res.ok) throw new Error(`VNDirect trả lỗi ${res.status}`);
    const json: { data?: RawNews[] } = await res.json();
    const items = (json.data ?? []).flatMap(r => toChartEvent(toNotice(toEvent(r, ticker), ticker)) ?? []);
    cache.set(ticker, { at: Date.now(), items });
    return NextResponse.json(items);
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'Unknown error' }, { status: 502 });
  }
}
