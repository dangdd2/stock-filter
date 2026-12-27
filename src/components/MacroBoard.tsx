'use client';

import { useEffect, useState } from 'react';
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { Indicator, Source } from '@/lib/macro';

const card = 'rounded-xl border border-slate-700 bg-slate-800 p-4';

function Card({ ind }: { ind: Indicator }) {
  const last = ind.points[ind.points.length - 1];
  return (
    <figure className={card}>
      <figcaption className="text-xs text-slate-400">{ind.label}</figcaption>
      <p className="text-xl font-bold tabular-nums">
        {last.v.toLocaleString('en-US')} <span className="text-xs font-normal text-slate-400">{ind.unit} ({last.m})</span>
      </p>
      <ResponsiveContainer width="100%" height={140}>
        <LineChart data={ind.points}>
          <CartesianGrid stroke="#64748b" strokeOpacity={0.2} vertical={false} />
          <XAxis dataKey="m" stroke="#64748b" fontSize={10} tickLine={false} />
          <YAxis width={40} stroke="#64748b" fontSize={10} tickLine={false} domain={['auto', 'auto']} />
          <Tooltip contentStyle={{ background: '#0f172a', border: '1px solid #334155', borderRadius: 8, fontSize: 12, color: '#f1f5f9' }} />
          <Line dataKey="v" name={ind.label} stroke="#38bdf8" strokeWidth={2} type={ind.id === 'fed' ? 'stepAfter' : 'linear'} />
        </LineChart>
      </ResponsiveContainer>
    </figure>
  );
}

export default function MacroBoard() {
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
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {s.indicators.map(i => <Card key={i.id} ind={i} />)}
          </div>
        </section>
      ))}
    </div>
  );
}
