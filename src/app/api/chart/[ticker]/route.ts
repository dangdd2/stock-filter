import { NextRequest, NextResponse } from 'next/server';
import { fetchStockChartData } from '@/lib/stockApi';

export const runtime = 'nodejs';

const cache = new Map<string, { data: unknown; expiresAt: number }>();
const CACHE_TTL = 5 * 60 * 1000;

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ ticker: string }> },
) {
  const { ticker } = await params;
  const symbol = ticker.toUpperCase();
  const q = req.nextUrl.searchParams.get('range');
  const range = q === '2y' || q === '5y' ? q : '6mo';
  const key = `${symbol}:${range}`;

  const hit = cache.get(key);
  if (hit && hit.expiresAt > Date.now()) {
    return NextResponse.json(hit.data, { headers: { 'X-Cache': 'HIT' } });
  }

  try {
    const data = await fetchStockChartData(symbol, range);
    cache.set(key, { data, expiresAt: Date.now() + CACHE_TTL });
    return NextResponse.json(data, { headers: { 'X-Cache': 'MISS' } });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : 'Unknown error' },
      { status: 500 },
    );
  }
}
