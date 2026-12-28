"use client";

import { useEffect, useState } from 'react';
import { Area, AreaChart, CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { tone } from '@/lib/treemap';
import ForeignPanel from '@/components/dashboard/ForeignPanel';
import ImpactChart from '@/components/dashboard/ImpactChart';
import type { StockIndicatorResult } from '@/types';

type Bar = { t: number; c: number; v: number };
export type IndexIntraday = { name: string; date: number; ref: number; today: Bar[]; prev: Bar[] };

const num = (n: number, d = 2) => n.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
const clock = (t: number) => `${String(Math.floor(t / 3600)).padStart(2, '0')}:${String(Math.floor(t / 60) % 60).padStart(2, '0')}`;
const million = (v: number) => `${num(v / 1e6, 0)}tr`;
const tipStyle = { background: '#0f172a', border: '1px solid #334155', borderRadius: 8, fontSize: 12, color: '#f1f5f9' };

/** Khối lượng cộng dồn theo phút của hai phiên, ghép theo giờ. */
function cumulative(today: Bar[], prev: Bar[]) {
  const times = [...new Set([...today, ...prev].map(b => b.t))].sort((a, b) => a - b);
  const last = today[today.length - 1]?.t ?? 0;
  const upTo = (bars: Bar[], t: number) => bars.reduce((s, b) => (b.t <= t ? s + b.v : s), 0);
  return times.map(t => ({ t, today: t <= last ? upTo(today, t) : null, prev: upTo(prev, t) }));
}

export default function IndexPanel({ data, onTickerClick, children }: { data: StockIndicatorResult[]; onTickerClick: (t: string) => void; children?: React.ReactNode }) {
  const [indices, setIndices] = useState<IndexIntraday[]>([]);
  const [failed, setFailed] = useState(false);
  const [active, setActive] = useState('VNINDEX');

  useEffect(() => {
    let alive = true;
    const load = () => fetch('/api/index-intraday')
      .then(r => (r.ok ? r.json() : Promise.reject(r.status)))
      .then(j => { if (alive) { setIndices(j.indices); setFailed(false); } })
      .catch(() => { if (alive) setFailed(true); });
    load();
    const id = setInterval(() => { if (!document.hidden) load(); }, 60_000);
    return () => { alive = false; clearInterval(id); };
  }, []);

  const vn = indices.find(i => i.name === 'VNINDEX');
  const cur = indices.find(i => i.name === active) ?? indices[0];
  if (!cur) return (
    <>
    <section className="bg-slate-800 border border-slate-700 rounded-xl p-3 text-sm text-slate-400" role="status">
      {failed ? 'Không lấy được chỉ số. Hệ thống sẽ thử lại sau 1 phút.' : 'Đang tải chỉ số...'}
    </section>
    {children}
    </>
  );
  const last = cur.today[cur.today.length - 1].c;
  const color = tone(last - cur.ref);
  const day = new Date(cur.date * 1000).toLocaleDateString('vi-VN', { timeZone: 'UTC' });

  return (
    <>
    <section className="bg-slate-800 border border-slate-700 rounded-xl p-3 space-y-2">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {indices.map(i => {
          const close = i.today[i.today.length - 1].c, diff = close - i.ref;
          return (
            <button key={i.name} aria-pressed={i.name === cur.name} onClick={() => setActive(i.name)}
              className={`rounded-lg border p-2 text-center ${i.name === cur.name ? 'border-violet-500 bg-violet-500/15' : 'border-slate-700'}`}>
              <span className="block text-xs font-bold">{i.name}</span>
              <span className="block text-lg font-bold tabular-nums" style={{ color: tone(diff) }}>{num(close)}</span>
              <span className="block text-xs tabular-nums" style={{ color: tone(diff) }}>{diff > 0 ? '+' : ''}{num(diff)} ({num(diff / i.ref * 100)}%)</span>
            </button>
          );
        })}
      </div>
      <p className="text-xs text-slate-400">Phiên {day}, tham chiếu {num(cur.ref)}{failed && '. Chưa cập nhật được, đang hiện số cũ.'}</p>
      <div className="h-44">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={cur.today} margin={{ top: 4, right: 0, bottom: 0, left: 0 }}>
            <CartesianGrid stroke="#33415555" vertical={false} />
            <XAxis dataKey="t" tickFormatter={clock} minTickGap={40} tick={{ fontSize: 11 }} />
            <YAxis orientation="right" width={52} domain={[(min: number) => Math.floor(Math.min(min, cur.ref) - 1), (max: number) => Math.ceil(Math.max(max, cur.ref) + 1)]} tick={{ fontSize: 11 }} />
            <Tooltip contentStyle={tipStyle} labelFormatter={t => clock(Number(t))} formatter={v => [num(Number(v)), cur.name]} />
            <ReferenceLine y={cur.ref} stroke="#ffa53a" strokeDasharray="4 3" />
            <Area dataKey="c" stroke={color} fill={color} fillOpacity={0.15} strokeWidth={1.5} dot={false} isAnimationActive={false} />
          </AreaChart>
        </ResponsiveContainer>
      </div>
      <p className="text-xs text-slate-400">Khối lượng luỹ kế: <span className="text-emerald-400">phiên này</span> và <span className="text-amber-400">phiên trước</span></p>
      <div className="h-28">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={cumulative(cur.today, cur.prev)} margin={{ top: 4, right: 0, bottom: 0, left: 0 }}>
            <XAxis dataKey="t" tickFormatter={clock} minTickGap={40} tick={{ fontSize: 11 }} />
            <YAxis orientation="right" width={52} tickFormatter={million} tick={{ fontSize: 11 }} />
            <Tooltip contentStyle={tipStyle} labelFormatter={t => clock(Number(t))} formatter={(v, key) => [num(Number(v), 0), key === 'today' ? 'Phiên này' : 'Phiên trước']} />
            <Line dataKey="prev" stroke="#ffa53a" dot={false} isAnimationActive={false} />
            <Line dataKey="today" stroke="#19c964" strokeWidth={2} dot={false} isAnimationActive={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </section>
    {children}
    <section className="bg-slate-800 border border-slate-700 rounded-xl p-3 space-y-2">
      {vn && <ImpactChart data={data} ref_={vn.ref} />}
      <ForeignPanel onTickerClick={onTickerClick} />
    </section>
    </>
  );
}
