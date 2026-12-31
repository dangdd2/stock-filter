'use client';
import { useState } from 'react';
import { annual, type Statement } from '@/lib/fundamental';
import { clean } from '@/lib/vietcapFigures';
import { Grid, Picker, type Line } from './FundamentalGrid';

const UNITS = { 'Triệu đồng': 1e6, 'Tỷ đồng': 1e9 };
export type Kind = 'balance' | 'income' | 'cash';
/** Từ cấp này trở xuống thì mặc định thu gọn */
const FOLD: Record<Kind, number> = { balance: 2, income: 99, cash: 1 };

export default function FundamentalStatement({ statement, kind }: { statement: Statement; kind: Kind }) {
  const [unit, setUnit] = useState<keyof typeof UNITS>('Triệu đồng');
  const [period, setPeriod] = useState('Quý');
  const yearly = period === 'Năm';
  const rows = (yearly ? annual(statement, kind === 'balance') : statement).rows.slice(-20);
  const fields = statement.fields.filter(f => rows.some(r => typeof r[f.field] === 'number' && r[f.field] !== 0));
  const base = Math.min(...fields.map(f => f.level ?? 0));
  const lines: Line[] = fields.map(f => {
    const name = f.titleVi ?? f.field;
    const perShare = /cổ phiếu.*\(|\beps\b|lãi (cơ bản|suy giảm)/.test(clean(f.titleVi));
    const depth = (f.level ?? 0) - base;
    return {
      key: f.field, name, depth,
      strong: perShare || /^(tổng cộng|lưu chuyển tiền thuần từ)/.test(clean(f.titleVi)),
      folded: depth >= FOLD[kind],
      values: rows.map(r => (typeof r[f.field] === 'number' ? (r[f.field] as number) / (perShare ? 1 : UNITS[unit]) : null)),
      digits: 0,
    };
  });
  return (
    <div className="space-y-1">
      <div className="flex justify-end gap-2">
        <Picker label="Đơn vị" value={unit} options={Object.keys(UNITS)} onChange={v => setUnit(v as keyof typeof UNITS)} />
        <Picker label="Kỳ báo cáo" value={period} options={['Quý', 'Năm']} onChange={setPeriod} />
      </div>
      <Grid key={`${kind}${period}`} periods={rows.map(r => ({ year: Number(r.yearReport), quarter: yearly ? 0 : Number(r.lengthReport) }))} lines={lines} />
    </div>
  );
}
