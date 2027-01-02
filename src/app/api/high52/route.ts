import { NextResponse } from 'next/server';
import { fetchVietcapMany } from '@/lib/vietcapChart';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

let cache: { at: number; key: string; value: Record<string, number> } | null = null;

/** Giá cao nhất 250 phiên gần nhất của từng mã (giá của app chỉ có 6 tháng). */
export async function GET(request: Request) {
  const symbols = [...new Set((new URL(request.url).searchParams.get('symbols') ?? '').split(',')
    .filter(s => /^[A-Z0-9]{3,10}$/.test(s)))].sort().slice(0, 600);
  const key = symbols.join();
  if (cache && cache.key === key && Date.now() - cache.at < 3600_000) return NextResponse.json(cache.value);
  const value: Record<string, number> = {};
  let failed = 0;
  for (let i = 0; i < symbols.length; i += 40) {
    try {
      const bars = await fetchVietcapMany(symbols.slice(i, i + 40), '2y');
      for (const [symbol, list] of bars) value[symbol] = Math.max(...list.slice(-250).map(b => b.high));
    } catch (e) {
      failed++;
      console.warn('Đỉnh 52 tuần lỗi', e);
    }
  }
  if (!Object.keys(value).length) return NextResponse.json({ error: 'Không lấy được đỉnh 52 tuần' }, { status: 502 });
  if (!failed) cache = { at: Date.now(), key, value };
  return NextResponse.json(value);
}
