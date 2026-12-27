"use client";

import { useState } from 'react';
import { tone } from '@/components/MoneyFlowDashboard';
import { useJson } from '@/components/dashboard/useJson';
import { WORLD, type WorldGroup, type WorldRow } from '@/lib/world';

const num = (n: number) => n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: Math.abs(n) < 10 ? 4 : 2 });

function Spark({ v }: { v: number[] }) {
  const min = Math.min(...v), span = Math.max(...v) - min || 1;
  return (
    <svg viewBox="0 0 100 30" preserveAspectRatio="none" className="h-8 w-24" aria-hidden="true">
      <polyline fill="none" stroke={tone(v[v.length - 1] - v[0])} strokeWidth="1.5" points={v.map((x, i) => `${i / (v.length - 1) * 100},${28 - (x - min) / span * 26}`).join(' ')} />
    </svg>
  );
}

export default function WorldPanel() {
  const [group, setGroup] = useState<WorldGroup>('index');
  const { data, failed } = useJson<{ rows: WorldRow[]; total: number }>(`/api/world?group=${group}`);
  return (
    <section className="bg-slate-800 border border-slate-700 rounded-xl p-3">
      <div role="tablist" className="flex flex-wrap gap-1 mb-2">
        {(Object.keys(WORLD) as WorldGroup[]).map(g => (
          <button key={g} role="tab" aria-selected={g === group} onClick={() => setGroup(g)}
            className={`flex-1 rounded-md px-2 py-1.5 text-xs font-semibold ${g === group ? 'bg-slate-700' : 'text-slate-400'}`}>{WORLD[g].label}</button>
        ))}
      </div>
      {!data ? <p role="status" className="text-sm text-slate-400">{failed ? 'Không lấy được dữ liệu quốc tế. Chọn lại tab sau ít phút.' : 'Đang tải...'}</p> : <>
        {data.rows.map(r => (
          <div key={r.code} className="flex items-center gap-2 border-t border-slate-700 py-1.5">
            <div className="min-w-0 flex-1"><b className="text-sm text-violet-300">{r.code}</b><span className="block truncate text-xs text-slate-400">{r.name}</span></div>
            <div className="text-right text-xs tabular-nums" style={{ color: tone(r.change) }}>
              <b className="block text-sm">{num(r.price)}</b>{r.change > 0 ? '+' : ''}{num(r.change)} ({r.pct.toFixed(2)}%)
            </div>
            <Spark v={r.spark} />
          </div>
        ))}
        <p className="mt-2 text-xs text-slate-500">Nguồn Yahoo Finance, đường 30 phiên. Có {data.rows.length}/{data.total} mã trả về dữ liệu.</p>
      </>}
    </section>
  );
}
