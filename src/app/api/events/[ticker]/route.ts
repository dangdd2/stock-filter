import { NextResponse, type NextRequest } from 'next/server';
import { classify, toEvent, type CompanyEvents, type RawNews } from '@/lib/companyEvents';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const cache = new Map<string, { at: number; value: CompanyEvents }>();
const TTL = 15 * 60_000;

async function load(ticker: string, groups: string, size: number) {
  const q = `tagCodes:${ticker}~newsGroup:${groups}~locale:VN`;
  const res = await fetch(
    `https://api-finfo.vndirect.com.vn/v4/news?q=${q}&sort=newsDate:desc~newsTime:desc&size=${size}`,
    { headers: { 'User-Agent': 'Mozilla/5.0' }, cache: 'no-store', signal: AbortSignal.timeout(10_000) },
  );
  if (!res.ok) throw new Error(`VNDirect trả lỗi ${res.status}`);
  const json: { data?: RawNews[] } = await res.json();
  return (json.data ?? []).map(r => toEvent(r, ticker));
}

export async function GET(_req: NextRequest, { params }: { params: Promise<{ ticker: string }> }) {
  const ticker = (await params).ticker.toUpperCase();
  if (!/^[A-Z0-9]{3}$/.test(ticker)) return NextResponse.json({ error: 'Mã không hợp lệ' }, { status: 400 });

  const hit = cache.get(ticker);
  if (hit && Date.now() - hit.at < TTL) return NextResponse.json(hit.value);
  try {
    const [reports, disclosures] = await Promise.all([
      load(ticker, 'analytic_report', 200),
      load(ticker, 'disclosure,rights_disclosure,company_news', 1000),
    ]);
    const value = classify(reports, disclosures);
    cache.set(ticker, { at: Date.now(), value });
    return NextResponse.json(value);
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'Lỗi tải dữ liệu' }, { status: 502 });
  }
}
