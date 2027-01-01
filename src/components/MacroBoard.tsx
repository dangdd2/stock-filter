'use client';

import { useEffect, useId, useState, type ReactNode } from 'react';
import { Area, AreaChart, Bar, CartesianGrid, Cell, ComposedChart, LabelList, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { Indicator, Source } from '@/lib/macro';

const card = 'rounded-xl border border-slate-700 bg-slate-800 p-4';

const fmt = (v: number) => v.toLocaleString('en-US', { maximumFractionDigits: 2 });
const signed = (v: number) => `${v > 0 ? '+' : ''}${fmt(v)}`;
// Mỗi chỉ tiêu một màu riêng để nhận ra ngay khi cuộn
const COLORS: Record<string, string> = {
  cpi: '#f43f5e', cpiYoy: '#f43f5e', cpiMom: '#ec4899', core: '#fb7185', iip: '#a855f7', retail: '#3b82f6',
  export: '#14b8a6', import: '#06b6d4', balance: '#f59e0b', fdiReg: '#10b981', fdi: '#22c55e', public: '#84cc16',
  newBiz: '#f97316', tourist: '#0ea5e9', fed: '#6366f1', usdvnd: '#eab308', vcbSell: '#eab308', vcbBuy: '#eab308',
  wbGdp: '#d946ef', wbCpi: '#f43f5e', wbLend: '#6366f1', wbCredit: '#06b6d4', wbPop: '#3b82f6', wbLabor: '#14b8a6', wbJobless: '#f97316',
};
const colorOf = (id: string) => COLORS[id] ?? '#38bdf8';
// Chỉ tiêu mà tăng là xấu: đảo màu xanh/đỏ
const BAD_UP = new Set(['cpi', 'cpiYoy', 'cpiMom', 'core', 'import', 'wbCpi', 'wbLend', 'wbJobless']);

const tooltip = {
  contentStyle: { background: 'var(--color-slate-900)', border: '1px solid var(--color-slate-600)', borderRadius: 10, fontSize: 12, boxShadow: '0 8px 24px rgb(0 0 0 / .25)' },
  labelStyle: { color: 'var(--color-slate-100)', fontWeight: 700 },
  itemStyle: { color: 'var(--color-slate-200)', padding: 0 },
};
const axis = { stroke: '#64748b', fontSize: 11, tickLine: false, axisLine: false };
const grid = <CartesianGrid stroke="#64748b" strokeOpacity={0.18} strokeDasharray="3 4" vertical={false} />;

function Delta({ id, label, now, before, unit }: { id: string; label: string; now: number; before?: number; unit: string }) {
  if (before === undefined) return null;
  // Chỉ tiêu %: chênh theo điểm %. Cán cân: chênh tuyệt đối. Còn lại: % thay đổi.
  const text = unit === '%' ? `${signed(now - before)} điểm %`
    : before <= 0 || now < 0 ? `${signed(now - before)} ${unit}` : `${signed((now / before - 1) * 100)}%`;
  const tone = now === before ? 'bg-slate-700 text-slate-300'
    : (now > before) !== BAD_UP.has(id) ? 'bg-emerald-500/15 text-emerald-500' : 'bg-rose-500/15 text-rose-500';
  return <span className={`rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums ${tone}`}>{text} <span className="font-normal opacity-80">{label}</span></span>;
}

function Frame({ id, title, value, unit, children }: { id: string; title: string; value: number; unit: string; children?: ReactNode }) {
  const c = colorOf(id);
  return (
    <figure className="relative min-w-0 space-y-2 overflow-hidden rounded-2xl border bg-slate-800 p-4"
      style={{ borderColor: `${c}55`, backgroundImage: `radial-gradient(120% 70% at 0% 0%, ${c}30, transparent 70%)` }}>
      <figcaption className="inline-block rounded-lg px-2.5 py-1 text-sm font-bold text-white"
        style={{ background: `color-mix(in srgb, ${c} 70%, #000)` }}>{title}</figcaption>
      <p className="text-3xl font-extrabold tabular-nums">{fmt(value)} <span className="text-xs font-normal text-slate-400">{unit}</span></p>
      {children}
    </figure>
  );
}

/** Chỉ tiêu tháng của Cục Thống kê: so năm nay với năm trước theo từng tháng. */
function MonthlyCard({ ind, compact }: { ind: Indicator; compact: boolean }) {
  const uid = useId().replace(/:/g, '');
  const byMonth = new Map(ind.points.map(p => [p.m, p.v]));
  const last = ind.points[ind.points.length - 1];
  const year = Number(last.m.slice(0, 4));
  const month = Number(last.m.slice(5));
  const key = (y: number, m: number) => `${y}-${String(m).padStart(2, '0')}`;
  const flow = ind.unit !== '%'; // số tiền, số lượng: tách được giá trị riêng từng tháng từ luỹ kế
  const value = (y: number, m: number) => {
    const cur = byMonth.get(key(y, m));
    if (!flow || cur === undefined || m === 1) return cur;
    const prev = byMonth.get(key(y, m - 1));
    return prev === undefined ? undefined : Math.round((cur - prev) * 100) / 100;
  };
  // Khung hẹp ở Dashboard: chỉ ghi số ở tháng mới nhất cho đỡ rối
  const data = Array.from({ length: 12 }, (_, i) => {
    const now = value(year, i + 1);
    return { m: `T${i + 1}`, now, before: value(year - 1, i + 1), tag: now !== undefined && (!compact || i === month - 1) ? fmt(now) : '' };
  });
  const c = colorOf(ind.id);
  const barColor = (v?: number) => (ind.id === 'balance' ? ((v ?? 0) < 0 ? '#f43f5e' : '#10b981') : `url(#${uid})`);
  const labels = <LabelList dataKey="tag" position="top" fontSize={10} fontWeight={700} fill="var(--color-slate-200)" />;

  return (
    <Frame id={ind.id} title={ind.label} value={last.v} unit={`${ind.unit}, ${ind.monthly ? `tháng ${month}/${year}` : `luỹ kế ${month} tháng ${year}`}`}>
      <div className="flex flex-wrap gap-1.5">
        <Delta id={ind.id} label="so cùng kỳ" now={last.v} before={byMonth.get(key(year - 1, month))} unit={ind.unit} />
        {!flow && <Delta id={ind.id} label="so tháng trước" now={last.v} before={byMonth.get(key(year, month - 1))} unit={ind.unit} />}
      </div>
      <p className="text-[11px] text-slate-400">
        {flow ? 'Giá trị riêng từng tháng' : ind.monthly ? 'Số từng tháng' : 'Số luỹ kế'} ({ind.unit}). <span style={{ color: c }}>● {year}</span> <span className="text-slate-500">● {year - 1}</span>
      </p>
      <ResponsiveContainer width="100%" height={compact ? 180 : 260}>
        <ComposedChart data={data} margin={{ top: 18, right: 8 }} barGap={2}>
          <defs>
            <linearGradient id={uid} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={c} stopOpacity={1} />
              <stop offset="100%" stopColor={c} stopOpacity={flow ? 0.3 : 0} />
            </linearGradient>
          </defs>
          {grid}
          <XAxis dataKey="m" interval={0} {...axis} />
          <YAxis width={44} domain={flow ? undefined : ['auto', 'auto']} padding={ind.id === 'balance' ? { top: 14, bottom: 14 } : undefined} {...axis} />
          <Tooltip {...tooltip} cursor={{ fill: '#64748b', fillOpacity: 0.12 }} />
          {ind.id === 'balance' && <ReferenceLine y={0} stroke="#64748b" />}
          {flow ? <>
            <Bar dataKey="before" name={String(year - 1)} fill="#64748b" fillOpacity={0.4} radius={[4, 4, 0, 0]} />
            <Bar dataKey="now" name={String(year)} fill={c} radius={[4, 4, 0, 0]}>
              {data.map((d, i) => <Cell key={d.m} fill={barColor(d.now)} />)}
              {labels}
            </Bar>
          </> : <>
            <Area dataKey="now" name={String(year)} type="monotone" stroke={c} strokeWidth={3} fill={`url(#${uid})`} fillOpacity={0.45}
              dot={{ r: 3.5, fill: c, strokeWidth: 0 }} activeDot={{ r: 6 }}>{labels}</Area>
            <Line dataKey="before" name={String(year - 1)} type="monotone" stroke="#94a3b8" strokeWidth={1.5} strokeDasharray="5 4" dot={false} />
          </>}
        </ComposedChart>
      </ResponsiveContainer>
    </Frame>
  );
}

/** FRED (theo ngày đổi lãi suất), tỷ giá và World Bank (theo năm). */
function Card({ ind, compact }: { ind: Indicator; compact: boolean }) {
  const uid = useId().replace(/:/g, '');
  const last = ind.points[ind.points.length - 1];
  const values = ind.points.map(p => p.v);
  const c = colorOf(ind.id);
  const few = ind.points.length <= 20;
  if (ind.points.length === 1) return (
    <Frame id={ind.id} title={ind.label} value={last.v} unit={ind.unit}>
      <p className="text-[11px] text-slate-400">Cập nhật {last.m}</p>
    </Frame>
  );
  return (
    <Frame id={ind.id} title={ind.label} value={last.v} unit={`${ind.unit} (${last.m})`}>
      <Delta id={ind.id} label="so kỳ trước" now={last.v} before={ind.points[ind.points.length - 2]?.v} unit={ind.unit} />
      <p className="text-[11px] text-slate-400">Thấp nhất {fmt(Math.min(...values))}, cao nhất {fmt(Math.max(...values))}</p>
      <ResponsiveContainer width="100%" height={compact ? 160 : 200}>
        <AreaChart data={ind.points} margin={{ top: 18, right: 16 }}>
          <defs>
            <linearGradient id={uid} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={c} stopOpacity={0.55} />
              <stop offset="100%" stopColor={c} stopOpacity={0} />
            </linearGradient>
          </defs>
          {grid}
          <XAxis dataKey="m" {...axis} />
          <YAxis width={44} domain={['auto', 'auto']} {...axis} />
          <Tooltip {...tooltip} />
          <Area dataKey="v" name={ind.label} stroke={c} strokeWidth={2.5} fill={`url(#${uid})`} type={ind.id === 'fed' ? 'stepAfter' : 'monotone'}
            dot={few ? { r: 3.5, fill: c, strokeWidth: 0 } : false} activeDot={{ r: 6 }}>
            {few && !compact && <LabelList dataKey="v" position="top" fontSize={10} fill="var(--color-slate-200)" />}
          </Area>
        </AreaChart>
      </ResponsiveContainer>
    </Frame>
  );
}

export default function MacroBoard({ compact = false }: { compact?: boolean }) {
  const [sources, setSources] = useState<Source[] | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    fetch('/api/macro')
      .then(r => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); })
      .then(setSources)
      .catch(e => setError(e.message));
  }, []);

  if (!sources) return <div className={`${card} text-sm text-slate-400`}>{error ? `Không tải được số liệu vĩ mô: ${error}` : 'Đang tải số liệu vĩ mô…'}</div>;

  return (
    <div className="space-y-5">
      {sources.map(s => (
        <section key={s.id} className="space-y-2">
          <h3 className="border-l-4 border-sky-500 pl-2 text-base font-bold">{s.name} <span className="text-xs font-normal text-slate-400">{s.freq}</span></h3>
          {s.error && <p className="text-xs text-rose-400">Nguồn này đang lỗi: {s.error}</p>}
          <div className={`grid gap-3 ${compact ? 'grid-cols-1' : s.id === 'nso' ? 'lg:grid-cols-2' : 'lg:grid-cols-2 xl:grid-cols-3'}`}>
            {s.indicators.map(i => s.id === 'nso' ? <MonthlyCard key={i.id} ind={i} compact={compact} /> : <Card key={i.id} ind={i} compact={compact} />)}
          </div>
        </section>
      ))}
    </div>
  );
}
