"use client";

import { useEffect, useState } from 'react';
import { Area, Bar as Column, CartesianGrid, ComposedChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { tone } from '@/lib/treemap';
import { useJson } from '@/components/dashboard/useJson';
import type { Breadth } from '@/app/api/index-breadth/route';
import ForeignPanel, { TICKS, x } from '@/components/dashboard/ForeignPanel';
import ImpactChart from '@/components/dashboard/ImpactChart';
import type { StockIndicatorResult } from '@/types';

type Bar = { t: number; c: number; v: number };
export type IndexIntraday = { name: string; date: number; ref: number; today: Bar[]; prev: Bar[] };

const num = (n: number, d = 2) => n.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
const clock = (t: number) => `${String(Math.floor(t / 3600)).padStart(2, '0')}:${String(Math.floor(t / 60) % 60).padStart(2, '0')}`;
const million = (v: number) => `${num(v / 1e6, 0)}tr`;
const GREEN = '#19c964', RED = '#f0384a', ORANGE = '#ffa53a';
const AXIS = { fontSize: 11, fill: '#a8a3c7' };
const BADGE: Record<string, [string, string]> = { VNINDEX: ['VN', '#6d28d9'], VN30: ['30', '#dc2626'], HNXINDEX: ['HN', '#0284c7'], UPCOM: ['UP', '#e11d48'] };
const xAxis = (
  <XAxis dataKey="x" type="number" domain={[x(32400), x(54000)]} ticks={TICKS.map(([t]) => x(t))} interval="preserveStartEnd"
    tickFormatter={v => TICKS.find(([t]) => x(t) === v)?.[1] ?? ''} tick={AXIS} axisLine={false} tickLine={false} />
);
const cursor = { stroke: '#a8a3c7', strokeDasharray: '4 4' };

function Card({ time, children }: { time: number; children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-white/10 bg-[#1e1b33]/95 px-3 py-2 text-[13px] font-bold tabular-nums text-white shadow-xl">
      {children}
      <p className="font-normal text-[#a8a3c7]">{clock(time)}</p>
    </div>
  );
}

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

  const boards = useJson<Record<string, Breadth>>('/api/index-breadth').data;
  const vn = indices.find(i => i.name === 'VNINDEX');
  // HNX đã chuyển sang HOSE nên header chỉ còn 3 chỉ số
  const shown = indices.filter(i => i.name !== 'HNXINDEX');
  const cur = shown.find(i => i.name === active) ?? shown[0];
  if (!cur) return (
    <div className="thin-scroll min-h-0 flex-1 space-y-3 overflow-y-auto pr-1.5">
    <section className="bg-slate-800 border border-slate-700 rounded-xl p-3 text-sm text-slate-400" role="status">
      {failed ? 'Không lấy được chỉ số. Hệ thống sẽ thử lại sau 1 phút.' : 'Đang tải chỉ số...'}
    </section>
    {children}
    </div>
  );
  const closes = cur.today.map(b => b.c);
  const high = Math.max(...closes), low = Math.min(...closes);
  // vị trí đường tham chiếu trong khung tô màu (0 = đỉnh): trên xanh, dưới đỏ
  const split = (top: number, bottom: number) => (top === bottom ? (top >= cur.ref ? 1 : 0) : Math.min(1, Math.max(0, (top - cur.ref) / (top - bottom))));
  const stops = (at: number, strong: number, faint: number) => (
    <>
      <stop offset="0" stopColor={GREEN} stopOpacity={strong} />
      <stop offset={at} stopColor={GREEN} stopOpacity={faint} />
      <stop offset={at} stopColor={RED} stopOpacity={faint} />
      <stop offset="1" stopColor={RED} stopOpacity={strong} />
    </>
  );
  const rows = cur.today.map(b => ({ x: x(b.t), t: b.t, c: b.c, v: b.v }));
  const totals = cumulative(cur.today, cur.prev).map(r => ({ ...r, x: x(r.t) }));
  const volume = cur.today.reduce((sum, b) => sum + b.v, 0);
  const maxVolume = Math.max(1, ...cur.today.map(b => b.v));
  // không lấy được bảng giá thì VN-Index tạm tính trên các mã app đang theo dõi
  const moves = data.filter(d => !d.error && d.price > 0 && d.volume > 0 && d.changePct != null);
  const breadthOf = (name: string) => {
    const b = boards?.[name];
    if (b) return [b.up, b.flat, b.down];
    if (name !== 'VNINDEX' || !moves.length) return null;
    return [moves.filter(d => d.changePct! > 0).length, moves.filter(d => d.changePct === 0).length, moves.filter(d => d.changePct! < 0).length];
  };
  const breadth = breadthOf(cur.name);
  const board = boards?.[cur.name];
  const day = new Date(cur.date * 1000).toLocaleDateString('vi-VN', { timeZone: 'UTC' });
  const box = 'rounded-lg bg-[#130c2e] py-1';

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
    <header className="shrink-0 space-y-2">
      <div className="grid grid-cols-3 gap-2">
        {shown.map(i => {
          const close = i.today[i.today.length - 1].c, diff = close - i.ref;
          const [mark, markColor] = BADGE[i.name] ?? [i.name.slice(0, 2), '#475569'];
          const parts = breadthOf(i.name);
          return (
            <button key={i.name} aria-pressed={i.name === cur.name} onClick={() => setActive(i.name)}
              className={`overflow-hidden rounded-md border text-center transition-colors ${i.name === cur.name ? 'border-violet-600 bg-violet-600/25' : 'border-transparent bg-slate-700/50 hover:bg-slate-700'}`}>
              <span className="block px-1 py-2">
                <span className="flex items-center justify-center gap-1.5 text-sm font-bold">
                  <span aria-hidden className="flex h-4 w-4 items-center justify-center rounded-full text-[8px] text-white" style={{ background: markColor }}>{mark}</span>{i.name}
                </span>
                <span className="mt-0.5 block text-xl font-bold tabular-nums" style={{ color: tone(diff) }}>{num(close)}</span>
                <span className="block text-xs tabular-nums" style={{ color: tone(diff) }}>{diff > 0 ? '+' : ''}{num(diff)} ({diff > 0 ? '+' : ''}{num(diff / i.ref * 100)}%)</span>
              </span>
              {/* thanh tăng / đứng / giảm, các đoạn cắt chéo */}
              <span className="flex h-1.5 gap-0.5">
                {parts
                  ? parts.map((n, j) => <span key={j} className="-skew-x-[30deg]" style={{ flexGrow: n, background: [GREEN, ORANGE, RED][j] }} />)
                  : <span className="flex-1" style={{ background: tone(diff) }} />}
              </span>
            </button>
          );
        })}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-700 px-1 pb-2 tabular-nums">
        <span className="flex gap-3 font-bold" title={board ? 'Toàn rổ chỉ số' : breadth ? `Tính trên ${moves.length} mã đang theo dõi` : undefined}>
          {breadth?.map((n, j) => <span key={j} style={{ color: [GREEN, ORANGE, RED][j] }}>{['↑', '■', '↓'][j]} {n}</span>)}
        </span>
        <span className="flex gap-3 text-xs text-slate-400">
          <span>KL <b className="text-base text-slate-100">{num(board?.volume ?? volume, 0)}</b> CP</span>
          {board && <span>GT <b className="text-base text-slate-100">{num(board.value)}</b> Tỷ</span>}
        </span>
      </div>
    </header>
    <div key={cur.name} className="thin-scroll min-h-0 flex-1 space-y-3 overflow-y-auto pr-1">
    <section className="bg-slate-800 border border-slate-700 rounded-xl p-3 space-y-2">
      <p className="text-xs text-slate-400">Phiên {day}, tham chiếu {num(cur.ref)}{failed && '. Chưa cập nhật được, đang hiện số cũ.'}</p>
      <div className={`${box} h-64`}>
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={rows} margin={{ top: 8, right: 0, bottom: 0, left: 6 }}>
            <defs>
              <linearGradient id="index-line" x1="0" y1="0" x2="0" y2="1">{stops(split(high, low), 1, 1)}</linearGradient>
              <linearGradient id="index-fill" x1="0" y1="0" x2="0" y2="1">{stops(split(Math.max(high, cur.ref), Math.min(low, cur.ref)), 0.4, 0.04)}</linearGradient>
            </defs>
            <CartesianGrid stroke="#ffffff14" strokeDasharray="4 4" vertical={false} />
            {xAxis}
            <YAxis yAxisId="price" orientation="right" width={48} domain={[(min: number) => Math.floor(Math.min(min, cur.ref) - 1), (max: number) => Math.ceil(Math.max(max, cur.ref) + 1)]} tick={AXIS} axisLine={false} tickLine={false} />
            <YAxis yAxisId="volume" hide domain={[0, maxVolume * 6]} />
            <Tooltip cursor={cursor} content={({ active, payload }) => {
              const b = payload?.[0]?.payload as (typeof rows)[number] | undefined;
              if (!active || !b) return null;
              const diff = b.c - cur.ref;
              return (
                <Card time={b.t}>
                  <p className="text-base" style={{ color: tone(diff) }}>{num(b.c)}</p>
                  <p style={{ color: tone(diff) }}>{diff > 0 ? '+' : ''}{num(diff)} ({num(diff / cur.ref * 100)}%)</p>
                  <p style={{ color: ORANGE }}>TC: {num(cur.ref)}</p>
                  <p>KL: {num(b.v, 0)} CP</p>
                </Card>
              );
            }} />
            <Column yAxisId="volume" dataKey="v" fill={ORANGE} fillOpacity={0.6} isAnimationActive={false} />
            <ReferenceLine yAxisId="price" y={cur.ref} stroke={ORANGE} strokeDasharray="4 3" />
            <Area yAxisId="price" dataKey="c" baseValue={cur.ref} stroke="url(#index-line)" fill="url(#index-fill)" strokeWidth={1.8} dot={false} activeDot={{ r: 4, stroke: '#fff', strokeWidth: 2, fill: tone(closes[closes.length - 1] - cur.ref) }} isAnimationActive={false} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <p className="text-xs text-slate-400">Khối lượng luỹ kế: <span className="text-emerald-400">hôm nay</span> và <span className="text-amber-400">phiên trước</span></p>
      <div className={`${box} h-44`}>
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={totals} margin={{ top: 8, right: 0, bottom: 0, left: 6 }}>
            <CartesianGrid stroke="#ffffff14" strokeDasharray="4 4" vertical={false} />
            {xAxis}
            <YAxis orientation="right" width={48} tickFormatter={million} tick={AXIS} axisLine={false} tickLine={false} />
            <Tooltip cursor={cursor} content={({ active, payload }) => {
              const r = payload?.[0]?.payload as (typeof totals)[number] | undefined;
              if (!active || !r) return null;
              return (
                <Card time={r.t}>
                  {r.today != null && <p style={{ color: GREEN }}>KLGD hôm nay: {num(r.today, 0)} CP</p>}
                  <p style={{ color: ORANGE }}>KLGD phiên trước: {num(r.prev, 0)} CP</p>
                </Card>
              );
            }} />
            <Area dataKey="prev" stroke={ORANGE} fill={ORANGE} fillOpacity={0.15} dot={false} isAnimationActive={false} />
            <Area dataKey="today" stroke={GREEN} fill={GREEN} fillOpacity={0.15} strokeWidth={2} dot={false} isAnimationActive={false} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </section>
    {children}
    <section className="bg-slate-800 border border-slate-700 rounded-xl p-3 space-y-2">
      {vn && <ImpactChart data={data} ref_={vn.ref} />}
      <ForeignPanel onTickerClick={onTickerClick} />
    </section>
    </div>
    </div>
  );
}
