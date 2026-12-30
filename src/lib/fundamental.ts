import { clean, type Field, type Row } from '@/lib/vietcapFigures';

export type Statement = { fields: Field[]; rows: Row[] };
export type Data = { balance: Statement; income: Statement; cash: Statement };
export const label = (r: Row) => `Q${r.lengthReport}/${r.yearReport}`;

/** Chuỗi giá trị của chỉ tiêu đầu tiên khớp tên, canh theo quý của KQKD. */
export function series(s: Statement, patterns: RegExp[], quarters: Row[], scale = 1e9) {
  const field = patterns.map(re => s.fields.find(f => re.test(clean(f.titleVi)) || re.test(clean(f.fullTitleVi)))).find(Boolean)?.field;
  const by = new Map(s.rows.map(r => [label(r), r]));
  return quarters.map(q => {
    const v = field ? by.get(label(q))?.[field] : null;
    return typeof v === 'number' ? v / scale : null;
  });
}

