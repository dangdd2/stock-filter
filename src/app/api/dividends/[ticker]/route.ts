import { NextResponse } from 'next/server';
import { yahooDividends } from '@/lib/yahooDividends';
import { yahooSymbolCandidates } from '@/lib/yahooSymbol';

export async function GET(_req: Request, { params }: { params: Promise<{ ticker: string }> }) {
  const ticker = (await params).ticker.toUpperCase();
  if (!/^[A-Z0-9]{3,10}$/.test(ticker)) return NextResponse.json({ error: 'Mã không hợp lệ' }, { status: 400 });
  for (const symbol of yahooSymbolCandidates(ticker)) {
    try {
      const res = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${symbol}?interval=1d&range=10y&events=div%2Csplit`,
        { headers: { 'User-Agent': 'Mozilla/5.0' }, cache: 'no-store', signal: AbortSignal.timeout(8_000) });
      if (!res.ok) continue;
      const result = (await res.json()).chart?.result?.[0];
      if (result) return NextResponse.json(yahooDividends(result.events ?? {}));
    } catch (e) {
      console.warn(`Cổ tức Yahoo ${symbol}:`, e);
    }
  }
  return NextResponse.json({ error: 'Không lấy được cổ tức' }, { status: 502 });
}
