'use client';
import { useEffect, useState } from 'react';
import { Bar, CartesianGrid, ComposedChart, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { clean, WANTED, type Field, type Row } from '@/lib/vietcapFigures';

type Statement = { fields: Field[]; rows: Row[] };
type Data = { balance: Statement; income: Statement; cash: Statement };
type Metric = [label: string, unit: string, values: (number | null)[]];

const TABS = ['Tổng quan', 'Cân đối kế toán', 'Kết quả kinh doanh', 'Lưu chuyển tiền tệ', 'So sánh'] as const;
const fmt = (v: number | null, d = 1) => (v == null ? '—' : v.toLocaleString('vi-VN', { maximumFractionDigits: d }));
const label = (r: Row) => `Q${r.lengthReport}/${r.yearReport}`;
const div = (a: number | null, b: number | null, k = 100) => (a == null || !b ? null : (a / b) * k);

/** Chuỗi giá trị của chỉ tiêu đầu tiên khớp tên, canh theo quý của KQKD. */
function series(s: Statement, patterns: RegExp[], quarters: Row[], scale = 1e9) {
  const field = patterns.map(re => s.fields.find(f => re.test(clean(f.titleVi)) || re.test(clean(f.fullTitleVi)))).find(Boolean)?.field;
  const by = new Map(s.rows.map(r => [label(r), r]));
  return quarters.map(q => {
    const v = field ? by.get(label(q))?.[field] : null;
    return typeof v === 'number' ? v / scale : null;
  });
}

function analyse({ balance, income, cash }: Data) {
  const q = income.rows;
  const revenue = series(income, WANTED.revenue, q), profit = series(income, WANTED.profit, q);
  const gross = series(income, [/^lợi nhuận gộp|^lãi gộp/], q);
  const eps = series(income, WANTED.eps, q, 1);
  const assets = series(balance, [/^tổng (cộng )?tài sản/], q);
  const debt = series(balance, [/^nợ phải trả/], q);
  const equity = series(balance, [/^vốn chủ sở hữu/], q);
  const ocf = series(cash, [/lưu chuyển tiền (thuần )?từ.*hoạt động (sản xuất )?kinh doanh/], q);
  // TTM chỉ tính khi đủ 4 quý liền nhau
  const ttm = (a: (number | null)[]) => a.map((_, i) => {
    const part = a.slice(i - 3, i + 1);
    const span = i < 3 ? 0 : (Number(q[i].yearReport) - Number(q[i - 3].yearReport)) * 4 + Number(q[i].lengthReport) - Number(q[i - 3].lengthReport);
    return span === 3 && part.every(v => v != null) ? part.reduce<number>((s, v) => s + v!, 0) : null;
  });
  const yoy = (a: (number | null)[]) => a.map((v, i) => {
    const j = q.findIndex(r => r.lengthReport === q[i].lengthReport && r.yearReport === Number(q[i].yearReport) - 1);
    return v == null || j < 0 || !a[j] ? null : ((v - a[j]!) / Math.abs(a[j]!)) * 100;
  });
  const profitTtm = ttm(profit), epsTtm = ttm(eps);
  const metrics: Metric[] = [
    ['Doanh thu thuần', 'tỷ', revenue], ['Tăng trưởng doanh thu cùng kỳ', '%', yoy(revenue)],
    ['Lợi nhuận sau thuế', 'tỷ', profit], ['Tăng trưởng LNST cùng kỳ', '%', yoy(profit)],
    ['EPS quý', 'đ', eps], ['EPS 4 quý', 'đ', epsTtm],
    ['Biên lợi nhuận gộp', '%', gross.map((v, i) => div(v, revenue[i]))],
    ['Biên lợi nhuận ròng', '%', profit.map((v, i) => div(v, revenue[i]))],
    ['ROE 4 quý', '%', profitTtm.map((v, i) => div(v, equity[i]))],
    ['ROA 4 quý', '%', profitTtm.map((v, i) => div(v, assets[i]))],
    ['Tổng tài sản', 'tỷ', assets], ['Nợ phải trả', 'tỷ', debt], ['Vốn chủ sở hữu', 'tỷ', equity],
    ['Nợ / Vốn chủ', 'lần', debt.map((v, i) => div(v, equity[i], 1))],
    ['Dòng tiền kinh doanh', 'tỷ', ocf],
  ];
  const chart = q.map((r, i) => ({
    q: label(r), 'Doanh thu': revenue[i], LNST: profit[i], 'Tổng tài sản': assets[i], 'Nợ phải trả': debt[i],
    'Dòng tiền KD': ocf[i], 'Biên ròng %': div(profit[i], revenue[i]),
  })).slice(-8);
  return { metrics, chart, quarters: q.map(label) };
}

function useFundamentals(tickers: string[]) {
  const [state, setState] = useState<Record<string, Data | string>>({});
  const key = tickers.join();
  useEffect(() => {
    key.split(',').forEach(async t => {
      let value: Data | string;
      try {
        const res = await fetch(`/api/fundamental/${t}`);
        const json = await res.json();
        value = res.ok ? json : String(json.error);
      } catch { value = 'Không kết nối được máy chủ. Thử lại sau.'; }
      setState(s => ({ ...s, [t]: value }));
    });
  }, [key]);
  return state;
}

function Table({ heads, rows }: { heads: string[]; rows: Metric[] }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-slate-700">
      <table className="w-full text-sm tabular-nums">
        <thead className="bg-slate-800"><tr>
          <th className="sticky left-0 bg-slate-800 p-2 text-left">Chỉ tiêu</th>
          {heads.map(h => <th key={h} className="p-2 text-right">{h}</th>)}
        </tr></thead>
        <tbody>{rows.map(([name, unit, values], i) => (
          <tr key={i} className="border-t border-slate-800">
            <td className="sticky left-0 min-w-56 bg-slate-900 p-2">{name} <span className="text-slate-500">({unit})</span></td>
            {values.map((v, j) => <td key={j} className={`p-2 text-right ${v != null && v < 0 ? 'text-red-400' : ''}`}>{fmt(v, unit === 'lần' ? 2 : 1)}</td>)}
          </tr>
        ))}</tbody>
      </table>
    </div>
  );
}

