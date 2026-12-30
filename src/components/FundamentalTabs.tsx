'use client';
import { useEffect, useState } from 'react';
import { Bar, BarChart, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { records, useSource } from './FundamentalExtras';

type Obj = Record<string, unknown>;
type Event = { id: string; date: string; title: string; url: string; files?: { url: string }[] };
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

function useJson(url: string) {
  const [state, set] = useState<{ url: string; data?: { article?: Event[]; items?: { kind: string; date: string; detail: string }[] } }>({ url: '' });
  useEffect(() => {
    fetch(url).then(r => r.json()).then(data => set({ url, data })).catch(() => set({ url, data: {} }));
  }, [url]);
  return state.url === url ? state.data : undefined;
}

const GROUPS: Record<string, RegExp> = {
  'Niêm yết': /niêm yết|đăng ký giao dịch/i,
  'Cổ tức, thưởng và phát hành thêm': /cổ tức|phát hành|cổ phiếu thưởng/i,
  'Đại hội cổ đông': /đại hội|đhđcđ|đhcđ/i,
};

export function Events({ ticker }: { ticker: string }) {
  const news = useJson(`/api/events/${ticker}`);
  const marks = useJson(`/api/chart-events/${ticker}`);
  const [group, setGroup] = useState('Niêm yết');
  if (!news) return <p>Đang tải…</p>;
  const items = (news.article ?? []).filter(e => GROUPS[group].test(e.title));
  // cổ tức tiền mặt theo năm, đọc số "… đ" trong chi tiết sự kiện
  const cash = new Map<string, number>();
  for (const m of marks?.items ?? []) {
    const v = m.kind === 'dividend' ? /([\d.]+)\s*(đ|đồng)(?!\p{L})/u.exec(m.detail)?.[1] : undefined;
    if (v) cash.set(m.date.slice(0, 4), (cash.get(m.date.slice(0, 4)) ?? 0) + Number(v.replaceAll('.', '')));
  }
  return (
    <div className="flex flex-col gap-4 xl:flex-row">
      <div className="min-w-0 flex-1">
        <div className="flex gap-4 py-1">{Object.keys(GROUPS).map(g => <button key={g} onClick={() => setGroup(g)} className={g === group ? 'border-b-2 border-[#a935ff]' : ''}>{g}</button>)}</div>
        <table className="w-full text-sm">
          <thead className="bg-[#262a3b]"><tr>{['STT', 'Mã CK', 'Ngày', 'Nội dung'].map(h => <th key={h} className={th}>{h}</th>)}</tr></thead>
          <tbody>{items.map((e, i) => <tr key={e.id} className={`text-center ${row}`}><td className="p-1.5">{i + 1}</td><td>{ticker}</td><td>{e.date}</td><td className="text-left"><a href={e.url} target="_blank" rel="noreferrer">{e.title}</a></td></tr>)}</tbody>
        </table>
      </div>
      <figure className="w-full shrink-0 border border-[#33374a] p-2 xl:w-80">
        <figcaption className="text-sm">Cổ tức bằng tiền (đồng/cổ phiếu)</figcaption>
        <ResponsiveContainer width="100%" height={220}>
          <BarChart data={[...cash].sort().map(([year, v]) => ({ year, v }))}><XAxis dataKey="year" /><YAxis width={40} /><Tooltip contentStyle={{ color: '#0f172a' }} /><Bar dataKey="v" fill="#5b8cff" /></BarChart>
        </ResponsiveContainer>
      </figure>
    </div>
  );
}

export function Documents({ ticker }: { ticker: string }) {
  const { data, error } = useSource(ticker, 'docs');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  if (error) return <p>{error}</p>;
  if (data === undefined) return <p>Đang tải…</p>;
  const rows = records(data).filter(r => {
    const d = String(r.newsDate);
    return /báo cáo tài chính|bctc/i.test(String(r.newsTitle)) && (!from || d >= from) && (!to || d <= to);
  });
  return (
    <div className="space-y-2">
      <div className="flex gap-4">{([['Từ ngày', from, setFrom], ['Đến ngày', to, setTo]] as const).map(([name, v, set]) => <label key={name}>{name}: <input type="date" value={v} onChange={e => set(e.target.value)} className="bg-[#2f3342] px-2 py-1" /></label>)}</div>
      <table className="w-full text-sm">
        <thead className="bg-[#262a3b] text-left"><tr>{['Mã CK', 'Tên tài liệu', 'File'].map(h => <th key={h} className={th}>{h}</th>)}</tr></thead>
        <tbody>{rows.map((r, i) => <tr key={i} className={row}><td className="p-1.5">{ticker}</td><td>{String(r.newsTitle)}</td><td><a target="_blank" rel="noreferrer" href={`https://dstock.vndirect.com.vn/tin-tuc/${ticker}/${r.newsId}`}>📄</a></td></tr>)}</tbody>
      </table>
    </div>
  );
}
