import { NextResponse } from 'next/server';
import { BASE, get, type Field, type Row } from '@/lib/vietcapFigures';
import { label, series } from '@/lib/fundamental';

export const dynamic = 'force-dynamic';

// Công ty chứng khoán có cổ phiếu niêm yết hoặc đăng ký giao dịch. Công ty chưa lên sàn không nằm trong tổng.
const BROKERS = 'SSI VND VCI HCM SHS MBS FTS BSI CTS VIX AGR ORS TVS VDS DSE EVS APG BVS PSI VFS TVB APS WSS HBS SBS AAS ABW VUA CSI DSC TCI BMS IVS PHS VIG HAC TCX VPX VCK'.split(' ');
const FROM = 2024;
const TTL = 12 * 60 * 60 * 1000;

type Quarter = { q: string; margin: number; equity: number; ratio: number; firms: number };
type Body = { quarters: Quarter[]; index: { t: number; c: number }[] };
let cache: { body: Body; expiresAt: number } | null = null;

async function broker(ticker: string) {
  const url = `${BASE}/${ticker}/financial-statement`;
  const [metrics, statement] = await Promise.all([
    get<{ BALANCE_SHEET?: Field[] }>(`${url}/metrics`),
    get<{ quarters?: Row[] }>(`${url}?section=BALANCE_SHEET&period=Q`),
  ]);
  const rows = (statement.quarters ?? []).filter(r => Number(r.yearReport) >= FROM && r.lengthReport && r.lengthReport <= 4);
  const s = { fields: metrics.BALANCE_SHEET ?? [], rows };
  // BCTC công ty chứng khoán không tách margin trên bảng cân đối: dùng "Các khoản cho vay" (margin chiếm phần lớn)
  const loans = series(s, [/^(các )?khoản cho vay/, /^cho vay/], rows);
  const equity = series(s, [/^vốn chủ sở hữu/], rows);
  return rows.flatMap((r, i) => (loans[i] == null || !equity[i] ? [] : [{ q: label(r), margin: loans[i]!, equity: equity[i]! }]));
}

async function quarters(): Promise<Quarter[]> {
  const sum = new Map<string, Quarter>();
  for (let i = 0; i < BROKERS.length; i += 8) {
    const done = await Promise.allSettled(BROKERS.slice(i, i + 8).map(broker));
    for (const d of done) {
      if (d.status !== 'fulfilled') continue;
      for (const r of d.value) {
        const t = sum.get(r.q) ?? { q: r.q, margin: 0, equity: 0, ratio: 0, firms: 0 };
        sum.set(r.q, { ...t, margin: t.margin + r.margin, equity: t.equity + r.equity, firms: t.firms + 1 });
      }
    }
  }
  const order = (q: string) => Number(q.slice(3)) * 10 + Number(q[1]);
  const list = [...sum.values()].sort((a, b) => order(a.q) - order(b.q));
  // quý mới nhất còn nhiều công ty chưa nộp báo cáo thì chưa cộng, tránh tưởng nhầm margin giảm
  const most = Math.max(0, ...list.map(x => x.firms));
  while (list.length && list[list.length - 1].firms < most * 0.9) list.pop();
  return list.map(x => ({ ...x, ratio: (x.margin / x.equity) * 100 }));
}

async function vnindex(): Promise<Body['index']> {
  const from = Date.UTC(FROM, 0, 1) / 1000, to = Math.floor(Date.now() / 1000);
  const pairs = (t: number[] = [], c: (number | null)[] = []) => t.flatMap((time, i) => (c[i] ? [{ t: time, c: c[i]! }] : []));
  const json = (url: string) => fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' }, cache: 'no-store', signal: AbortSignal.timeout(8000) })
    .then(r => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))));
  try {
    const j = await json(`https://dchart-api.vndirect.com.vn/dchart/history?symbol=VNINDEX&resolution=D&from=${from}&to=${to}`);
    const out = pairs(j.t, j.c);
    if (out.length) return out;
  } catch { /* thử nguồn sau */ }
  try {
    const r = (await json(`https://query1.finance.yahoo.com/v8/finance/chart/%5EVNINDEX.VN?interval=1d&period1=${from}&period2=${to}`)).chart?.result?.[0];
    return pairs(r?.timestamp, r?.indicators?.quote?.[0]?.close);
  } catch { return []; }
}

export async function GET() {
  if (cache && cache.expiresAt > Date.now()) return NextResponse.json(cache.body);
  const [q, index] = await Promise.all([quarters(), vnindex()]);
  if (!q.length) return NextResponse.json({ error: 'Không lấy được BCTC các công ty chứng khoán' }, { status: 502 });
  const body = { quarters: q, index };
  if (index.length) cache = { body, expiresAt: Date.now() + TTL };
  return NextResponse.json(body);
}
