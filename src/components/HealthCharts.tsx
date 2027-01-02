import { Area, AreaChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { HealthPoint } from '@/lib/marketHealth';

const CHARTS = [
  { key: 'mood', title: 'Chỉ báo tâm lý', max: 100, lines: [] as [number, string][] },
  { key: 'risk', title: 'Chỉ báo rủi ro', max: 1, lines: [[0.7, 'Rủi ro cao'], [0.3, 'Rủi ro thấp']] as [number, string][] },
];
const label = (ago: number) => (ago === 0 ? 'Mới nhất' : `${ago} phiên trước`);

export default function HealthCharts({ points }: { points: HealthPoint[] }) {
  if (!points.length) return <p className="text-sm text-slate-400">Chưa đủ lịch sử giá để vẽ.</p>;
  return (
    <div className="space-y-4">
      {CHARTS.map(c => (
        <div key={c.key}>
          <h2 className="font-bold mb-2">{c.title}</h2>
          <ResponsiveContainer width="100%" height={220}>
            <AreaChart data={points} margin={{ left: -24, right: 8, top: 4 }}>
              <defs>
                {/* Màu theo mức: cao cam, giữa vàng, thấp xanh */}
                <linearGradient id={`health-${c.key}`} gradientUnits="userSpaceOnUse" x1="0" y1="4" x2="0" y2="185">
                  <stop offset="10%" stopColor="#ff8a3d" /><stop offset="50%" stopColor="#e8d21c" /><stop offset="95%" stopColor="#19c98a" />
                </linearGradient>
              </defs>
              <CartesianGrid stroke="#334155" vertical={false} />
              <XAxis dataKey="ago" tickFormatter={label} minTickGap={50} tick={{ fontSize: 11 }} />
              <YAxis domain={[0, c.max]} tick={{ fontSize: 11 }} />
              <Tooltip labelFormatter={v => label(Number(v))} contentStyle={{ background: '#0f172a', border: '1px solid #334155' }} />
              {c.lines.map(([y, text]) => <ReferenceLine key={y} y={y} stroke="#e2e8f0" strokeDasharray="4 4" label={{ value: text, position: 'insideTopLeft', fontSize: 11, fill: '#e2e8f0' }} />)}
              <Area dataKey={c.key} name="Giá trị" stroke={`url(#health-${c.key})`} fill={`url(#health-${c.key})`} fillOpacity={c.key === 'risk' ? 0.55 : 0} strokeWidth={2} dot={false} isAnimationActive={false} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      ))}
    </div>
  );
}
