import { NextResponse, type NextRequest } from 'next/server';
import { loadGold, loadHistory } from '@/lib/gold';

export const dynamic = 'force-dynamic';

const CODES = ['SJL1L10', 'SJ9999', 'PQHN24NTT', 'BT9999NTT'];
const cache = new Map<string, { at: number; value: unknown }>();

async function cached<T>(key: string, ttl: number, load: () => Promise<T>) {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < ttl) return hit.value as T;
  const value = await load();
  cache.set(key, { at: Date.now(), value });
  return value;
}

export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams;
  const code = q.get('history');
  try {
    if (!code) return NextResponse.json(await cached('now', 5 * 60_000, loadGold));
    const days = Math.min(Math.max(Number(q.get('days')) || 90, 7), 365);
    if (!CODES.includes(code)) return NextResponse.json({ error: 'Mã không hợp lệ' }, { status: 400 });
    return NextResponse.json(await cached(`${code}:${days}`, 3_600_000, () => loadHistory(code, days)));
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'Lỗi tải giá vàng' }, { status: 502 });
  }
}
