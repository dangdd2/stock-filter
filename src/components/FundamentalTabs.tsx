'use client';
import { useEffect, useState } from 'react';
import { Bar, BarChart, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { FileText } from 'lucide-react';
import { toEvent, type RawNews } from '@/lib/companyEvents';
import { dividendTotals, type ChartEvent } from '@/lib/chartEvents';
import { records, useSource } from './FundamentalExtras';
import { useJson } from '@/components/dashboard/useJson';
import type { YearValue } from '@/lib/yahooDividends';

type Obj = Record<string, unknown>;
const COLORS = ['#5b8cff', '#7dffb0', '#ffe066', '#f0245a', '#a935ff', '#94a3b8'];
const th = 'border border-[#33374a] p-2', row = 'odd:bg-[#222434] hover:bg-[#38295c]';
const num = (v: unknown) => (typeof v === 'number' ? v.toLocaleString('en-US') : '—');
const date = (v: unknown) => {
  const net = /\/Date\((\d+)/.exec(String(v))?.[1];
  return net ? new Date(Number(net)).toLocaleDateString('en-GB') : String(v ?? '—').slice(0, 10);
};
const pct = (v: unknown) => (typeof v === 'number' ? (v <= 1 ? v * 100 : v) : 0);

export function Holders({ ticker }: { ticker: string }) {
  const { data, error } = useSource(ticker, 'holders');
  if (error) return <p>{error}</p>;
  if (data === undefined) return <p>Đang tải…</p>;
  const rows = records(data);
  const major = rows.filter(r => pct(r.percentage) >= 5).map(r => ({ name: String(r.ownerName), value: pct(r.percentage) }));
  const rest = 100 - major.reduce((s, m) => s + m.value, 0);
  return (
    <div className="flex flex-col gap-4 xl:flex-row">
      <table className="min-w-0 flex-1 self-start text-sm">
        <thead className="bg-[#262a3b]"><tr>{['Ngày', 'Tên', 'Số lượng cổ phiếu', 'Tỷ lệ sở hữu'].map(h => <th key={h} className={th}>{h}</th>)}</tr></thead>
        <tbody>{rows.map((r, i) => <tr key={i} className={row}><td className="p-1.5">{date(r.updateDate)}</td><td>{String(r.ownerName ?? '—')}</td><td>{num(r.quantity)}</td><td>{pct(r.percentage).toFixed(2)}%</td></tr>)}</tbody>
      </table>
      <figure className="w-full shrink-0 border border-[#33374a] p-2 xl:w-96">
        <figcaption className="text-sm">Cổ đông lớn</figcaption>
        <ResponsiveContainer width="100%" height={260}>
          <PieChart>
            <Pie data={rest > 0.01 ? [...major, { name: 'Khác', value: rest }] : major} dataKey="value" innerRadius={55} outerRadius={85}>
              {COLORS.map(c => <Cell key={c} fill={c} />)}
            </Pie>
            <Tooltip formatter={v => `${Number(v).toFixed(2)}%`} />
          </PieChart>
        </ResponsiveContainer>
        <ul className="text-xs">{major.map((m, i) => <li key={m.name}><span style={{ color: COLORS[i] }}>■</span> {m.name} ({m.value.toFixed(2)}%)</li>)}</ul>
      </figure>
    </div>
  );
}

export function Insiders({ ticker }: { ticker: string }) {
  const { data, error } = useSource(ticker, 'insider');
  if (error) return <p>{error}</p>;
  if (data === undefined) return <p>Đang tải…</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-center text-sm">
        <thead className="bg-[#262a3b]">
          <tr><th rowSpan={2} className={th}>Tổ chức/người giao dịch</th><th rowSpan={2} className={th}>Chức vụ</th><th colSpan={2} className={th}>Người liên quan</th><th colSpan={4} className={th}>Đăng ký</th><th colSpan={3} className={th}>Kết quả</th></tr>
          <tr>{['Tên', 'Chức vụ', 'Mua', 'Bán', 'Ngày bắt đầu', 'Ngày kết thúc', 'Mua', 'Bán', 'Ngày thực hiện'].map((h, i) => <th key={i} className={th}>{h}</th>)}</tr>
        </thead>
        <tbody>{records(data).map((r, i) => (
          <tr key={i} className={row}>
            {[r.TransactionMan, r.TransactionManPosition, r.RelatedMan, r.RelatedManPosition].map((v, j) => <td key={j} className="p-1.5">{String(v ?? '')}</td>)}
            <td>{num(r.PlanBuyVolume)}</td><td>{num(r.PlanSellVolume)}</td><td>{date(r.PlanBeginDate)}</td><td>{date(r.PlanEndDate)}</td>
            <td>{num(r.RealBuyVolume)}</td><td>{num(r.RealSellVolume)}</td><td>{date(r.RealEndDate)}</td>
          </tr>
        ))}</tbody>
      </table>
    </div>
  );
}

export function Leaders({ ticker }: { ticker: string }) {
  const list = records(useSource(ticker, 'holders').data).filter((r: Obj) => r.positionName);
  return (
    <aside className="w-full shrink-0 border border-[#33374a] xl:w-72">
      <h3 className="p-3">BAN LÃNH ĐẠO</h3>
      {list.map((r, i) => <div key={i} className="border-t border-[#33374a] p-2"><b>{String(r.ownerName)}</b><p className="text-sm">{String(r.positionName)}</p></div>)}
      {!list.length && <p className="p-3 text-sm">Chưa có dữ liệu.</p>}
    </aside>
  );
}

const dmy = (d: string) => d.slice(0, 10).split('-').reverse().join('-');

function useMarks(ticker: string) {
  const [state, set] = useState<{ ticker: string; items: ChartEvent[] }>({ ticker: '', items: [] });
  useEffect(() => {
    fetch(`/api/chart-events/${ticker}`).then(r => r.json()).then(d => set({ ticker, items: Array.isArray(d) ? d : [] })).catch(() => set({ ticker, items: [] }));
  }, [ticker]);
  return state.ticker === ticker ? state.items : null;
}

const SUBTABS = ['Niêm yết', 'Cổ tức, thưởng và phát hành thêm', 'Đại hội cổ đông'] as const;

function DividendChart({ title, data }: { title: string; data: YearValue[] }) {
  if (!data.length) return null;
  return (
    <figure>
      <figcaption className="p-2 text-sm">{title}</figcaption>
      <ResponsiveContainer width="100%" height={220}>
        <BarChart data={data.map(([year, v]) => ({ year, v }))} margin={{ top: 24, right: 8 }} style={{ background: '#140c2c' }}>
          <XAxis dataKey="year" fontSize={11} /><YAxis width={40} fontSize={11} />
          <Bar dataKey="v" fill="#5b8cff" label={{ position: 'top', fill: '#fff', fontSize: 11 }} />
        </BarChart>
      </ResponsiveContainer>
    </figure>
  );
}

export function Events({ ticker }: { ticker: string }) {
  const { data, error } = useSource(ticker, 'docs');
  const marks = useMarks(ticker);
  const yahoo = useJson<{ cash: YearValue[]; stock: YearValue[] }>(`/api/dividends/${ticker}`);
  const [group, setGroup] = useState<(typeof SUBTABS)[number]>('Niêm yết');
  if (error) return <p>{error}</p>;
  if (data === undefined || !marks) return <p>Đang tải…</p>;
  const corporate = marks.filter(m => m.kind === 'dividend' || m.kind === 'extra');
  const re = group === 'Niêm yết' ? /niêm yết|đăng ký giao dịch|ĐKGD/i : /đại hội|đhđcđ|đhcđ|lấy ý kiến cổ đông/i;
  const items = group === SUBTABS[1]
    ? corporate.map(m => ({ date: m.date, text: m.detail || m.title }))
    : records(data).filter(r => re.test(String(r.newsTitle))).map(r => ({ date: String(r.newsDate), text: String(r.newsTitle) }));
  // Yahoo trước; không có thì dùng số tách từ công bố; chờ Yahoo trả lời để biểu đồ không đổi số giữa chừng
  const waiting = !yahoo.data && !yahoo.failed;
  const parsed = dividendTotals(marks);
  const pickSource = (key: 'cash' | 'stock') => (waiting ? [] : yahoo.data?.[key].length ? yahoo.data[key] : [...parsed[key]].sort());
  const cash = pickSource('cash'), stock = pickSource('stock');
  return (
    <div className="flex flex-col gap-4 xl:flex-row">
      <div className="min-w-0 flex-1 border border-[#33374a]">
        <div className="flex gap-6 px-4 text-sm">{SUBTABS.map(g => <button key={g} onClick={() => setGroup(g)} className={`border-b-2 py-2 ${g === group ? 'border-[#a935ff]' : 'border-transparent'}`}>{g}</button>)}</div>
        <table className="w-full text-sm">
          <thead className="bg-[#262a3b]"><tr>{['STT', 'Mã CK', 'Ngày', 'Nội dung'].map(h => <th key={h} className={th}>{h}</th>)}</tr></thead>
          <tbody>{items.map((e, i) => <tr key={i} className={`text-center ${row}`}><td className="w-16 p-1.5">{i + 1}</td><td className="w-24">{ticker}</td><td className="w-32">{dmy(e.date)}</td><td className="px-3 text-left">{e.text}</td></tr>)}</tbody>
        </table>
        {!items.length && <p className="p-3 text-sm">Chưa có sự kiện trong mục này.</p>}
      </div>
      {(cash.length > 0 || stock.length > 0) && (
        <aside className="w-full shrink-0 bg-[#222434] xl:w-80">
          <DividendChart title="Cổ tức bằng tiền (đồng/CP)" data={cash} />
          <DividendChart title="Cổ phiếu cổ tức, thưởng (%)" data={stock} />
        </aside>
      )}
    </div>
  );
}

export function Documents({ ticker }: { ticker: string }) {
  const { data, error } = useSource(ticker, 'docs');
  const [draft, setDraft] = useState({ from: '', to: '' });
  const [query, setQuery] = useState(draft);
  const [page, setPage] = useState(0);
  if (error) return <p>{error}</p>;
  if (data === undefined) return <p>Đang tải…</p>;
  const rows = (records(data) as unknown as RawNews[]).map(r => toEvent(r, ticker))
    .filter(e => /báo cáo tài chính|bctc/i.test(e.title) && (!query.from || e.date >= query.from) && (!query.to || e.date <= query.to));
  const pages = Math.max(1, Math.ceil(rows.length / 15)), at = Math.min(page, pages - 1);
  const nums = [...new Set([0, 1, 2, 3, at, pages - 1])].filter(i => i < pages).sort((a, b) => a - b);
  const pill = 'h-8 min-w-8 rounded-full px-2';
  return (
    <div className="min-h-[60vh] space-y-2">
      <form className="flex flex-wrap items-center gap-4 text-sm" onSubmit={e => { e.preventDefault(); setQuery(draft); setPage(0); }}>
        {([['from', 'Từ ngày'], ['to', 'Đến ngày']] as const).map(([k, name]) => <label key={k} className="font-bold">{name}: <input type="date" value={draft[k]} onChange={e => setDraft({ ...draft, [k]: e.target.value })} className="rounded border border-[#33374a] bg-[#262a3b] px-2 py-1 font-normal [color-scheme:dark]" /></label>)}
        <button className="rounded-full border border-[#a935ff] px-4 py-1 text-[#c77dff]">Tìm kiếm</button>
      </form>
      <table className="w-full text-sm">
        <thead className="bg-[#262a3b] text-left"><tr><th className={`${th} w-72`}>Mã CK</th><th className={th}>Tên tài liệu</th><th className={`${th} w-48 text-center`}>File</th></tr></thead>
        <tbody>{rows.slice(at * 15, at * 15 + 15).map(e => <tr key={e.id} className={row}><td className="p-1.5">{ticker}</td><td>{e.title.replace(`${ticker}: `, '')}</td><td className="text-center"><a href={e.url} target="_blank" rel="noreferrer" aria-label={`Mở ${e.title}`} className="inline-block text-[#8b7cf6]"><FileText size={16} /></a></td></tr>)}</tbody>
      </table>
      <nav className="mx-auto flex w-fit items-center gap-2 rounded-full bg-[#262a3b] px-3 py-1 text-sm">
        <button className={pill} disabled={!at} onClick={() => setPage(at - 1)} aria-label="Trang trước">‹</button>
        {nums.map((n, i) => <span key={n} className="flex gap-2">{i > 0 && n - nums[i - 1] > 1 && <span className={pill}>…</span>}<button onClick={() => setPage(n)} className={`${pill} ${n === at ? 'bg-[#a935ff]' : ''}`}>{n + 1}</button></span>)}
        <button className={pill} disabled={at === pages - 1} onClick={() => setPage(at + 1)} aria-label="Trang sau">›</button>
      </nav>
    </div>
  );
}
