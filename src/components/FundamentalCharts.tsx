'use client';
import { useState } from 'react';
import { Bar, CartesianGrid, ComposedChart, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ChartColumn, ChartLine, FileText, Layers, RotateCw } from 'lucide-react';
import { label, series, type Data } from '@/lib/fundamental';
import { WANTED } from '@/lib/vietcapFigures';
import type { StockChartData } from '@/lib/stockApi';
import { RedLines, Valuation } from './FundamentalRisk';
import ChartTip from './ChartTip';

type N = number | null;
export type S = { name: string; values: N[]; type?: 'line'; right?: boolean; stack?: string; unit?: string };
const COLORS = ['#5b8cff', '#7dffb0', '#ffe066', '#ff6b7a', '#66d9ff', '#19c28f', '#ff8c42', '#df73ff'];
const op = (f: (...v: number[]) => number, ...a: N[][]): N[] => a[0].map((_, i) => {
  const v = a.map(x => x[i]);
  if (v.some(x => x == null)) return null;
  const out = f(...(v as number[]));
  return Number.isFinite(out) ? out : null;
});

function build({ balance, income, cash }: Data): [string, S[]][] {
  const q = income.rows;
  const is = (...re: RegExp[]) => series(income, re, q), bs = (re: RegExp) => series(balance, [re], q), cf = (re: RegExp) => series(cash, [re], q);
  const back = (a: N[]) => a.map((_, i) => {
    const j = q.findIndex(r => r.lengthReport === q[i].lengthReport && r.yearReport === Number(q[i].yearReport) - 1);
    return j < 0 ? null : a[j];
  });
  const ttm = (a: N[]) => a.map((_, i) => {
    const part = a.slice(i - 3, i + 1);
    return i < 3 || part.some(v => v == null) ? null : (part as number[]).reduce((x, y) => x + y, 0);
  });
  const avg = (a: N[]) => op((x, y) => (x + y) / 2, a, back(a));
  const growth = (a: N[]) => op((v, p) => ((v - p) / Math.abs(p)) * 100, a, back(a));
  const pct = (a: N[], b: N[]) => op((x, y) => (x / y) * 100, a, b);
  const ratio = (a: N[], b: N[]) => op((x, y) => x / y, a, b);

  const rev = is(/^doanh thu thuần/), net = is(...WANTED.profit, /sau thuế thu nhập doanh nghiệp/);
  const gross = is(/^lợi nhuận gộp/), pre = is(/(lợi nhuận|lãi).*trước thuế/), interest = is(/lãi vay/), cogs = is(/^giá vốn/);
  const assets = bs(/^tổng (cộng )?tài sản/), equity = bs(/^vốn chủ sở hữu/);
  const ca = bs(/^(tài sản ngắn hạn|tài sản lưu động)/), cl = bs(/^nợ ngắn hạn/);
  const money = bs(/^tiền và/), invest = bs(/đầu tư (tài chính )?ngắn hạn/), stockv = bs(/hàng tồn kho/);
  const recv = bs(/phải thu ngắn hạn$|^các khoản phải thu$/), other = bs(/^tài sản ngắn hạn khác/), fixed = bs(/^tài sản cố định/);
  const stDebt = bs(/^vay.*ngắn hạn/), ltDebt = bs(/^vay.*dài hạn/), payable = bs(/phải trả người bán ngắn hạn|^phải trả người bán/);
  const advance = bs(/người mua trả tiền trước/), capital = bs(/vốn (góp|đầu tư) của chủ sở hữu/), retained = bs(/(lãi|lợi nhuận).*chưa phân phối/);
  const cfo = cf(/lưu chuyển tiền.*kinh doanh/), cfi = cf(/lưu chuyển tiền.*đầu tư/), cff = cf(/lưu chuyển tiền.*tài chính/), capex = cf(/tiền chi.*(mua sắm|tài sản cố định)/);

  const ebit = op((p, i) => p + Math.abs(i), pre, interest);
  const revT = ttm(rev), netT = ttm(net), preT = ttm(pre), ebitT = ttm(ebit), cogsT = ttm(cogs).map(v => (v == null ? null : Math.abs(v))), cfoT = ttm(cfo);
  const turns = [ratio(cogsT, avg(payable)), ratio(revT, avg(recv)), ratio(cogsT, avg(stockv))];
  const days = turns.map(t => t.map(v => (v ? 365 / v : null)));
  const rest = (total: N[], parts: N[][]) => total.map((t, i) => (t == null ? null : t - parts.reduce((s, p) => s + (p[i] ?? 0), 0)));
  const stack = (entries: [string, N[]][]): S[] => entries.map(([name, values]) => ({ name, values, stack: 'a' }));
  const yoyAssets: S = { name: 'Tăng trưởng tổng tài sản', values: growth(assets), type: 'line', right: true };
  const line = (name: string, values: N[], right = false): S => ({ name, values, type: 'line', right });

  return [
    ['Doanh thu lợi nhuận quý', [line('Tăng trưởng doanh thu thuần', growth(rev), true), line('Tăng trưởng LNST so với quý cùng kỳ', growth(net), true), { name: 'Doanh thu thuần', values: rev }, { name: 'LNST', values: net }]],
    ['Biên lợi nhuận quý', [line('Biên lợi nhuận ròng', pct(net, rev)), line('Biên lợi nhuận gộp', pct(gross, rev)), line('Biên lợi nhuận trước thuế', pct(pre, rev))]],
    ['Hiệu suất hoạt động - TTM', ['phải trả', 'phải thu', 'hàng tồn kho'].flatMap((n, i) => [line(`Vòng quay ${n}`, turns[i]), { name: `Số ngày ${i === 2 ? 'tồn kho' : n}`, values: days[i], right: true }])],
    ['Khả năng thanh toán - TTM', [{ name: 'Dòng tiền tự do', values: op((o, c) => o - Math.abs(c), cfoT, ttm(capex)) }, { name: 'OCF', values: cfoT }, line('Thanh toán hiện hành', ratio(ca, cl), true), line('Thanh toán nhanh', ratio(op((a, b) => a - b, ca, stockv), cl), true), { name: 'Nợ vay dài hạn', values: ltDebt }]],
    ['Lưu chuyển tiền quý', [...stack([['LCTT từ hoạt động kinh doanh', cfo], ['LCTT từ hoạt động đầu tư', cfi], ['LCTT từ hoạt động tài chính', cff]]), line('LCTT trong kỳ', op((a, b, c) => a + b + c, cfo, cfi, cff))]],
    ['Phân rã ROA - TTM', [{ ...line('Vòng quay tài sản', pct(revT, avg(assets)), true), unit: '%' }, line('Tỷ suất lợi nhuận', pct(netT, revT), true), { name: 'ROA TTM', values: pct(netT, avg(assets)) }]],
    ['Phân rã ROE - TTM', [{ name: 'ROE TTM', values: pct(netT, avg(equity)) }, { ...line('Đòn bẩy tài chính', pct(avg(assets), avg(equity)), true), unit: '%' }, { ...line('Vòng quay tài sản', pct(revT, avg(assets)), true), unit: '%' }, line('Biên EBIT', pct(ebitT, revT), true), line('Gánh nặng lãi suất', pct(preT, ebitT), true), line('Gánh nặng thuế', pct(netT, preT), true)]],
    ['Tài sản quý', [...stack([['Tiền và các khoản tương đương tiền', money], ['Đầu tư tài chính ngắn hạn', invest], ['Tổng hàng tồn kho', stockv], ['Tài sản ngắn hạn khác', other], ['Các khoản phải thu', recv], ['Tài sản cố định', fixed], ['Tài sản khác', rest(assets, [money, invest, stockv, other, recv, fixed])]]), yoyAssets]],
    ['Nguồn vốn quý', [...stack([['Vay và nợ thuê tài chính ngắn hạn', stDebt], ['Vay và nợ thuê tài chính dài hạn', ltDebt], ['Phải trả người bán', payable], ['Người mua trả tiền trước', advance], ['Nợ và vốn khác', rest(assets, [stDebt, ltDebt, payable, advance, capital, retained])], ['Lợi nhuận chưa phân phối', retained], ['Vốn góp', capital]]), yoyAssets]],
  ];
}

