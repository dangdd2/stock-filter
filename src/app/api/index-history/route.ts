import { NextResponse } from 'next/server';
import { dayOf, type Series } from '@/lib/rrg';

export const dynamic = 'force-dynamic';

const HEADERS = { 'User-Agent': 'Mozilla/5.0' };
const DAY = 86400;

const toSeries = (t: number[] = [], c: (number | null)[] = []): Series =>
  t.flatMap((time, i) => (c[i] != null && c[i]! > 0 ? [{ day: dayOf(time), close: c[i]! }] : []));

async function getJson(url: string) {
  const res = await fetch(url, { headers: HEADERS, cache: 'no-store', signal: AbortSignal.timeout(6000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

const SOURCES: [string, () => Promise<Series>][] = [
  ['VNDirect', async () => {
    const now = Math.floor(Date.now() / 1000);
    const j = await getJson(`https://dchart-api.vndirect.com.vn/dchart/history?symbol=VNINDEX&resolution=D&from=${now - 200 * DAY}&to=${now}`);
    return toSeries(j.t, j.c);
  }],
  ['Yahoo', async () => {
    const j = await getJson('https://query1.finance.yahoo.com/v8/finance/chart/%5EVNINDEX.VN?interval=1d&range=6mo');
    const r = j.chart?.result?.[0];
    return toSeries(r?.timestamp, r?.indicators?.quote?.[0]?.close);
  }],
];

/** Lịch sử VN-Index; thử lần lượt các nguồn, bỏ qua nguồn thiếu hoặc cũ quá 10 ngày. */
export async function GET() {
  const fresh = dayOf(Math.floor(Date.now() / 1000) - 10 * DAY);
  for (const [source, load] of SOURCES) {
    try {
      const series = await load();
      if (series.length >= 60 && series[series.length - 1].day >= fresh) return NextResponse.json({ source, series });
    } catch (e) {
      console.warn(`VN-Index: nguồn ${source} lỗi`, e);
    }
  }
  return NextResponse.json({ error: 'Không lấy được VN-Index' }, { status: 502 });
}
