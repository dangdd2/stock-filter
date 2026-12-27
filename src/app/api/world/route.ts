import { NextResponse } from 'next/server';
import { WORLD, type WorldGroup, type WorldRow } from '@/lib/world';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const group = (new URL(req.url).searchParams.get('group') ?? 'index') as WorldGroup;
  if (!Object.hasOwn(WORLD, group)) return NextResponse.json({ error: 'Nhóm không hợp lệ' }, { status: 400 });
  const rows = await Promise.all(WORLD[group].items.map(async ([symbol, code, name]): Promise<WorldRow | null> => {
    try {
      const res = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?interval=1d&range=3mo`,
        { headers: { 'User-Agent': 'Mozilla/5.0' }, next: { revalidate: 120 }, signal: AbortSignal.timeout(8000) });
      if (!res.ok) return null;
      const closes: number[] = ((await res.json()).chart?.result?.[0]?.indicators?.quote?.[0]?.close ?? []).filter((v: number | null) => v != null);
      if (closes.length < 2) return null;
      const price = closes[closes.length - 1], prev = closes[closes.length - 2];
      return { code, name, price, change: price - prev, pct: (price / prev - 1) * 100, spark: closes.slice(-30) };
    } catch {
      return null;
    }
  }));
  return NextResponse.json({ rows: rows.filter(Boolean), total: rows.length });
}
