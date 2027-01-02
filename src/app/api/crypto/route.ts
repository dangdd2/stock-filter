import { NextResponse } from 'next/server';
import type { CryptoData } from '@/lib/crypto';

export const dynamic = 'force-dynamic';

const GECKO = 'https://api.coingecko.com/api/v3';

// Bản miễn phí của CoinGecko giới hạn số lần gọi: cache 2 phút; có COINGECKO_API_KEY (demo) thì gửi kèm
async function get(url: string) {
  const key = process.env.COINGECKO_API_KEY;
  const res = await fetch(url, {
    headers: key && url.startsWith(GECKO) ? { 'x-cg-demo-api-key': key } : undefined,
    next: { revalidate: 120 }, signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`${res.status}`);
  return res.json();
}

type Market = {
  id: string; symbol: string; name: string; image: string; current_price: number | null; market_cap: number | null; total_volume: number | null;
  price_change_percentage_1h_in_currency?: number | null; price_change_percentage_24h_in_currency?: number | null;
  price_change_percentage_7d_in_currency?: number | null; sparkline_in_7d?: { price: number[] };
};

export async function GET() {
  const [markets, global, fng] = await Promise.allSettled([
    get(`${GECKO}/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=50&sparkline=true&price_change_percentage=1h,24h,7d`),
    get(`${GECKO}/global`),
    get('https://api.alternative.me/fng/'),
  ]);
  if (markets.status === 'rejected') return NextResponse.json({ error: 'Không lấy được dữ liệu crypto' }, { status: 502 });

  const g = global.status === 'fulfilled' ? global.value.data : null;
  const mood = fng.status === 'fulfilled' ? Number(fng.value.data?.[0]?.value) : NaN;
  const body: CryptoData = {
    coins: (markets.value as Market[]).map(c => ({
      id: c.id, symbol: c.symbol.toUpperCase(), name: c.name, image: c.image,
      price: c.current_price ?? 0, cap: c.market_cap ?? 0, volume: c.total_volume ?? 0,
      h1: c.price_change_percentage_1h_in_currency ?? null,
      h24: c.price_change_percentage_24h_in_currency ?? null,
      d7: c.price_change_percentage_7d_in_currency ?? null,
      spark: (c.sparkline_in_7d?.price ?? []).filter((_, i, a) => i % 4 === 0 || i === a.length - 1),
    })),
    total: g ? { cap: g.total_market_cap.usd, pct: g.market_cap_change_percentage_24h_usd, btc: g.market_cap_percentage.btc ?? 0, eth: g.market_cap_percentage.eth ?? 0 } : null,
    mood: Number.isFinite(mood) ? mood : null,
  };
  return NextResponse.json(body);
}
