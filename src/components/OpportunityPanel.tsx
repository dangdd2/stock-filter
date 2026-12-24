"use client";

import { useEffect, useMemo, useState } from 'react';
import { findOpportunities, SETUPS, STATUSES, type Opportunity, type SetupType, type Status } from '@/lib/opportunities';
import SetupIcon from '@/components/SetupIcon';
import type { StockIndicatorResult } from '@/types';

const KEY = 'opportunity-follow';
const k = (v: number) => (v / 1000).toFixed(2);
const sign = (v: number) => `${v > 0 ? '+' : ''}${v.toFixed(1)}%`;
const BADGE: Record<Status, string> = {
  forming: 'bg-blue-500/15 text-blue-400', near: 'bg-amber-500/15 text-amber-400', fired: 'bg-emerald-500/15 text-emerald-400',
  retest: 'bg-violet-500/15 text-violet-400', ran: 'bg-rose-500/15 text-rose-400',
};
const chip = (on: boolean) => `px-3 py-1.5 rounded-lg border text-xs font-semibold ${on ? 'border-violet-500 bg-violet-500/15 text-violet-300' : 'border-slate-700 text-slate-300 hover:bg-slate-800'}`;

function Chart({ o }: { o: Opportunity }) {
  const c = o.item.closes6m!;
  const all = [...c, o.entry, o.stop, o.target];
  const min = Math.min(...all), max = Math.max(...all);
  const x = (i: number) => (i / (c.length - 1)) * 330;
  const y = (v: number) => 10 + (1 - (v - min) / (max - min || 1)) * 200;
  const line = (pts: [number, number][]) => pts.map(([i, v]) => `${x(i)},${y(v)}`).join(' ');
  const ma = (n: number) => line(c.slice(n - 1).map((_, i) => [i + n - 1, c.slice(i, i + n).reduce((a, b) => a + b, 0) / n]));
  return (
    <svg viewBox="0 0 380 220" className="w-full">
      <rect x="250" y={y(o.target)} width="80" height={y(o.entry) - y(o.target)} fill="#10b98118" />
      <rect x="250" y={y(o.entry)} width="80" height={y(o.stop) - y(o.entry)} fill="#f43f5e18" />
      {([[o.target, '#10b981'], [o.entry, '#eab308'], [o.stop, '#f43f5e']] as const).map(([v, color]) => (
        <g key={color}><line x1="0" x2="330" y1={y(v)} y2={y(v)} stroke={color} strokeDasharray="3 3" />
          <text x="336" y={y(v) + 4} fontSize="11" fill={color}>{k(v)}</text></g>
      ))}
      {[[10, '#f87171'], [20, '#4ade80'], [50, '#94a3b8']].map(([n, color]) => <polyline key={n} points={ma(n as number)} fill="none" stroke={color as string} opacity="0.6" />)}
      <polyline points={line(c.map((v, i) => [i, v]))} fill="none" stroke="#60a5fa" strokeWidth="1.8" />
      {o.points.map(p => <circle key={p.type + p.index} cx={x(p.index)} cy={y(p.price)} r="3.5" fill="#60a5fa" />)}
    </svg>
  );
}

