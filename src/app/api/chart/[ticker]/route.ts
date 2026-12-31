import { NextRequest, NextResponse } from 'next/server';
import { fetchStockChartData, type ChartSource } from '@/lib/stockApi';

export const runtime = 'nodejs';

const cache = new Map<string, { data: unknown; source: ChartSource; expiresAt: number }>();
const CACHE_TTL = 5 * 60 * 1000;

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ ticker: string }> },
) {
  const { ticker } = await params;
  const symbol = ticker.toUpperCase();
  const q = req.nextUrl.searchParams.get('range');
  const range = q === '2y' || q === '5y' ? q : '6mo';
  const prefer: ChartSource = req.nextUrl.searchParams.get('source') === 'vietcap' ? 'vietcap' : 'yahoo';
  const key = `${symbol}:${range}:${prefer}`;

  const hit = cache.get(key);
  if (hit && hit.expiresAt > Date.now()) {
    return NextResponse.json(hit.data, { headers: { 'X-Cache': 'HIT', 'X-Source': hit.source } });
  }

  try {
    const { data, source } = await fetchStockChartData(symbol, range, prefer);
    // đang dùng dự phòng thì chỉ giữ 1 phút, để sớm thử lại nguồn đã chọn
    cache.set(key, { data, source, expiresAt: Date.now() + (source === prefer ? CACHE_TTL : 60_000) });
    return NextResponse.json(data, { headers: { 'X-Cache': 'MISS', 'X-Source': source } });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : 'Unknown error' },
      { status: 500 },
    );
  }
}
