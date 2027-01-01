import { NextResponse } from 'next/server';
import { loadStatements } from '@/lib/statements';

export async function GET(_req: Request, { params }: { params: Promise<{ ticker: string }> }) {
  const ticker = (await params).ticker.toUpperCase();
  if (!/^[A-Z0-9]{3,10}$/.test(ticker)) return NextResponse.json({ error: 'Mã không hợp lệ' }, { status: 400 });
  try {
    return NextResponse.json(await loadStatements(ticker));
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'Không tải được BCTC' }, { status: 502 });
  }
}