export default function OpportunityPanel({ data, onTickerClick }: { data: StockIndicatorResult[]; onTickerClick: (t: string) => void }) {
  const [query, setQuery] = useState('');
  const [setup, setSetup] = useState<SetupType | null>(null);
  const [status, setStatus] = useState<Status | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [follow, setFollow] = useState<string[]>([]);

  // eslint-disable-next-line react-hooks/set-state-in-effect -- đọc localStorage sau khi mount
  useEffect(() => { try { setFollow(JSON.parse(localStorage.getItem(KEY) ?? '[]')); } catch {} }, []);
  const toggle = (t: string) => {
    const next = follow.includes(t) ? follow.filter(x => x !== t) : [...follow, t];
    setFollow(next);
    try { localStorage.setItem(KEY, JSON.stringify(next)); } catch {}
  };

  const all = useMemo(() => findOpportunities(data), [data]);
  const base = all.filter(o => o.ticker.includes(query.trim().toUpperCase()));
  const bySetup = base.filter(o => !setup || o.type === setup);
  const rows = bySetup.filter(o => !status || o.status === status).sort((a, b) => b.gainPct - a.gainPct);
  const id = (o: Opportunity) => o.ticker + o.type;
  const cur = rows.find(o => id(o) === selected) ?? rows[0];
  const followBtn = (t: string) => (
    <button onClick={e => { e.stopPropagation(); toggle(t); }} className={chip(follow.includes(t))}>{follow.includes(t) ? '● Đang theo dõi' : 'Theo dõi'}</button>
  );

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Tìm mã..." className="bg-slate-800 border border-slate-700 rounded-lg px-3 py-1.5 text-xs w-40" />
        <button onClick={() => setSetup(null)} className={chip(!setup)}>Tất cả thiết lập {base.length}</button>
        {(Object.keys(SETUPS) as SetupType[]).map(t => (
          <button key={t} onClick={() => setSetup(t)} className={`${chip(setup === t)} flex items-center gap-1.5`}><SetupIcon type={t} />{SETUPS[t]} {base.filter(o => o.type === t).length}</button>
        ))}
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-2">
        {([null, ...Object.keys(STATUSES)] as (Status | null)[]).map(s => {
          const list = bySetup.filter(o => !s || o.status === s);
          const fresh = list.filter(o => o.isNew).length;
          return (
            <button key={s ?? 'all'} onClick={() => setStatus(s)} className={`flex items-center justify-between text-left rounded-xl border p-3 ${status === s ? 'border-slate-300 bg-slate-800' : 'border-slate-700'}`}>
              <span><span className="block text-sm font-bold">{s ? STATUSES[s] : 'Tất cả trạng thái'}</span>
                <span className="text-xs text-slate-500">{fresh ? `${fresh} mã mới` : 'không có mã mới'}</span></span>
              <span className={`text-xl font-bold rounded-lg px-2.5 py-1 ${s ? BADGE[s] : 'bg-slate-700'}`}>{list.length}</span>
            </button>
          );
        })}
      </div>

      <div className="grid xl:grid-cols-[1fr_400px] gap-3 items-start">
        <div className="overflow-x-auto rounded-xl border border-slate-700">
          <table className="w-full text-sm whitespace-nowrap">
            <thead className="text-xs text-slate-400"><tr>
              {['Mã CK', 'Thiết lập', 'Trạng thái', 'Giá hiện tại', 'Điểm kích hoạt', 'Lỗ/Lãi tiềm năng', 'Tỷ lệ R:R', 'Lợi nhuận còn lại', 'Theo dõi'].map(t => <th key={t} className="px-3 py-2 text-left">{t}</th>)}
            </tr></thead>
            <tbody>
              {rows.map(o => (
                <tr key={id(o)} onClick={() => setSelected(id(o))} className={`border-t border-slate-800 cursor-pointer ${cur && id(cur) === id(o) ? 'bg-slate-800' : 'hover:bg-slate-800/50'}`}>
                  <td className="px-3 py-2 font-bold">{o.ticker}</td>
                  <td className="px-3"><span className="flex items-center gap-2 font-medium"><SetupIcon type={o.type} />{SETUPS[o.type]}</span></td>
                  <td className="px-3"><span className={`text-xs px-2 py-1 rounded ${BADGE[o.status]}`}>{STATUSES[o.status]}</span></td>
                  <td className="px-3">{k(o.item.price)}<span className={`block text-xs ${(o.item.changePct ?? 0) < 0 ? 'text-rose-400' : 'text-emerald-400'}`}>{sign(o.item.changePct ?? 0)}</span></td>
                  <td className="px-3 text-amber-400 font-semibold">{k(o.entry)}</td>
                  <td className="px-3"><span className="text-rose-400">{sign(o.lossPct)}</span> / <span className="text-emerald-400">{sign(o.gainPct)}</span></td>
                  <td className="px-3">1 : {o.rr.toFixed(1)}</td>
                  <td className="px-3 text-emerald-400">{sign(o.remainPct)}</td>
                  <td className="px-3">{followBtn(o.ticker)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!rows.length && <p className="p-6 text-center text-sm text-slate-500">{data.length ? 'Không có mã nào khớp. Thử bỏ bớt bộ lọc.' : 'Đang chờ dữ liệu cả rổ...'}</p>}
        </div>

        {cur && (
          <aside className="rounded-xl border border-slate-700 p-3 space-y-3 xl:sticky xl:top-3">
            <div className="flex items-center justify-between">
              <button onClick={() => onTickerClick(cur.ticker)} className="text-lg font-bold hover:underline">{cur.ticker} ↗</button>
              {followBtn(cur.ticker)}
            </div>
            <p className="flex items-center gap-2 text-sm"><SetupIcon type={cur.type} />{SETUPS[cur.type]}</p>
            <Chart o={cur} />
            <h3 className="font-bold text-sm">Kế hoạch giao dịch</h3>
            <dl className="grid grid-cols-[1fr_auto] gap-y-1 text-sm">
              <dt>Điểm mua</dt><dd className="text-amber-400">{k(cur.entry)}</dd>
              <dt>Điểm cắt lỗ (huỷ mẫu hình)</dt><dd className="text-rose-400">{k(cur.stop)} ({sign(cur.lossPct)})</dd>
              <dt>Điểm chốt lời</dt><dd className="text-emerald-400">{k(cur.target)} ({sign(cur.gainPct)})</dd>
            </dl>
          </aside>
        )}
      </div>
    </div>
  );
}
