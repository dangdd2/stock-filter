import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export type FlowDay = { date: string; index: number; buy: number; sell: number; net: number }; // tỷ đồng
export type FlowStock = { code: string; net: number };
type Row = { code: string; floor?: string; type?: string; buyVal?: number; sellVal?: number };

const get = async (url: string) => {
  const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' }, cache: 'no-store', signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
};
type Day = Omit<FlowDay, 'index'> & { stocks: FlowStock[] };
const done = new Map<string, Day>(); // phiên đã qua không đổi nên nhớ lại

async function foreign(date: string, keep: boolean) {
  const hit = done.get(date);
  if (hit) return hit;
  const j: { data?: Row[] } = await get(`https://api-finfo.vndirect.com.vn/v4/foreigns?q=tradingDate:${date}&size=3000`);
  // chỉ cộng cổ phiếu và chứng chỉ quỹ trên HOSE, bỏ dòng tổng của chỉ số
  const rows = (j.data ?? []).filter(r => r.floor === 'HOSE' && r.type !== 'INDEX' && !r.code.includes('_'));
  if (!rows.length) return null;
  const buy = rows.reduce((s, r) => s + (r.buyVal ?? 0), 0) / 1e9, sell = rows.reduce((s, r) => s + (r.sellVal ?? 0), 0) / 1e9;
  const stocks = rows.map(r => ({ code: r.code, net: ((r.buyVal ?? 0) - (r.sellVal ?? 0)) / 1e9 })).sort((a, b) => b.net - a.net);
  const out = { date, buy, sell, net: buy - sell, stocks };
  if (keep) done.set(date, out);
  return out;
}

export async function GET() {
  try {
    const now = Math.floor(Date.now() / 1000);
    const h: { t: number[]; c: number[] } = await get(`https://dchart-api.vndirect.com.vn/dchart/history?symbol=VNINDEX&resolution=D&from=${now - 45 * 86400}&to=${now}`);
    const sessions = h.t.map((t, i) => ({ date: new Date((t + 7 * 3600) * 1000).toISOString().slice(0, 10), index: h.c[i] })).slice(-20);
    const days: (Day & { index: number })[] = [];
    for (let i = 0; i < sessions.length; i += 4) {
      const chunk = await Promise.all(sessions.slice(i, i + 4).map(async (s, k) => {
        const f = await foreign(s.date, i + k < sessions.length - 1).catch(() => null);
        return f && { ...f, index: s.index };
      }));
      days.push(...chunk.filter(d => d !== null));
    }
    if (!days.length) throw new Error('Không có dữ liệu khối ngoại');
    const { stocks } = days[days.length - 1];
    return NextResponse.json({
      days: days.map(d => ({ date: d.date, index: d.index, buy: d.buy, sell: d.sell, net: d.net })),
      topBuy: stocks.filter(s => s.net > 0).slice(0, 7),
      topSell: stocks.filter(s => s.net < 0).slice(-7).reverse(),
    });
  } catch (e) {
    console.warn('Dòng tiền khối ngoại lỗi', e);
    return NextResponse.json({ error: 'Không lấy được dữ liệu khối ngoại' }, { status: 502 });
  }
}
