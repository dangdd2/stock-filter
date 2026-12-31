'use client';
import { useEffect, useState } from 'react';
import { WANTED } from '@/lib/vietcapFigures';

import { Profile } from './FundamentalExtras';
import { label, series, type Data } from '@/lib/fundamental';
import Charts from './FundamentalCharts';
import Overview from './FundamentalOverview';
import Holders from './FundamentalHolders';
import Statement, { type Kind } from './FundamentalStatement';
import Ratios from './FundamentalRatios';
import { Documents, Events, Insiders, Leaders } from './FundamentalTabs';
import { Side, Trading, useBars } from './FundamentalSide';


type Metric = [label: string, unit: string, values: (number | null)[]];

const MENU = {
  'Thông tin chung': ['Thông tin tài chính', 'Hồ sơ', 'Cổ đông', 'Thông tin giao dịch', 'Sự kiện', 'Nước ngoài', 'Tự doanh'],
  'Tài chính doanh nghiệp': ['Bảng cân đối kế toán', 'Kết quả kinh doanh', 'Lưu chuyển tiền tệ', 'Chỉ tiêu tài chính'],
  '4M & CANSLIM': [], 'Biểu đồ': [], 'So sánh': [], 'BCTC gốc': [],
};
const KINDS: Record<string, Kind> = { 'Bảng cân đối kế toán': 'balance', 'Kết quả kinh doanh': 'income', 'Lưu chuyển tiền tệ': 'cash' };
const fmt = (v: number | null, d = 1) => (v == null ? '—' : v.toLocaleString('vi-VN', { maximumFractionDigits: d }));
const div = (a: number | null, b: number | null, k = 100) => (a == null || !b ? null : (a / b) * k);

function analyse({ balance, income, cash }: Data) {
  const q = income.rows;
  const revenue = series(income, WANTED.revenue, q), profit = series(income, WANTED.profit, q);
  const gross = series(income, [/^lợi nhuận gộp|^lãi gộp/], q);
  // nguồn ghi 0 khi không công bố EPS (thường gặp ở ngân hàng)
  const eps = series(income, WANTED.eps, q, 1).map(v => v || null);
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
  return { metrics, quarters: q.map(label), profitTtm: profitTtm.at(-1) ?? null };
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

export default function FundamentalPanel({ initialTicker = 'BSR' }: { initialTicker?: string }) {
  const [ticker, setTicker] = useState(initialTicker);
  const [peers, setPeers] = useState('PLX, OIL, GAS, PVS');
  const [top, setTop] = useState<keyof typeof MENU>('Thông tin chung');
  const [sub, setSub] = useState('Thông tin tài chính');
  const tab: string = MENU[top].length ? sub : top;
  const bars = useBars(ticker);
  const compare = tab === 'So sánh'
    ? [...new Set([ticker, ...peers.toUpperCase().split(/[\s,]+/).filter(t => /^[A-Z0-9]{3,10}$/.test(t))])].slice(0, 6)
    : [ticker];
  const all = useFundamentals(compare);
  const data = all[ticker];
  const view = typeof data === 'object' ? analyse(data) : null;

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
      {top === 'Thông tin chung' && <Side ticker={ticker} bars={bars} eps={view?.metrics.find(m => m[0] === 'EPS 4 quý')?.[2].at(-1) ?? null} profit={view?.profitTtm ?? null} equity={view?.metrics.find(m => m[0] === 'Vốn chủ sở hữu')?.[2].at(-1) ?? null} />}
      <div className="min-w-0 flex-1 space-y-2">
      <div className="flex flex-wrap gap-px">{MENU[top].map(t => <button key={t} onClick={() => setSub(t)} className={`bg-[#262a3b] px-5 py-2 text-sm font-bold ${sub === t ? 'text-[#a935ff]' : ''}`}>{t}</button>)}</div>
      {tab === 'Nước ngoài' || tab === 'Tự doanh' ? <Trading key={`${ticker}${tab}`} ticker={ticker} tab={tab === 'Nước ngoài' ? 'foreign' : 'prop'} bars={bars} /> : tab === 'Sự kiện' ? <Events ticker={ticker} /> : tab === 'Cổ đông' ? <Holders ticker={ticker} /> : tab === 'Thông tin giao dịch' ? <Insiders ticker={ticker} /> : tab === 'BCTC gốc' ? <Documents ticker={ticker} /> : tab === 'Hồ sơ' ? <div className="flex flex-col gap-4 xl:flex-row"><div className="min-w-0 flex-1"><Profile ticker={ticker} /></div><Leaders ticker={ticker} /></div> : tab === 'So sánh' ? (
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
      ) : tab === 'Biểu đồ' ? <Charts data={data as Data} /> : tab === '4M & CANSLIM' ? <Scorecard metrics={view.metrics} /> : tab === 'Chỉ tiêu tài chính' ? <Ratios ticker={ticker} data={data as Data} bars={bars} /> : tab !== 'Thông tin tài chính' ? <Statement key={ticker} statement={(data as Data)[KINDS[tab]]} kind={KINDS[tab]} /> : (
        <Overview ticker={ticker} data={data as Data} />
      )}
      </div>
      </div>
    </section>
  );
}
