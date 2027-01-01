import { NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Lịch kinh tế của TradingView (API công khai, không chính thức): từ hôm qua đến 7 ngày tới
export async function GET() {
  const day = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString();
  try {
    const res = await fetch(
      `https://economic-calendar.tradingview.com/events?from=${day(-1)}&to=${day(7)}&countries=US,VN,CN,EU,JP`,
      { headers: { 'User-Agent': 'Mozilla/5.0', Origin: 'https://www.tradingview.com' }, cache: 'no-store', signal: AbortSignal.timeout(10_000) },
    );
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json: { result?: unknown[] } = await res.json();
    return NextResponse.json({ items: json.result ?? [] });
  } catch {
    return NextResponse.json({ error: 'Không tải được lịch kinh tế' }, { status: 502 });
  }
}
