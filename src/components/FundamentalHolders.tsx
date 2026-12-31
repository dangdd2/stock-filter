'use client';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { records, useSource } from './FundamentalExtras';
import ChartTip from './ChartTip';

const COLORS = ['#4a93ff', '#7dffb0', '#ffdd60', '#ff6b7a', '#5ad8ff', '#0fbf8c', '#ff8c42'];
const th = 'sticky top-0 border border-[#33374a] bg-[#262a3b] p-2 text-left';
const td = 'border-x border-[#33374a] px-2 py-1.5';
/** Nguồn trả tỷ lệ dạng phân số (0.3247) */
const pct = (v: unknown) => (typeof v === 'number' ? (v <= 1 ? v * 100 : v) : 0);
const show = (v: number) => `${Number(v.toFixed(2))}%`;
const month = (v: unknown) => {
  const s = String(v ?? '');
  const net = /\/Date\((\d+)/.exec(s)?.[1];
  const d = new Date(net ? Number(net) : s);
  return Number.isNaN(d.getTime()) ? '—' : `${String(d.getMonth() + 1).padStart(2, '0')}-${d.getFullYear()}`;
};

type Slice = { name: string; value: number; color: string };

function Donut({ title, slices }: { title: string; slices: Slice[] }) {
  return (
    <figure className="border border-[#33374a]">
      <figcaption className="bg-[#222434] p-2 font-bold">{title}</figcaption>
      <div className="bg-[#140c2c] p-3">
        <ResponsiveContainer width="100%" height={180}>
          <PieChart>
            <Pie data={slices} dataKey="value" innerRadius={48} outerRadius={80} startAngle={90} endAngle={-270} stroke="none">
              {slices.map(s => <Cell key={s.name} fill={s.color} />)}
            </Pie>
            <Tooltip content={<ChartTip unit="%" />} wrapperStyle={{ zIndex: 20 }} />
          </PieChart>
        </ResponsiveContainer>
        <ul className="mx-auto mt-2 w-fit space-y-1.5 text-xs">
          {slices.map(s => (
            <li key={s.name} className="flex items-center gap-2">
              <span className="h-3 w-6 shrink-0 rounded-sm" style={{ background: s.color }} />
              {s.name}: {show(s.value)}
            </li>
          ))}
        </ul>
      </div>
    </figure>
  );
}

/** Cơ cấu Nhà nước / Nước ngoài / Khác; null khi nguồn không công bố. */
function overview(structure: unknown): Slice[] | null {
  const find = (v: unknown, re: RegExp): number | null => {
    if (!v || typeof v !== 'object') return null;
    for (const [k, x] of Object.entries(v)) {
      if (re.test(k) && typeof x === 'number') return pct(x);
      const deep = find(x, re);
      if (deep != null) return deep;
    }
    return null;
  };
  const state = find(structure, /^state.*(percent|ratio)/i);
  const foreign = find(structure, /^foreign(er)?(percent|ratio|ownership)/i);
  if (state == null && foreign == null) return null;
  return [
    { name: 'Nhà nước', value: state ?? 0, color: '#4a93ff' },
    { name: 'Nước ngoài', value: foreign ?? 0, color: '#7dffb0' },
    { name: 'Khác', value: Math.max(0, 100 - (state ?? 0) - (foreign ?? 0)), color: '#ffdd60' },
  ];
}

export default function Holders({ ticker }: { ticker: string }) {
  const { data, error } = useSource(ticker, 'holders');
  const structure = useSource(ticker, 'structure').data;
  if (error) return <p>{error}</p>;
  if (data === undefined) return <p>Đang tải…</p>;
  const rows = records(data).sort((a, b) => pct(b.percentage) - pct(a.percentage));
  if (!rows.length) return <p>Nguồn chưa có dữ liệu cổ đông của {ticker}.</p>;
  const major = rows.slice(0, COLORS.length).map((r, i) => ({ name: String(r.ownerName), value: pct(r.percentage), color: COLORS[i] }));
  const general = overview(structure);
  return (
    <div className="flex flex-col gap-3 xl:flex-row">
      <div className="max-h-[75vh] min-w-0 flex-1 self-start overflow-auto">
        <table className="w-full text-sm tabular-nums">
          <thead><tr>{['Ngày', 'Tên', 'Số lượng cổ phiếu', 'Tỷ lệ sở hữu'].map(h => <th key={h} className={th}>{h}</th>)}</tr></thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i} className="odd:bg-[#222434] hover:bg-[#38295c]">
                <td className={`${td} whitespace-nowrap`}>{month(r.updateDate)}</td>
                <td className={td}>{String(r.ownerName ?? '—')}</td>
                <td className={td}>{typeof r.quantity === 'number' ? r.quantity.toLocaleString('en-US') : '—'}</td>
                <td className={td}>{show(pct(r.percentage))}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="w-full shrink-0 space-y-2 xl:w-80">
        {general && <Donut title="Tổng quan" slices={general} />}
        <Donut title="Cổ đông lớn" slices={major} />
      </div>
    </div>
  );
}
