import { NextResponse, type NextRequest } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const VCI = 'https://trading.vietcap.com.vn';
type Row = { listingInfo?: { symbol?: string; refPrice?: number }; matchPrice?: { matchPrice?: number } };

/** Giá khớp và giá tham chiếu của nhiều mã trong một lệnh gọi (API công khai, không chính thức của Vietcap). */
export async function GET(req: NextRequest) {
  const symbols = (req.nextUrl.searchParams.get('symbols') ?? '').split(',').filter(s => /^[A-Z0-9]{3,10}$/.test(s)).slice(0, 500);
  if (!symbols.length) return NextResponse.json({});
  try {
    const res = await fetch(`${VCI}/api/price/symbols/getList`, {
      method: 'POST', cache: 'no-store', signal: AbortSignal.timeout(8000),
      headers: { 'User-Agent': 'Mozilla/5.0', 'Content-Type': 'application/json', Referer: `${VCI}/`, Origin: VCI },
      body: JSON.stringify({ symbols }),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const rows: Row[] = await res.json();
    return NextResponse.json(Object.fromEntries(rows.map(r => [r.listingInfo?.symbol, { price: Number(r.matchPrice?.matchPrice) || 0, ref: Number(r.listingInfo?.refPrice) || 0 }])));
  } catch (e) {
    console.warn('Không lấy được giá', e);
    return NextResponse.json({ error: 'Không lấy được giá' }, { status: 502 });
  }
}