const CHARTS: [string, string[], string?][] = [
  ['Doanh thu và lợi nhuận (tỷ)', ['Doanh thu', 'LNST'], 'Biên ròng %'],
  ['Tài sản và nợ (tỷ)', ['Tổng tài sản', 'Nợ phải trả']],
  ['Dòng tiền kinh doanh (tỷ)', ['Dòng tiền KD']],
];

export default function FundamentalPanel() {
  const [ticker, setTicker] = useState('BSR');
  const [peers, setPeers] = useState('PLX, OIL, GAS, PVS');
  const [tab, setTab] = useState<(typeof TABS)[number]>('Tổng quan');
  const compare = tab === 'So sánh'
    ? [...new Set([ticker, ...peers.toUpperCase().split(/[\s,]+/).filter(t => /^[A-Z0-9]{3,10}$/.test(t))])].slice(0, 6)
    : [ticker];
  const all = useFundamentals(compare);
  const data = all[ticker];
  const view = typeof data === 'object' ? analyse(data) : null;

  const statement = () => {
    const d = data as Data;
    const s = tab === 'Cân đối kế toán' ? d.balance : tab === 'Kết quả kinh doanh' ? d.income : d.cash;
    const shown = s.rows.slice(-8);
    const rows = s.fields.map((f): Metric => {
      const perShare = /cổ phiếu.*\(|\beps\b|lãi (cơ bản|suy giảm)/.test(clean(f.titleVi));
      return [f.titleVi ?? f.field, perShare ? 'đ' : 'tỷ', shown.map(r => (typeof r[f.field] === 'number' ? (r[f.field] as number) / (perShare ? 1 : 1e9) : null))];
    }).filter(([, , v]) => v.some(Boolean));
    return <Table heads={shown.map(label)} rows={rows} />;
  };

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <form onSubmit={e => { e.preventDefault(); const t = String(new FormData(e.currentTarget).get('t')).trim().toUpperCase(); if (/^[A-Z0-9]{3,10}$/.test(t)) setTicker(t); }}>
          <input name="t" defaultValue={ticker} aria-label="Mã cổ phiếu" className="w-28 rounded border border-slate-700 bg-slate-800 px-3 py-1.5 font-bold uppercase" />
        </form>
        {TABS.map(t => <button key={t} onClick={() => setTab(t)} className={`rounded px-3 py-1.5 text-sm font-bold ${tab === t ? 'bg-purple-600 text-white' : 'bg-slate-800'}`}>{t}</button>)}
      </div>

      {tab === 'So sánh' ? (
        <>
          <input defaultValue={peers} onKeyDown={e => e.key === 'Enter' && setPeers(e.currentTarget.value)} aria-label="Mã so sánh, Enter để áp dụng" className="w-full max-w-md rounded border border-slate-700 bg-slate-800 px-3 py-1.5 uppercase" />
          {(() => {
            const cols = compare.map(t => (typeof all[t] === 'object' ? analyse(all[t] as Data) : null));
            const base = cols.find(Boolean);
            if (!base) return <p>Đang tải…</p>;
            return <Table heads={compare.map((t, i) => `${t} ${cols[i]?.quarters.at(-1) ?? '(chưa có)'}`)}
              rows={base.metrics.map(([name, unit], m): Metric => [name, unit, cols.map(c => c?.metrics[m][2].at(-1) ?? null)])} />;
          })()}
        </>
      ) : !view ? (
        <p>{typeof data === 'string' ? data : 'Đang tải báo cáo tài chính…'}</p>
      ) : tab !== 'Tổng quan' ? statement() : (
        <>
          <div className="grid gap-3 lg:grid-cols-3">
            {CHARTS.map(([title, bars, line]) => (
              <figure key={title} className="rounded-lg border border-slate-700 p-2">
                <figcaption className="text-sm font-bold">{title}</figcaption>
                <ResponsiveContainer width="100%" height={220}>
                  <ComposedChart data={view.chart}>
                    <CartesianGrid strokeOpacity={0.15} />
                    <XAxis dataKey="q" fontSize={10} />
                    <YAxis fontSize={10} />
                    {line && <YAxis yAxisId="pct" orientation="right" fontSize={10} />}
                    <Tooltip formatter={v => fmt(Number(v))} contentStyle={{ color: '#0f172a' }} />
                    <Legend />
                    {bars.map((k, i) => <Bar key={k} dataKey={k} fill={i ? '#34d399' : '#3b82f6'} />)}
                    {line && <Line yAxisId="pct" dataKey={line} stroke="#facc15" />}
                  </ComposedChart>
                </ResponsiveContainer>
              </figure>
            ))}
          </div>
          <Table heads={view.quarters.slice(-8)} rows={view.metrics.map(([n, u, v]): Metric => [n, u, v.slice(-8)])} />
        </>
      )}
    </section>
  );
}
