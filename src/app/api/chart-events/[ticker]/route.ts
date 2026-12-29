import { NextResponse, type NextRequest } from 'next/server';
import YahooFinance from 'yahoo-finance2';
import { fillDividends, quarterFigures, reportQuarter, type Quarter } from '@/lib/eventFigures';
import { vietcapQuarters } from '@/lib/vietcapFigures';
import { fullText, toEvent, type RawNews } from '@/lib/companyEvents';
import { toNotice } from '@/lib/stockNotices';
import { MARKS, toChartEvent, type ChartEvent } from '@/lib/chartEvents';
import { attachDocs, fromCafef, type CafefRow, type Doc } from '@/lib/insiderTrades';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const cache = new Map<string, { at: number; items: unknown[] }>();
const TTL = 15 * 60_000;
const yf = new YahooFinance({ suppressNotices: ['yahooSurvey'] });

async function quarters(ticker: string) {
  try {
    return await vietcapQuarters(ticker);
  } catch (e) {
    console.warn(`Vietcap BCTC ${ticker}, chuyển sang Yahoo:`, e);
  }
  const rows = await yf.fundamentalsTimeSeries(`${ticker}.VN`, {
    period1: new Date(Date.now() - 6 * 365 * 86_400_000), type: 'quarterly', module: 'financials',
  }, { validateResult: false });
  return quarterFigures(rows as unknown as Quarter[]);
}

const cafefUrl = (ticker: string) =>
  `https://cafef.vn/du-lieu/Ajax/PageNew/DataHistory/GDCoDong.ashx?Symbol=${ticker}&StartDate=&EndDate=&PageIndex=1&PageSize=500`;
const CAFEF_HEADERS = { 'User-Agent': 'Mozilla/5.0', Referer: 'https://cafef.vn/' };

/** Chỉ khi chạy dev: trả dữ liệu thô của các nguồn giao dịch nội bộ để đối chiếu định dạng. */
async function diagnose(ticker: string, q: string) {
  const day = (d: Date) => d.toISOString().slice(0, 10);
  const sources = {
    cafef: cafefUrl(ticker),
    vietcap: `https://iq.vietcap.com.vn/api/iq-insight-service/v1/events?ticker=${ticker}&fromDate=${day(new Date(Date.now() - 200 * 86_400_000))}&toDate=${day(new Date())}&page=0&size=50`,
  };
  const out = await Promise.all(Object.entries(sources).map(async ([name, url]) => {
    try {
      const res = await fetch(url, {
        headers: name === 'cafef' ? CAFEF_HEADERS : { 'User-Agent': 'Mozilla/5.0', Origin: 'https://trading.vietcap.com.vn', Referer: 'https://trading.vietcap.com.vn/' },
        cache: 'no-store', signal: AbortSignal.timeout(10_000),
      });
      const text = await res.text();
      let body = text.slice(0, 4000);
      if (q && name === 'cafef') {
        const rows: unknown[] = JSON.parse(text)?.Data?.Data ?? [];
        body = JSON.stringify(rows.filter(r => JSON.stringify(r).toLowerCase().includes(q)));
      }
      return [name, { url, status: res.status, body }];
    } catch (e) {
      return [name, { url, error: String(e) }];
    }
  }));
  return Object.fromEntries(out);
}

async function cafef(ticker: string) {
  const res = await fetch(
    cafefUrl(ticker),
    { headers: CAFEF_HEADERS, cache: 'no-store', signal: AbortSignal.timeout(8_000) },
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

async function vndirect(ticker: string): Promise<{ events: ChartEvent[]; docs: Doc[] }> {
  const q = `tagCodes:${ticker}~newsGroup:disclosure,rights_disclosure~locale:VN`;
  const res = await fetch(
    `https://api-finfo.vndirect.com.vn/v4/news?q=${q}&sort=newsDate:desc~newsTime:desc&size=500`,
    { headers: { 'User-Agent': 'Mozilla/5.0' }, cache: 'no-store', signal: AbortSignal.timeout(10_000) },
  );
  if (!res.ok) throw new Error(`VNDirect trả lỗi ${res.status}`);
  const json: { data?: RawNews[] } = await res.json();
  const items = (json.data ?? []).map(r => ({ notice: toNotice(toEvent(r, ticker), ticker), text: fullText(r) }));
  return {
    events: fillDividends(items.flatMap(({ notice, text }) => toChartEvent({ ...notice, summary: [text] }) ?? [])),
    docs: items.map(({ notice, text }) => ({ title: notice.title, text, date: notice.date, url: notice.url })),
  };
}

export async function GET(req: NextRequest, { params }: { params: Promise<{ ticker: string }> }) {
  const ticker = (await params).ticker.toUpperCase();
  if (!/^[A-Z0-9]{3}$/.test(ticker)) return NextResponse.json([]);
  if (process.env.NODE_ENV !== 'production' && req.nextUrl.searchParams.has('debug')) return NextResponse.json(await diagnose(ticker, (req.nextUrl.searchParams.get('q') ?? '').toLowerCase()));
  const hit = cache.get(ticker);
  if (hit && Date.now() - hit.at < TTL) return NextResponse.json(hit.items);

  const [insiders, news, figures] = await Promise.allSettled([cafef(ticker), vndirect(ticker), quarters(ticker)]);
  if (figures.status === 'rejected') console.warn(`Yahoo BCTC ${ticker}:`, figures.reason);
  if (insiders.status === 'rejected') console.warn(`CafeF ${ticker}, mua/bán lấy từ VNDirect:`, insiders.reason);
  if (news.status === 'rejected') console.warn(`VNDirect ${ticker}:`, news.reason);
  if (insiders.status === 'rejected' && news.status === 'rejected') {
    return NextResponse.json({ error: 'Không lấy được sự kiện' }, { status: 502 });
  }
  const numbers = figures.status === 'fulfilled' ? figures.value : new Map<string, string>();
  const own = (news.status === 'fulfilled' ? news.value.events : [])
    .map(e => (e.kind === 'report' ? { ...e, detail: numbers.get(reportQuarter(e.title)) ?? '' } : e));
  // ĐHĐCĐ, giao dịch bổ sung, BCTC luôn từ VNDirect; mua/bán ưu tiên CafeF
  const items = insiders.status === 'fulfilled' ? [...attachDocs(insiders.value, news.status === 'fulfilled' ? news.value.docs : []), ...own.filter(e => !MARKS[e.kind].top)] : own;
  // thiếu một nguồn thì không nhớ, để lần sau thử lại
  if (insiders.status === 'fulfilled' && news.status === 'fulfilled' && figures.status === 'fulfilled') cache.set(ticker, { at: Date.now(), items });
  return NextResponse.json(items);
}
