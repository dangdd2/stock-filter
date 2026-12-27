import { NextResponse } from 'next/server';
import type { IndexIntraday } from '@/components/dashboard/IndexPanel';

export const dynamic = 'force-dynamic';

// [tên hiển thị, các mã thử lần lượt trên VNDirect]
const INDICES: [string, string[]][] = [
  ['VNINDEX', ['VNINDEX']], ['VN30', ['VN30']], ['HNXINDEX', ['HNX', 'HNXINDEX']], ['UPCOM', ['UPCOM']],
];
const DAY = 86400, VN = 7 * 3600;

async function load(name: string, symbol: string): Promise<IndexIntraday | null> {
  const now = Math.floor(Date.now() / 1000);
  const res = await fetch(`https://dchart-api.vndirect.com.vn/dchart/history?symbol=${symbol}&resolution=1&from=${now - 14 * DAY}&to=${now}`,
    { headers: { 'User-Agent': 'Mozilla/5.0' }, cache: 'no-store', signal: AbortSignal.timeout(6000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const j: { t?: number[]; c?: number[]; v?: number[] } = await res.json();
  const sessions = new Map<number, { t: number; c: number; v: number }[]>();
  (j.t ?? []).forEach((t, i) => {
    const c = j.c?.[i];
    if (!c) return;
    const day = Math.floor((t + VN) / DAY);
    if (!sessions.has(day)) sessions.set(day, []);
    sessions.get(day)!.push({ t: (t + VN) % DAY, c, v: j.v?.[i] ?? 0 }); // t: giây trong ngày, giờ VN
  });
  const days = [...sessions.keys()].sort((a, b) => a - b);
  if (days.length < 2) return null;
  const today = sessions.get(days[days.length - 1])!, prev = sessions.get(days[days.length - 2])!;
  return { name, date: days[days.length - 1] * DAY, ref: prev[prev.length - 1].c, today, prev };
}

/** Diễn biến trong phiên gần nhất và phiên liền trước của 4 chỉ số. Chỉ số nào lỗi thì bỏ qua. */
export async function GET() {
  const results = await Promise.all(INDICES.map(async ([name, symbols]) => {
    for (const symbol of symbols) {
      try {
        const r = await load(name, symbol);
        if (r) return r;
      } catch (e) {
        console.warn(`Chỉ số ${symbol} lỗi`, e);
      }
    }
    return null;
  }));
  const indices = results.filter((r): r is IndexIntraday => r !== null);
  return indices.length ? NextResponse.json({ indices }) : NextResponse.json({ error: 'Không lấy được chỉ số' }, { status: 502 });
}
