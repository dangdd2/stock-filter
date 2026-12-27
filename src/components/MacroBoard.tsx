'use client';

import { useEffect, useState } from 'react';
import { Bar, CartesianGrid, ComposedChart, LabelList, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { Indicator, Source } from '@/lib/macro';

const card = 'rounded-xl border border-slate-700 bg-slate-800 p-4';

const fmt = (v: number) => v.toLocaleString('en-US', { maximumFractionDigits: 2 });
const signed = (v: number) => `${v > 0 ? '+' : ''}${fmt(v)}`;
const tooltip = { background: '#0f172a', border: '1px solid #334155', borderRadius: 8, fontSize: 12, color: '#f1f5f9' };
const axis = { stroke: '#64748b', fontSize: 11, tickLine: false };

function Delta({ label, now, before, unit }: { label: string; now: number; before?: number; unit: string }) {
  if (before === undefined) return null;
  // Chỉ tiêu %: chênh theo điểm %. Cán cân: chênh tuyệt đối. Còn lại: % thay đổi.
  const text = unit === '%' ? `${signed(now - before)} điểm %`
    : before <= 0 ? `${signed(now - before)} ${unit}` : `${signed((now / before - 1) * 100)}%`;
  return <span className="text-xs text-slate-400">{label} <b className="tabular-nums text-slate-200">{text}</b></span>;
}

/** Chỉ tiêu tháng của Cục Thống kê: so năm nay với năm trước theo từng tháng. */
function MonthlyCard({ ind, height = 260 }: { ind: Indicator; height?: number }) {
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
  const data = Array.from({ length: 12 }, (_, i) => ({ m: `T${i + 1}`, now: value(year, i + 1), before: value(year - 1, i + 1) }));
  const Mark = flow ? Bar : Line;

  return (
    <figure className={`${card} space-y-2`}>
      <figcaption className="text-sm text-slate-300">{ind.label}</figcaption>
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <p className="text-2xl font-bold tabular-nums">
          {fmt(last.v)} <span className="text-xs font-normal text-slate-400">{ind.unit}, {ind.monthly ? `tháng ${month}/${year}` : `luỹ kế ${month} tháng ${year}`}</span>
        </p>
        <Delta label="So cùng kỳ" now={last.v} before={byMonth.get(key(year - 1, month))} unit={ind.unit} />
        {!flow && <Delta label="So tháng trước" now={last.v} before={byMonth.get(key(year, month - 1))} unit={ind.unit} />}
      </div>
      <p className="text-[11px] text-slate-500">
        {flow ? 'Cột: giá trị riêng từng tháng' : ind.monthly ? 'Đường: số từng tháng' : 'Đường: số luỹ kế'} ({ind.unit}). <span className="text-sky-400">● {year}</span> <span className="text-slate-400">● {year - 1}</span>
      </p>
      <ResponsiveContainer width="100%" height={height}>
        <ComposedChart data={data} margin={{ top: 18, right: 8 }}>
          <CartesianGrid stroke="#64748b" strokeOpacity={0.2} vertical={false} />
          <XAxis dataKey="m" interval={0} {...axis} />
          <YAxis width={44} domain={flow ? undefined : ['auto', 'auto']} {...axis} />
          <Tooltip contentStyle={tooltip} />
          <Mark dataKey="before" name={String(year - 1)} fill="#64748b" stroke="#64748b" {...(flow ? {} : { strokeDasharray: '5 4' })} />
          <Mark dataKey="now" name={String(year)} fill="#38bdf8" stroke="#38bdf8" {...(flow ? {} : { strokeWidth: 2.5 })}>
            <LabelList dataKey="now" position="top" fontSize={10} fill="#94a3b8" formatter={v => (typeof v === 'number' ? fmt(v) : '')} />
          </Mark>
        </ComposedChart>
      </ResponsiveContainer>
    </figure>
  );
}

/** FRED (theo ngày đổi lãi suất) và World Bank (theo năm). */
function Card({ ind }: { ind: Indicator }) {
  const last = ind.points[ind.points.length - 1];
  const values = ind.points.map(p => p.v);
  if (ind.points.length === 1) return (
    <figure className={card}>
      <figcaption className="text-sm text-slate-300">{ind.label}</figcaption>
      <p className="text-2xl font-bold tabular-nums">{fmt(last.v)} <span className="text-xs font-normal text-slate-400">{ind.unit}</span></p>
      <p className="text-[11px] text-slate-500">Cập nhật {last.m}</p>
    </figure>
  );
  return (
    <figure className={`${card} space-y-2`}>
      <figcaption className="text-sm text-slate-300">{ind.label}</figcaption>
      <div className="flex flex-wrap items-baseline gap-x-3">
        <p className="text-2xl font-bold tabular-nums">{fmt(last.v)} <span className="text-xs font-normal text-slate-400">{ind.unit} ({last.m})</span></p>
        <Delta label="So kỳ trước" now={last.v} before={ind.points[ind.points.length - 2]?.v} unit={ind.unit} />
      </div>
      <p className="text-[11px] text-slate-500">Thấp nhất {fmt(Math.min(...values))}, cao nhất {fmt(Math.max(...values))}</p>
      <ResponsiveContainer width="100%" height={180}>
        <LineChart data={ind.points} margin={{ top: 18, right: 16 }}>
          <CartesianGrid stroke="#64748b" strokeOpacity={0.2} vertical={false} />
          <XAxis dataKey="m" {...axis} />
          <YAxis width={40} domain={['auto', 'auto']} {...axis} />
          <Tooltip contentStyle={tooltip} />
          <Line dataKey="v" name={ind.label} stroke="#38bdf8" strokeWidth={2} type={ind.id === 'fed' ? 'stepAfter' : 'linear'} dot={ind.points.length <= 20}>
            {ind.points.length <= 20 && <LabelList dataKey="v" position="top" fontSize={10} fill="#94a3b8" />}
          </Line>
        </LineChart>
      </ResponsiveContainer>
    </figure>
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
          <h3 className="text-sm font-bold text-sky-300">{s.name}, {s.freq}</h3>
          {s.error && <p className="text-xs text-rose-400">Nguồn này đang lỗi: {s.error}</p>}
          <div className={`grid gap-3 ${compact ? 'grid-cols-1' : s.id === 'nso' ? 'lg:grid-cols-2' : 'lg:grid-cols-2 xl:grid-cols-3'}`}>
            {s.indicators.map(i => s.id === 'nso' ? <MonthlyCard key={i.id} ind={i} height={compact ? 170 : 260} /> : <Card key={i.id} ind={i} />)}
          </div>
        </section>
      ))}
    </div>
  );
}
