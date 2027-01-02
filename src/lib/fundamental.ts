import { clean, type Field, type Row } from '@/lib/vietcapFigures';

export type Statement = { fields: Field[]; rows: Row[] };
export type Data = { balance: Statement; income: Statement; cash: Statement; notes?: Statement; source?: string };
export const label = (r: Row) => `Q${r.lengthReport}/${r.yearReport}`;

/** Chuỗi giá trị của chỉ tiêu đầu tiên khớp tên, canh theo quý của KQKD. */
export function series(s: Statement, patterns: RegExp[], quarters: Row[], scale = 1e9) {
  // Nguồn trả chung chỉ tiêu của nhiều mẫu BCTC (DN, ngân hàng…): ưu tiên dòng khớp tên CÓ số liệu
  const matches = patterns.flatMap(re => s.fields.filter(f => re.test(clean(f.titleVi)) || re.test(clean(f.fullTitleVi))));
  const field = (matches.find(f => s.rows.some(r => typeof r[f.field] === 'number' && r[f.field] !== 0)) ?? matches[0])?.field;
  const by = new Map(s.rows.map(r => [label(r), r]));
  return quarters.map(q => {
    const v = field ? by.get(label(q))?.[field] : null;
    return typeof v === 'number' ? v / scale : null;
  });
}


/** Gộp quý thành năm (chỉ năm đủ 4 quý). Số dư lấy quý cuối, tiền đầu kỳ lấy quý 1, còn lại cộng dồn. */
export function annual(s: Statement, snapshot: boolean): Statement {
  const years = Map.groupBy(s.rows, r => Number(r.yearReport));
  const rows = [...years].filter(([, q]) => q.length === 4).map(([year, q]) => {
    const row: Row = { yearReport: year, lengthReport: 5 };
    for (const f of s.fields) {
      const values = q.map(r => r[f.field]);
      if (!values.every(v => typeof v === 'number')) continue;
      const name = clean(f.titleVi);
      row[f.field] = /đầu (kỳ|năm)/.test(name) ? values[0]
        : snapshot || /cuối (kỳ|năm)/.test(name) ? values[3]
        : (values as number[]).reduce((a, b) => a + b, 0);
    }
    return row;
  });
  return { fields: s.fields, rows };
}
