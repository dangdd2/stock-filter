"use client";

import { Area, ComposedChart, LabelList, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useJson } from '@/components/dashboard/useJson';
import { tone } from '@/lib/treemap';
import type { FlowDay, FlowStock } from '@/app/api/flows/route';

const num = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 0 });
const day = (d: string) => `${d.slice(8)}/${d.slice(5, 7)}`;
const SERIES = [['buy', 'Mua', '#1d9bf0'], ['net', 'Ròng', '#f31260'], ['sell', 'Bán', '#ffa53a']] as const;

export default function ForeignPanel({ onTickerClick }: { onTickerClick: (t: string) => void }) {
  const { data, failed } = useJson<{ days: FlowDay[]; topBuy: FlowStock[]; topSell: FlowStock[] }>('/api/flows');
  if (!data) return <p role="status" className="text-sm text-slate-400">{failed ? 'Không lấy được dữ liệu khối ngoại.' : 'Đang tải khối ngoại (lần đầu hơi lâu)...'}</p>;
  const last = data.days[data.days.length - 1];
  const rows = data.days.map(d => ({ ...d, sell: -d.sell })); // bán vẽ xuống dưới trục 0

  return (
    <div className="space-y-2">
      <div className="flex items-baseline justify-between">
        <h3 className="text-sm font-bold">Nước ngoài</h3>
        <span className="text-xs text-slate-400">NN ròng {day(last.date)}: <b className="text-sm" style={{ color: tone(last.net) }}>{num(last.net)} tỷ</b></span>
      </div>
      <div className="h-64">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={rows} margin={{ top: 8, right: 62 }}>
            <XAxis dataKey="date" tickFormatter={day} minTickGap={24} tick={{ fontSize: 11 }} />
            <YAxis width={44} tickFormatter={v => num(Math.abs(Number(v)))} tick={{ fontSize: 11 }} />
            <ReferenceLine y={0} stroke="#ffa53a" strokeDasharray="4 3" />
            <Tooltip contentStyle={{ background: '#0f172a', border: '1px solid #334155', fontSize: 12, color: '#f1f5f9' }} labelFormatter={d => day(String(d))}
              formatter={(v, name) => [`${num(name === 'Ròng' ? Number(v) : Math.abs(Number(v)))} tỷ`, name]} />
            {SERIES.map(([key, label, color]) => {
              const Mark = key === 'net' ? Line : Area;
              return (
                <Mark key={key} dataKey={key} name={label} stroke={color} fill={color} fillOpacity={0.15} strokeWidth={key === 'net' ? 2.5 : 1.5} dot={false} isAnimationActive={false}>
                  <LabelList dataKey={key} content={({ x, y, value, index }) => (index === rows.length - 1 ? (
                    <g transform={`translate(${Number(x) + 4},${Number(y) - 9})`}>
                      <rect width="58" height="18" rx="4" fill={color} />
                      <text x="29" y="13" textAnchor="middle" fontSize="10" fontWeight="700" fill="#fff">{label} {num(key === 'net' ? Number(value) : Math.abs(Number(value)))}</text>
                    </g>
                  ) : null)} />
                </Mark>
              );
            })}
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <p className="text-xs text-slate-500">Đơn vị tỷ đồng, HOSE, theo từng phiên ({data.days.length} phiên).</p>
      <div className="grid grid-cols-2 gap-3 text-xs">
        {([['Mua ròng nhiều nhất', data.topBuy], ['Bán ròng nhiều nhất', data.topSell]] as const).map(([title, list]) => (
          <div key={title}>
            <h4 className="mb-1 font-semibold">{title}</h4>
            {list.map(s => (
              <button key={s.code} onClick={() => onTickerClick(s.code)} className="flex w-full justify-between border-b border-slate-700 py-1 hover:bg-slate-700">
                <b>{s.code}</b><span style={{ color: tone(s.net) }}>{num(s.net)} tỷ</span>
              </button>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
