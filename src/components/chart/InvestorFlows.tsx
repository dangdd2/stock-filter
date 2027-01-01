'use client';

import { useState } from 'react';
import { Bar, BarChart, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { records, useSource } from '@/components/FundamentalExtras';

type Obj = Record<string, unknown>;
type Day = { date: string; buy: number; sell: number; bv: number; sv: number }; // khối lượng: CP, giá trị: đồng

const pick = (r: Obj, ...keys: string[]) => { const k = keys.find(k => typeof r[k] === 'number'); return k ? (r[k] as number) : 0; };
const label = (v: unknown) => {
  const s = String(v ?? ''), net = /\/Date\((\d+)/.exec(s);
  return net ? new Date(Number(net[1])).toLocaleDateString('en-GB', { timeZone: 'Asia/Ho_Chi_Minh' }) : s.slice(0, 10);
};
const n = (v: number, d = 0) => v.toLocaleString('en-US', { maximumFractionDigits: d });
const color = (v: number) => (v < 0 ? '#f43f5e' : '#10b981');

function Section({ symbol, tab, title }: { symbol: string; tab: 'foreign' | 'prop'; title: string }) {
  const { data, error } = useSource(symbol, tab);
  const [span, setSpan] = useState<1 | 20>(1);
  const head = <h3 className="text-center text-sm font-bold">{title}</h3>;
  if (error || data === undefined) return <div>{head}<p className="py-4 text-center text-sm text-slate-400">{error ? 'Không tải được dữ liệu.' : 'Đang tải...'}</p></div>;
  // nguồn trả phiên mới nhất trước
  const days: Day[] = records(data).slice(0, 20).map(r => ({
    date: label(r.Ngay ?? r.Date),
    buy: pick(r, 'KLMua', 'KLcpMua'), sell: pick(r, 'KLBan', 'KlcpBan', 'KLcpBan'),
    bv: pick(r, 'GtMua', 'GTMua'), sv: pick(r, 'GtBan', 'GTBan'),
  }));
  if (!days.length) return <div>{head}<p className="py-4 text-center text-sm text-slate-400">Nguồn chưa có dữ liệu cho {symbol}.</p></div>;
  const sum = days.slice(0, span).reduce((a, d) => ({ buy: a.buy + d.buy, sell: a.sell + d.sell, bv: a.bv + d.bv, sv: a.sv + d.sv }), { buy: 0, sell: 0, bv: 0, sv: 0 });
  const ty = (v: number) => `${n(v / 1e9, 2)} tỷ`;
  const rows = [
    [['KL Mua', n(sum.buy), 1], ['KL Bán', n(sum.sell), -1], ['KL Mua ròng', n(sum.buy - sum.sell), sum.buy - sum.sell]],
    [['GT Mua', ty(sum.bv), 1], ['GT Bán', ty(sum.sv), -1], ['GT Mua ròng', ty(sum.bv - sum.sv), sum.bv - sum.sv]],
  ] as const;
  const chart = days.slice().reverse().map(d => ({ date: d.date.slice(0, 5), net: Number(((d.bv - d.sv) / 1e9).toFixed(2)) }));
  return (
    <div className="space-y-2">
      {head}
      <p className="text-center text-xs text-slate-400">{span === 1 ? `Ngày ${days[0].date}` : `${days.length} phiên đến ${days[0].date}`}</p>
      {rows.map((row, i) => <div key={i} className="grid grid-cols-3 text-xs tabular-nums">
        {row.map(([k, v, sign]) => <p key={k}><span className="block bg-slate-700/40 px-1 py-1">{k}</span><b className="block px-1 py-1.5" style={{ color: color(sign) }}>{v}</b></p>)}
      </div>)}
      <div className="flex justify-end gap-1">
        {([1, 20] as const).map(v => <button key={v} onClick={() => setSpan(v)} aria-pressed={span === v} className={`rounded px-2 py-1 text-xs font-bold ${span === v ? 'bg-slate-700 text-violet-300' : 'bg-slate-900/50'}`}>{v} Ngày</button>)}
      </div>
      <p className="text-center text-xs font-bold">Mua ròng {days.length} phiên (tỷ đồng)</p>
      <ResponsiveContainer width="100%" height={180}>
        <BarChart data={chart}>
          <XAxis dataKey="date" fontSize={10} />
          <YAxis orientation="right" fontSize={10} width={36} />
          <Tooltip cursor={{ fill: '#ffffff10' }} contentStyle={{ background: '#1e293b', border: 'none', fontSize: 12 }} />
          <Bar dataKey="net" name="Mua ròng" isAnimationActive={false}>{chart.map((d, i) => <Cell key={i} fill={color(d.net)} />)}</Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export default function InvestorFlows({ symbol, live }: { symbol: string; live: { buy: number; sell: number } | null }) {
  return (
    <div className="space-y-4 pb-16">
      <Section symbol={symbol} tab="foreign" title="Giao dịch nước ngoài" />
      {live && <p className="text-center text-xs text-slate-400">Bảng giá hiện tại: NN mua {n(live.buy)} CP, bán {n(live.sell)} CP</p>}
      <Section symbol={symbol} tab="prop" title="Giao dịch tự doanh" />
    </div>
  );
}
