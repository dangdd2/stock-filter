'use client';
import { useEffect, useState } from 'react';
import { Bar, CartesianGrid, ComposedChart, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { clean, WANTED, type Field, type Row } from '@/lib/vietcapFigures';

import { Profile, Records, records, useSource } from './FundamentalExtras';
import { Side, Trading, useBars } from './FundamentalSide';

function Events({ ticker }: { ticker: string }) {
  const [items, setItems] = useState<{ id: string; date: string; title: string; url: string }[] | null>(null);
  useEffect(() => {
    fetch(`/api/events/${ticker}`).then(r => r.json()).then(d => setItems(d.article ?? [])).catch(() => setItems([]));
  }, [ticker]);
  if (!items) return <p>Đang tải…</p>;
  return (
    <table className="w-full text-sm">
      <thead className="bg-[#262a3b]"><tr><th className="p-2">STT</th><th>Mã CK</th><th>Ngày</th><th>Nội dung</th></tr></thead>
      <tbody>{items.map((e, i) => <tr key={e.id} className="text-center odd:bg-[#222434]"><td className="p-1.5">{i + 1}</td><td>{ticker}</td><td>{e.date}</td><td className="text-left"><a href={e.url} target="_blank" rel="noreferrer">{e.title}</a></td></tr>)}</tbody>
    </table>
  );
}

type Statement = { fields: Field[]; rows: Row[] };
type Data = { balance: Statement; income: Statement; cash: Statement };
type Metric = [label: string, unit: string, values: (number | null)[]];

const MENU = {
  'Thông tin chung': ['Thông tin tài chính', 'Hồ sơ', 'Cổ đông', 'Thông tin giao dịch', 'Sự kiện', 'Nước ngoài', 'Tự doanh'],
  'Tài chính doanh nghiệp': ['Bảng cân đối kế toán', 'Kết quả kinh doanh', 'Lưu chuyển tiền tệ', 'Chỉ tiêu tài chính'],
  '4M & CANSLIM': [], 'Biểu đồ': [], 'So sánh': [], 'BCTC gốc': [],
};
const SOURCE_TABS: Record<string, string> = { 'Cổ đông': 'holders', 'Thông tin giao dịch': 'insider', 'BCTC gốc': 'docs' };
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

/** Gộp quý thành năm (chỉ năm đủ 4 quý). Số dư lấy quý cuối, tiền đầu kỳ lấy quý 1, còn lại cộng dồn. */
function annual(s: Statement, snapshot: boolean): Statement {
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

/** P/E, P/B kỳ mới nhất từ Vietcap, BVPS tính từ vốn chủ và số cổ phiếu. */
function Valuation({ ticker, equity }: { ticker: string; equity: number | null }) {
  const stats = records(useSource(ticker, 'valuation').data);
  const profile = useSource(ticker, 'profile').data as Record<string, unknown> | undefined;
  const order = (r: Record<string, unknown>) => Number(r.year ?? r.yearReport) * 10 + Number(r.quarter ?? r.lengthReport);
  const last = [...stats].sort((a, b) => order(a) - order(b)).at(-1);
  const num = (v: unknown) => (typeof v === 'number' ? v : null);
  const shares = num(profile?.numberOfSharesMktCap);
  return <p className="font-bold">P/E: {fmt(num(last?.pe))} · P/B: {fmt(num(last?.pb))} · BVPS: {fmt(div(equity, shares, 1e9), 0)} đ</p>;
}

/** Chấm các tiêu chí tính được từ BCTC; phần cần đánh giá định tính không chấm. */
function Scorecard({ metrics }: { metrics: Metric[] }) {
  const last = (name: string, back = 0) => metrics.find(m => m[0] === name)?.[2].at(-1 - back) ?? null;
  const eps = last('EPS 4 quý'), prior = last('EPS 4 quý', 4);
  const checks: [string, number | null, number, string][] = [
    ['C: tăng trưởng LNST quý cùng kỳ từ 25%', last('Tăng trưởng LNST cùng kỳ'), 25, '%'],
    ['A: tăng trưởng EPS 4 quý từ 25%', eps != null && prior && prior > 0 ? (eps / prior - 1) * 100 : null, 25, '%'],
    ['CANSLIM: ROE từ 17%', last('ROE 4 quý'), 17, '%'],
    ['4M, lợi thế: biên gộp từ 20%', last('Biên lợi nhuận gộp'), 20, '%'],
    ['4M, quản trị: nợ / vốn chủ không quá 1', last('Nợ / Vốn chủ'), 1, 'lần'],
  ];
  return (
    <ul className="space-y-1 text-sm">
      {checks.map(([name, v, min, unit]) => (
        <li key={name}>{v == null ? '—' : (unit === 'lần' ? v >= 0 && v <= min : v >= min) ? '✅' : '❌'} {name}: {fmt(v, 2)} {unit}</li>
      ))}
      <li className="text-slate-500">Chưa chấm: N, S, L, I, M, ý nghĩa doanh nghiệp và biên an toàn.</li>
    </ul>
  );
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
    <div className="overflow-x-auto rounded-lg border border-[#33374a]">
      <table className="w-full text-sm tabular-nums">
        <thead className="bg-[#262a3b]"><tr>
          <th className="sticky left-0 bg-[#262a3b] p-2 text-left">Chỉ tiêu</th>
          {heads.map(h => <th key={h} className="p-2 text-right">{h}</th>)}
        </tr></thead>
        <tbody>{rows.map(([name, unit, values], i) => (
          <tr key={i} className="border-t border-[#33374a]">
            <td className="sticky left-0 min-w-56 bg-[#1a1b29] p-2">{name} <span className="text-slate-500">({unit})</span></td>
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
  const [top, setTop] = useState<keyof typeof MENU>('Thông tin chung');
  const [sub, setSub] = useState('Thông tin tài chính');
  const tab: string = MENU[top].length ? sub : top;
  const bars = useBars(ticker);
  const [yearly, setYearly] = useState(false);
  const compare = tab === 'So sánh'
    ? [...new Set([ticker, ...peers.toUpperCase().split(/[\s,]+/).filter(t => /^[A-Z0-9]{3,10}$/.test(t))])].slice(0, 6)
    : [ticker];
  const all = useFundamentals(compare);
  const data = all[ticker];
  const view = typeof data === 'object' ? analyse(data) : null;

  const statement = () => {
    const d = data as Data;
    const s = tab === 'Bảng cân đối kế toán' ? d.balance : tab === 'Kết quả kinh doanh' ? d.income : d.cash;
    const shown = (yearly ? annual(s, tab === 'Bảng cân đối kế toán') : s).rows.slice(-8);
    const head = (r: Row) => (yearly ? String(r.yearReport) : label(r));
    const rows = s.fields.map((f): Metric => {
      const perShare = /cổ phiếu.*\(|\beps\b|lãi (cơ bản|suy giảm)/.test(clean(f.titleVi));
      return [f.titleVi ?? f.field, perShare ? 'đ' : 'tỷ', shown.map(r => (typeof r[f.field] === 'number' ? (r[f.field] as number) / (perShare ? 1 : 1e9) : null))];
    }).filter(([, , v]) => v.some(Boolean));
    return (
      <>
        <select value={yearly ? 'y' : 'q'} onChange={e => setYearly(e.target.value === 'y')} aria-label="Kỳ báo cáo" className="rounded border border-[#33374a] bg-[#262a3b] px-2 py-1"><option value="q">Quý</option><option value="y">Năm</option></select>
        <Table heads={shown.map(head)} rows={rows} />
      </>
    );
  };

  return (
    <section className="space-y-2 bg-[#1a1b29] p-2 text-slate-100">
      <div className="flex flex-wrap items-center gap-px border-b border-[#33374a]">
        <form onSubmit={e => { e.preventDefault(); const t = String(new FormData(e.currentTarget).get('t')).trim().toUpperCase(); if (/^[A-Z0-9]{3,10}$/.test(t)) setTicker(t); }}>
          <input name="t" defaultValue={ticker} aria-label="Mã cổ phiếu" className="w-56 bg-[#2f3342] px-3 py-2 uppercase" />
        </form>
        {(Object.keys(MENU) as (keyof typeof MENU)[]).map(t => <button key={t} onClick={() => { setTop(t); setSub(MENU[t][0] ?? ''); }} className={`bg-[#262a3b] px-5 py-2 font-bold ${top === t ? 'text-[#a935ff]' : ''}`}>{t}</button>)}
        {view && <span className="ml-auto pr-3 font-bold text-[#3fbf6f]">BCTC Mới - {view.quarters.at(-1)?.replace('/', ' ')} ✓</span>}
      </div>
      <div className="flex flex-col gap-4 lg:flex-row">
      {top === 'Thông tin chung' && <Side ticker={ticker} bars={bars} />}
      <div className="min-w-0 flex-1 space-y-2">
      <div className="flex flex-wrap gap-px">{MENU[top].map(t => <button key={t} onClick={() => setSub(t)} className={`bg-[#262a3b] px-5 py-2 text-sm font-bold ${sub === t ? 'text-[#a935ff]' : ''}`}>{t}</button>)}</div>
      {tab === 'Nước ngoài' || tab === 'Tự doanh' ? <Trading key={`${ticker}${tab}`} ticker={ticker} tab={tab === 'Nước ngoài' ? 'foreign' : 'prop'} bars={bars} /> : tab === 'Sự kiện' ? <Events ticker={ticker} /> : tab === 'Hồ sơ' ? <Profile ticker={ticker} /> : SOURCE_TABS[tab] ? <Records ticker={ticker} tab={SOURCE_TABS[tab]} /> : tab === 'So sánh' ? (
        <>
          <input defaultValue={peers} onKeyDown={e => e.key === 'Enter' && setPeers(e.currentTarget.value)} aria-label="Mã so sánh, Enter để áp dụng" className="w-full max-w-md rounded border border-[#33374a] bg-[#262a3b] px-3 py-1.5 uppercase" />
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
      ) : tab === '4M & CANSLIM' ? <Scorecard metrics={view.metrics} /> : tab === 'Chỉ tiêu tài chính' ? <Table heads={view.quarters.slice(-10)} rows={view.metrics.map(([n, u, v]): Metric => [n, u, v.slice(-10)])} /> : tab !== 'Thông tin tài chính' && tab !== 'Biểu đồ' ? statement() : (
        <>
          <Valuation ticker={ticker} equity={view.metrics.find(m => m[0] === 'Vốn chủ sở hữu')?.[2].at(-1) ?? null} />
          <div className={tab === 'Biểu đồ' ? 'grid gap-3 lg:grid-cols-3' : 'flex flex-col gap-3 xl:flex-row-reverse'}>
          <div className={tab === 'Biểu đồ' ? 'contents' : 'w-full shrink-0 space-y-3 xl:w-80'}>
            {CHARTS.map(([title, bars, line]) => (
              <figure key={title} className="rounded-lg border border-[#33374a] p-2">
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
          {tab !== 'Biểu đồ' && <div className="min-w-0 flex-1"><Table heads={view.quarters.slice(-4)} rows={view.metrics.map(([n, u, v]): Metric => [n, u, v.slice(-4)])} /></div>}
          </div>
        </>
      )}
      </div>
      </div>
    </section>
  );
}
