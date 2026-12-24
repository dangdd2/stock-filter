import { Area, AreaChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { HealthPoint } from '@/lib/marketHealth';

const CHARTS = [
  { key: 'mood', title: 'Chỉ báo tâm lý', max: 100, color: '#e8c20c', lines: [] as [number, string][] },
  { key: 'risk', title: 'Chỉ báo rủi ro', max: 1, color: '#ffa53a', lines: [[0.7, 'Rủi ro cao'], [0.3, 'Rủi ro thấp']] as [number, string][] },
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
              <CartesianGrid stroke="#334155" vertical={false} />
              <XAxis dataKey="ago" tickFormatter={label} minTickGap={50} tick={{ fontSize: 11 }} />
              <YAxis domain={[0, c.max]} tick={{ fontSize: 11 }} />
              <Tooltip labelFormatter={v => label(Number(v))} contentStyle={{ background: '#0f172a', border: '1px solid #334155' }} />
              {c.lines.map(([y, text]) => <ReferenceLine key={y} y={y} stroke="#e2e8f0" strokeDasharray="4 4" label={{ value: text, position: 'insideTopLeft', fontSize: 11, fill: '#e2e8f0' }} />)}
              <Area dataKey={c.key} name="Giá trị" stroke={c.color} fill={c.color} fillOpacity={0.2} strokeWidth={2} dot={false} isAnimationActive={false} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      ))}
    </div>
  );
}
