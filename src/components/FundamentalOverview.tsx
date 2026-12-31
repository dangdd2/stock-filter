'use client';
import { Fragment } from 'react';
import { Bar, CartesianGrid, ComposedChart, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { records, useSource } from './FundamentalExtras';
import { series, type Data } from '@/lib/fundamental';
import { WANTED } from '@/lib/vietcapFigures';

type N = number | null;
type Obj = Record<string, unknown>;
type Item = [label: string, unit: string, values: N[]];

const ratio = (a: N[], b: N[], k = 1): N[] => a.map((v, i) => (v == null || !b[i] ? null : (v / b[i]!) * k));
const show = (v: unknown, d = 1) => (typeof v === 'number' ? v.toLocaleString('en-US', { maximumFractionDigits: d }) : '—');

function build({ balance, income }: Data, stats: Obj[], shares: N) {
  const q = income.rows.slice(-4);
  const is = (...re: RegExp[]) => series(income, re, q);
  const bs = (...re: RegExp[]) => series(balance, re, q);
  const debt = bs(/^nợ phải trả/);
  const equity = bs(/^vốn chủ sở hữu/);
  const assets = bs(/^tổng (cộng )?tài sản/);
  const revenue = is(...WANTED.revenue);
  const profit = is(/^lợi nhuận sau thuế thu nhập doanh nghiệp/, /^(lãi\/\(lỗ\) thuần|lợi nhuận( thuần)?) sau thuế/, ...WANTED.profit);
  // nguồn ghi 0 khi không công bố EPS
  const eps = series(income, WANTED.eps, q, 1).map(v => v || null);
  const loans = [bs(/^vay.*ngắn hạn/), bs(/^vay.*dài hạn/)];
  const invested = equity.map((e, i) => (e == null || (loans[0][i] == null && loans[1][i] == null) ? null : e + (loans[0][i] ?? 0) + (loans[1][i] ?? 0)));

  const stat = q.map(r => stats.find(s => Number(s.year ?? s.yearReport) === Number(r.yearReport) && Number(s.quarter ?? s.lengthReport) === Number(r.lengthReport)));
  const pick = (key: string) => stat.map(s => (typeof s?.[key] === 'number' && s[key] !== 0 ? (s[key] as number) : null));
  const count = pick('shares').map(v => v ?? shares);

  const sections: [string, Item[]][] = [
    ['Tài sản', [
      ['Tổng nợ quý gần nhất (Q)', 'tỷ VNĐ', debt],
      ['Tổng nợ ngắn hạn quý gần nhất (Q)', 'tỷ VNĐ', bs(/^nợ ngắn hạn/)],
      ['Tổng nợ dài hạn quý gần nhất (Q)', 'tỷ VNĐ', bs(/^nợ dài hạn/)],
      ['Vốn chủ sở hữu (Q)', 'tỷ VNĐ', equity],
      ['Tổng cộng tài sản (Q)', 'tỷ VNĐ', assets],
      ['Tổng hàng tồn kho (Q)', 'tỷ VNĐ', bs(/^(tổng )?hàng tồn kho/)],
    ]],
    ['Kết quả kinh doanh', [
      ['Doanh thu thuần (Q)', 'tỷ VNĐ', revenue],
      ['Lợi nhuận gộp (Q)', 'tỷ VNĐ', is(/^lợi nhuận gộp|^lãi gộp/)],
      ['Doanh thu hoạt động tài chính (Q)', 'tỷ VNĐ', is(/^doanh thu (từ )?hoạt động tài chính/)],
      ['Lợi nhuận khác (Q)', 'tỷ VNĐ', is(/^(lợi nhuận|lãi(\/\(?lỗ\)?)?)( thuần)? khác/, /^(thu nhập|kết quả) khác/)],
      ['Tổng lợi nhuận kế toán trước thuế (Q)', 'tỷ VNĐ', is(/^tổng (lợi nhuận|lãi).*trước thuế/, /(lợi nhuận|lãi).*trước thuế/)],
      ['Lợi nhuận sau thuế thu nhập doanh nghiệp (Q)', 'tỷ VNĐ', profit],
    ]],
    ['Chỉ số tài chính', [
      ['EPS (Q)', 'VNĐ', eps],
      ['BVPS (Q)', 'VNĐ', ratio(equity, count, 1e9)],
      ['P/B (Q)', 'lần', pick('pb')],
      ['P/E (Q)', 'lần', pick('pe')],
      ['ROA (Q)', '%', ratio(profit, assets, 100)],
      ['ROE (Q)', '%', ratio(profit, equity, 100)],
      ['ROIC (Q)', '%', ratio(profit, invested, 100)],
    ]],
  ];

  const margin = ratio(profit, revenue, 100), leverage = ratio(debt, assets, 100);
  const chart = q.map((r, i) => ({
    q: `Q${r.lengthReport} ${r.yearReport}`,
    'Doanh thu thuần': revenue[i], LNST: profit[i], 'Biên LN ròng %': margin[i],
    'Tổng tài sản': assets[i], 'Tổng nợ': debt[i], 'Nợ/Tài sản %': leverage[i],
    'P/B': pick('pb')[i], 'P/E': pick('pe')[i],
  }));
  return { sections, chart, heads: chart.map(c => c.q) };
}

const CHARTS: { bars: [string, string][]; lines: [string, string][]; right: boolean }[] = [
  { bars: [['Doanh thu thuần', '#4a93ff'], ['LNST', '#7dffb0']], lines: [['Biên LN ròng %', '#ffdd60']], right: true },
  { bars: [['Tổng tài sản', '#4a93ff'], ['Tổng nợ', '#7dffb0']], lines: [['Nợ/Tài sản %', '#ffdd60']], right: true },
  { bars: [], lines: [['P/B', '#4a93ff'], ['P/E', '#7dffb0']], right: false },
];

export default function Overview({ ticker, data }: { ticker: string; data: Data }) {
  const stats = records(useSource(ticker, 'valuation').data);
  const profile = useSource(ticker, 'profile').data as Obj | undefined;
  const shares = typeof profile?.numberOfSharesMktCap === 'number' ? profile.numberOfSharesMktCap : null;
  const { sections, chart, heads } = build(data, stats, shares);
  const cell = 'border-x border-[#33374a] px-3 py-1.5';

  return (
    <div className="flex flex-col gap-3 xl:flex-row">
      <div className="min-w-0 flex-1 self-start overflow-x-auto border border-[#33374a]">
        <table className="w-full text-sm tabular-nums">
          <thead>
            <tr className="border-b border-[#33374a]">
              <th className={cell} />
              {['Đơn vị', ...heads].map(h => <th key={h} className={`${cell} whitespace-nowrap text-left font-normal`}>{h}</th>)}
            </tr>
          </thead>
          <tbody>
            {sections.map(([title, items]) => (
              <Fragment key={title}>
                <tr><th colSpan={heads.length + 2} className="px-6 py-1.5 text-left text-[#ff2b2b]">{title}</th></tr>
                {items.filter(([, , v]) => v.some(x => x != null)).map(([name, unit, values]) => (
                  <tr key={name} className="hover:bg-[#38295c]">
                    <td className={`${cell} min-w-56 pl-6`}>{name}</td>
                    <td className={`${cell} whitespace-nowrap`}>{unit}</td>
                    {values.map((v, i) => <td key={i} className={`${cell} ${v != null && v < 0 ? 'text-[#ff6b7a]' : ''}`}>{show(v)}</td>)}
                  </tr>
                ))}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
      <div className="w-full shrink-0 space-y-2 xl:w-96">
        {CHARTS.filter(c => [...c.bars, ...c.lines].some(([k]) => chart.some(d => d[k as keyof typeof d] != null))).map(c => (
          <figure key={c.lines[0][0]} className="bg-[#140c2c] p-2">
            <ResponsiveContainer width="100%" height={250}>
              <ComposedChart data={chart} margin={{ top: 8 }}>
                <CartesianGrid stroke="#3a3356" vertical={false} />
                <XAxis dataKey="q" fontSize={11} angle={-40} textAnchor="end" height={48} padding={{ left: 12, right: 12 }} />
                <YAxis yAxisId="l" fontSize={11} width={56} tickFormatter={v => show(v)} />
                {c.right && <YAxis yAxisId="r" orientation="right" fontSize={11} width={36} />}
                <Tooltip formatter={v => show(v)} contentStyle={{ color: '#0f172a' }} />
                <Legend itemSorter={null} verticalAlign="top" wrapperStyle={{ fontSize: 11 }} />
                {c.bars.map(([k, color]) => <Bar key={k} yAxisId="l" dataKey={k} fill={color} maxBarSize={22} />)}
                {c.lines.map(([k, color]) => <Line key={k} yAxisId={c.right ? 'r' : 'l'} dataKey={k} stroke={color} strokeWidth={2} dot={{ r: 3, fill: color }} />)}
              </ComposedChart>
            </ResponsiveContainer>
          </figure>
        ))}
      </div>
    </div>
  );
}
