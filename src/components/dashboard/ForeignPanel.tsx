"use client";

import { useEffect, useState } from 'react';
import { Area, CartesianGrid, ComposedChart, Line, ReferenceDot, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useJson } from '@/components/dashboard/useJson';
import { tone } from '@/lib/treemap';
import type { FlowDay, FlowStock } from '@/app/api/flows/route';
import type { ForeignSession } from '@/lib/foreignIntraday';

const num = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 0 });
const day = (d: string) => `${d.slice(8)}/${d.slice(5, 7)}`;
// rút giờ nghỉ trưa 11:30–13:00 còn 30 phút cho đỡ phí chỗ
export const x = (t: number) => (t <= 41400 ? t : t >= 46800 ? t - 3600 : 41400 + (t - 41400) / 3);
export const TICKS = [[32400, '09:00'], [36000, '10:00'], [39600, '11:00'], [41400, '11:30'], [46800, '13:00'], [50400, '14:00'], [52200, '14:30'], [54000, '15:00']] as const;
const BLUE = '#1d9bf0', RED = '#f31260', ORANGE = '#ffa53a';

function Badge({ viewBox, text, color }: { viewBox?: { x?: number; y?: number }; text: string; color: string }) {
  const w = text.length * 6.6 + 12;
  return (
    <g transform={`translate(${(viewBox?.x ?? 0) - w - 4},${(viewBox?.y ?? 0) - 9})`}>
      <rect width={w} height="19" rx="5" fill={color} />
      <text x={w / 2} y="14" textAnchor="middle" fontSize="11" fontWeight="700" fill="#fff">{text}</text>
    </g>
  );
}

export default function ForeignPanel({ onTickerClick }: { onTickerClick: (t: string) => void }) {
  const { data, failed } = useJson<{ days: FlowDay[]; topBuy: FlowStock[]; topSell: FlowStock[] }>('/api/flows');
  const [live, setLive] = useState<ForeignSession | null>(null);

  useEffect(() => {
    let alive = true;
    const load = () => fetch('/api/flows/intraday').then(r => (r.ok ? r.json() : null)).then(j => { if (alive && j) setLive(j); }).catch(() => {});
    load();
    const id = setInterval(load, 60_000);
    return () => { alive = false; clearInterval(id); };
  }, []);

  const last = data?.days[data.days.length - 1];
  // phiên mới nhất: ưu tiên số ghi theo phút, chưa ghi được thì chỉ có điểm cuối phiên
  const recorded = live?.points.length && (!last || live.date >= last.date) ? live : null;
  const date = recorded?.date ?? last?.date;
  const points = recorded?.points ?? (last ? [{ t: 54000, buy: last.buy, sell: last.sell }] : []);
  if (!date || !points.length) return <p role="status" className="text-sm text-slate-400">{failed ? 'Không lấy được dữ liệu khối ngoại.' : 'Đang tải khối ngoại (lần đầu hơi lâu)...'}</p>;

  const rows = points.map(p => ({ x: x(p.t), buy: p.buy, sell: -p.sell, net: p.buy - p.sell }));
  const end = rows[rows.length - 1];
  const max = Math.max(...rows.map(r => Math.max(r.buy, -r.sell))) * 1.15;
  const step = 10 ** Math.floor(Math.log10(max || 1));
  const bound = Math.ceil(max / step) * step || 1;

  return (
    <div className="space-y-2">
      <div className="flex items-baseline justify-between">
        <h3 className="text-sm font-bold">Nước ngoài <span className="text-xs font-normal text-slate-400">{day(date)}</span></h3>
        <span className="text-xs text-slate-400">NN Ròng: <b className="text-sm" style={{ color: tone(end.net) }}>{end.net.toLocaleString('en-US', { maximumFractionDigits: 2 })} tỷ</b></span>
      </div>
      <div className="h-72 rounded-lg bg-[#130c2e] py-1">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={rows} margin={{ top: 10, right: 4, left: 6 }}>
            <CartesianGrid stroke="#ffffff1a" strokeDasharray="4 4" vertical={false} />
            <XAxis dataKey="x" type="number" domain={[x(32400), x(54000)]} ticks={TICKS.map(([t]) => x(t))} interval="preserveStartEnd"
              tickFormatter={v => TICKS.find(([t]) => x(t) === v)?.[1] ?? ''} tick={{ fontSize: 11, fill: '#a8a3c7' }} />
            <YAxis orientation="right" width={40} domain={[-bound, bound]} tickCount={5} tickFormatter={v => num(Math.abs(Number(v)))} tick={{ fontSize: 11, fill: '#a8a3c7' }} />
            <ReferenceLine y={0} stroke={ORANGE} strokeDasharray="4 3" />
            <Tooltip contentStyle={{ background: '#0f172a', border: '1px solid #334155', fontSize: 12, color: '#f1f5f9' }} labelFormatter={() => ''}
              formatter={(v, name) => [`${num(name === 'Ròng' ? Number(v) : Math.abs(Number(v)))} tỷ`, name]} />
            <Area dataKey="buy" name="Mua" stroke={BLUE} fill={BLUE} fillOpacity={0.3} dot={false} isAnimationActive={false} />
            <Area dataKey="sell" name="Bán" stroke={ORANGE} fill={ORANGE} fillOpacity={0.2} dot={false} isAnimationActive={false} />
            <Line dataKey="net" name="Ròng" stroke={RED} strokeWidth={2.5} dot={false} isAnimationActive={false} />
            {([['buy', 'Mua', BLUE], ['net', 'Ròng', RED], ['sell', 'Bán', ORANGE]] as const).map(([k, label, color]) => (
              <ReferenceDot key={k} x={end.x} y={end[k]} r={4} fill={color} stroke="none"
                label={<Badge color={color} text={`${label} ${num(k === 'net' ? end.net : Math.abs(end[k]))}`} />} />
            ))}
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      {!recorded && <p className="text-xs text-slate-500">Phiên này chưa được ghi theo phút nên chỉ có số cuối phiên. Để máy chủ chạy trong giờ giao dịch, đường sẽ vẽ dần.</p>}
      {data && (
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
      )}
    </div>
  );
}
