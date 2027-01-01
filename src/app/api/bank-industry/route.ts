import { NextResponse } from 'next/server';
import { bankMetrics, RADAR } from '@/lib/bank';
import { label } from '@/lib/fundamental';
import { SECTOR_MAP } from '@/lib/sectors';
import { loadStatements } from '@/lib/statements';

export type BankRow = { ticker: string; quarters: Record<string, Record<string, number | null>> };
const KEYS = ['deposits', 'loans', 'depositGrowth', 'loanGrowth', 'g3', 'g4', 'g5', 'npl', ...RADAR.map(r => r[1])] as const;
let cache: { at: number; banks: BankRow[] } | null = null;

export async function GET() {
  if (cache && Date.now() - cache.at < 6 * 3600_000) return NextResponse.json({ banks: cache.banks });
  const tickers = Object.keys(SECTOR_MAP).filter(t => SECTOR_MAP[t] === 'Ngân hàng');
  const banks: BankRow[] = [];
  // tải từng nhóm 4 mã để không bị nguồn chặn
  for (let i = 0; i < tickers.length; i += 4) {
    await Promise.all(tickers.slice(i, i + 4).map(async ticker => {
      try {
        const data = await loadStatements(ticker);
        const m = bankMetrics(data);
        banks.push({ ticker, quarters: Object.fromEntries(data.income.rows.map((r, j) => [label(r), Object.fromEntries(KEYS.map(k => [k, m[k][j]]))]).slice(-8)) });
      } catch { /* bỏ qua mã lỗi, giao diện hiển thị số mã tải được */ }
    }));
  }
  if (!banks.length) return NextResponse.json({ error: 'Không tải được số liệu ngành' }, { status: 502 });
  // chỉ lưu đệm khi tải đủ gần hết
  if (banks.length >= tickers.length * 0.8) cache = { at: Date.now(), banks };
  return NextResponse.json({ banks });
}
