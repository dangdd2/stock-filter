import { NextResponse } from 'next/server';
import { BASE, get, type Field, type Row } from '@/lib/vietcapFigures';

const SECTIONS = ['BALANCE_SHEET', 'INCOME_STATEMENT', 'CASH_FLOW'] as const;

export async function GET(_req: Request, { params }: { params: Promise<{ ticker: string }> }) {
  const ticker = (await params).ticker.toUpperCase();
  if (!/^[A-Z0-9]{3,10}$/.test(ticker)) return NextResponse.json({ error: 'Mã không hợp lệ' }, { status: 400 });
  try {
    const url = `${BASE}/${ticker}/financial-statement`;
    const [metrics, ...statements] = await Promise.all([
      get<Record<string, Field[]>>(`${url}/metrics`),
      ...SECTIONS.map(s => get<{ quarters?: Row[] }>(`${url}?section=${s}&period=Q`)),
    ]);
    const order = (r: Row) => Number(r.yearReport) * 10 + Number(r.lengthReport);
    const data = SECTIONS.map((s, i) => ({
      fields: metrics[s] ?? [],
      rows: ((statements[i] as { quarters?: Row[] }).quarters ?? [])
        .filter(r => r.lengthReport && r.lengthReport <= 4)
        .sort((a, b) => order(a) - order(b)),
    }));
    if (!data[1].rows.length) throw new Error(`Không có số liệu BCTC cho ${ticker}`);
    return NextResponse.json({ balance: data[0], income: data[1], cash: data[2] });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'Không tải được BCTC' }, { status: 502 });
  }
}
