import { NextResponse, type NextRequest } from 'next/server';

export const dynamic = 'force-dynamic';

export type Trade = { buy: number; sell: number }; // tỷ đồng
export type ForeignByStock = { sessions: number; to: string; stocks: Record<string, Trade> };
type Row = { code: string; type?: string; buyVal?: number; sellVal?: number };

const get = async (url: string) => {
  const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' }, cache: 'no-store', signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
};
const cache = new Map<number, { at: number; value: ForeignByStock }>();

/** Khối ngoại mua / bán từng mã, cộng dồn N phiên gần nhất (cả ba sàn). */
export async function GET(req: NextRequest) {
  const days = Number(req.nextUrl.searchParams.get('days') ?? 1);
  if (![1, 5, 20].includes(days)) return NextResponse.json({ error: 'Khoảng thời gian không hợp lệ' }, { status: 400 });
  const hit = cache.get(days);
  if (hit && Date.now() - hit.at < 5 * 60_000) return NextResponse.json(hit.value);
  try {
    const now = Math.floor(Date.now() / 1000);
    const h: { t: number[] } = await get(`https://dchart-api.vndirect.com.vn/dchart/history?symbol=VNINDEX&resolution=D&from=${now - 45 * 86400}&to=${now}`);
    const dates = h.t.map(t => new Date((t + 7 * 3600) * 1000).toISOString().slice(0, 10)).reverse();
    const value: ForeignByStock = { sessions: 0, to: '', stocks: {} };
    // phiên đang diễn ra có thể chưa có số, nên đi lùi đến khi đủ N phiên có dữ liệu
    for (let i = 0; i < dates.length && value.sessions < days; i++) {
      const j: { data?: Row[] } = await get(`https://api-finfo.vndirect.com.vn/v4/foreigns?q=tradingDate:${dates[i]}&size=3000`);
      const rows = (j.data ?? []).filter(r => r.type !== 'INDEX' && !r.code.includes('_') && ((r.buyVal ?? 0) || (r.sellVal ?? 0)));
      if (!rows.length) continue;
      value.sessions++;
      value.to ||= dates[i];
      for (const r of rows) {
        const s = (value.stocks[r.code] ??= { buy: 0, sell: 0 });
        s.buy += (r.buyVal ?? 0) / 1e9;
        s.sell += (r.sellVal ?? 0) / 1e9;
      }
    }
    if (!value.sessions) throw new Error('Không có dữ liệu');
    cache.set(days, { at: Date.now(), value });
    return NextResponse.json(value);
  } catch (e) {
    console.warn('Khối ngoại theo mã lỗi', e);
    return NextResponse.json({ error: 'Không lấy được dữ liệu khối ngoại' }, { status: 502 });
  }
}
