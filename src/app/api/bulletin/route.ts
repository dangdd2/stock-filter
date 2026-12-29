import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export interface IndexStat { close: number; change: number; pct: number; volume: number; volumePct: number }
export interface Bulletin {
  date: string; // phiên gần nhất, yyyy-mm-dd
  vnindex: IndexStat & {
    ma10: number; ma20: number; ma50: number; fromHigh: number; volVsAvg: number;
    streakBefore: number; // chuỗi tăng (>0) hoặc giảm (<0) trước phiên này
    closes: number[];
  };
  vn30: IndexStat | null;
  upcom: IndexStat | null;
}

type Bars = { t: number[]; c: number[]; h: number[]; v: number[] };

async function bars(symbol: string): Promise<Bars> {
  const now = Math.floor(Date.now() / 1000);
  const res = await fetch(`https://dchart-api.vndirect.com.vn/dchart/history?symbol=${symbol}&resolution=D&from=${now - 370 * 86400}&to=${now}`,
    { headers: { 'User-Agent': 'Mozilla/5.0' }, cache: 'no-store', signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const j: Bars = await res.json();
  if (!j.c || j.c.length < 2) throw new Error(`${symbol}: thiếu dữ liệu`);
  return j;
}

function stat({ c, v }: Bars): IndexStat {
  const n = c.length - 1;
  return {
    close: c[n], change: c[n] - c[n - 1], pct: (c[n] / c[n - 1] - 1) * 100,
    volume: v[n], volumePct: v[n - 1] ? (v[n] / v[n - 1] - 1) * 100 : 0,
  };
}

const avg = (a: number[]) => a.reduce((s, x) => s + x, 0) / a.length;

export async function GET() {
  try {
    const [vn, vn30, upcom] = await Promise.all([
      bars('VNINDEX'), bars('VN30').catch(() => null), bars('UPCOM').catch(() => null),
    ]);
    const { c, h, v, t } = vn;
    const n = c.length - 1;
    const dir = Math.sign(c[n - 1] - c[n - 2]);
    let streak = 0;
    for (let i = n - 1; i > 0 && dir && Math.sign(c[i] - c[i - 1]) === dir; i--) streak++;

    const body: Bulletin = {
      date: new Date((t[n] + 7 * 3600) * 1000).toISOString().slice(0, 10),
      vnindex: {
        ...stat(vn),
        ma10: avg(c.slice(-10)), ma20: avg(c.slice(-20)), ma50: avg(c.slice(-50)),
        fromHigh: (1 - c[n] / Math.max(...h)) * 100,
        volVsAvg: (v[n] / avg(v.slice(-21, -1)) - 1) * 100,
        streakBefore: streak * dir,
        closes: c.slice(-60),
      },
      vn30: vn30 && stat(vn30),
      upcom: upcom && stat(upcom),
    };
    return NextResponse.json(body);
  } catch (e) {
    console.warn('Bản tin thị trường lỗi', e);
    return NextResponse.json({ error: 'Không lấy được dữ liệu chỉ số' }, { status: 502 });
  }
}