const unitOf = (s: S) => s.unit ?? (/^Số ngày/.test(s.name) ? 'ngày' : /^(Vòng quay|Thanh toán|Đòn bẩy)/.test(s.name) ? 'lần' : /^(Tăng trưởng|Biên|ROA|ROE|Tỷ suất|Gánh nặng)/.test(s.name) ? '%' : 'tỷ');
const show = (v: unknown) => (typeof v === 'number' ? v.toLocaleString('en-US', { maximumFractionDigits: 1 }) : '—');

export function Card({ title, list, quarters }: { title: string; list: S[]; quarters: string[] }) {
  const [mode, setMode] = useState<'auto' | 'line' | 'bar'>('auto');
  const [stacked, setStacked] = useState(false);
  const [table, setTable] = useState(false);
  const data = quarters.map((q, i) => Object.fromEntries([['q', q], ...list.map(s => [s.name, s.values.at(i - quarters.length) ?? null])]));
  const tools = [['Xem số liệu', FileText, () => setTable(!table)], ['Dạng đường', ChartLine, () => setMode('line')], ['Dạng cột', ChartColumn, () => setMode('bar')], ['Xếp chồng', Layers, () => setStacked(!stacked)], ['Khôi phục', RotateCw, () => { setMode('auto'); setStacked(false); setTable(false); }]] as const;
  return (
    <figure className="min-w-0 bg-[#140c2c] p-2">
      <div className="flex justify-end gap-2">{tools.map(([name, Icon, click]) => <button key={name} title={name} aria-label={name} onClick={click}><Icon size={14} /></button>)}</div>
      <figcaption className="text-center font-bold">{title}</figcaption>
      {list.every(s => s.values.slice(-quarters.length).every(v => v == null)) ? (
        <p className="grid h-72 place-content-center px-6 text-center text-sm text-slate-400">Báo cáo của mã này không có: {list.map(s => s.name).join(', ')}.</p>
      ) : table ? (
        <div className="h-72 overflow-auto text-xs">
          <table className="w-full text-right"><thead><tr><th />{data.map(d => <th key={String(d.q)} className="p-1">{d.q}</th>)}</tr></thead>
            <tbody>{list.map(s => <tr key={s.name}><th className="text-left">{s.name}</th>{data.map(d => <td key={String(d.q)} className="p-1">{show(d[s.name])}</td>)}</tr>)}</tbody></table>
        </div>
      ) : (
        <ResponsiveContainer width="100%" height={288}>
          <ComposedChart data={data} stackOffset="sign">
            <CartesianGrid stroke="#3a3356" vertical={false} />
            <XAxis dataKey="q" fontSize={10} angle={-60} textAnchor="end" height={48} />
            <YAxis yAxisId="l" fontSize={10} />
            {list.some(s => s.right) && <YAxis yAxisId="r" orientation="right" fontSize={10} />}
            <Tooltip content={<ChartTip />} wrapperStyle={{ zIndex: 20 }} />
            <Legend verticalAlign="top" wrapperStyle={{ fontSize: 10 }} />
            {list.map((s, i) => {
              const axis = s.right ? 'r' : 'l', color = COLORS[i % COLORS.length];
              const asLine = mode === 'line' || (mode === 'auto' && s.type === 'line');
              return asLine
                ? <Line key={s.name} unit={unitOf(s)} yAxisId={axis} dataKey={s.name} stroke={color} dot={{ r: 2 }} />
                : <Bar key={s.name} unit={unitOf(s)} yAxisId={axis} dataKey={s.name} fill={color} stackId={stacked ? axis : s.stack} />;
            })}
          </ComposedChart>
        </ResponsiveContainer>
      )}
    </figure>
  );
}

export default function Charts({ data, bars }: { data: Data; bars: StockChartData[] }) {
  const quarters = data.income.rows.slice(-11).map(r => label(r).replace('/20', '.'));
  return <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{build(data).map(([title, list]) => <Card key={title} title={title} list={list} quarters={quarters} />)}<RedLines data={data} /><Valuation data={data} bars={bars} /></div>;
}
