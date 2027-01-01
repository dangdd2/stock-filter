'use client';
import { CartesianGrid, LabelList, Line, LineChart, PolarAngleAxis, PolarGrid, PolarRadiusAxis, Radar, RadarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { label, type Data } from '@/lib/fundamental';
import { points, scorecards, total, type Board } from '@/lib/scorecard';

const ZONES = [['#f31d5b', 40], ['#ffa43a', 20], ['#17c964', 20], ['#3ba272', 20]] as const;
const color = (v: number) => (v < 40 ? ZONES[0][0] : v < 60 ? ZONES[1][0] : v < 80 ? ZONES[2][0] : ZONES[3][0]);
const fmt = (v: number | null, d = 2) => (v == null ? '—' : v.toLocaleString('vi-VN', { maximumFractionDigits: d }));
const TIP = { background: '#1a1b29', border: '1px solid #33374a' };

function Row({ board, quarters }: { board: Board; quarters: string[] }) {
  const last = quarters.length - 1;
  const score = total(board, last);
  const history = quarters.map((q, i) => ({ q, v: total(board, i) == null ? null : Math.round(total(board, i)! * 100) / 100 })).slice(-9);
  const radar = board.criteria.map(c => ({ name: c.name, v: points(c, last) ?? 0 }));
  return (
    <div className="space-y-2">
      <div className="grid gap-2 xl:grid-cols-2">
        <div className="min-w-0 bg-[#120d2b] p-3">
          <h3 className="text-center text-xl font-bold">Điểm {board.title}</h3>
          <div className="relative mx-4 mt-2 pt-9">
            {score != null && <span className="absolute top-0 -translate-x-1/2 rounded px-2 py-1 font-bold" style={{ left: `${score}%`, background: color(score) }}>{fmt(score)}</span>}
            <div className="flex h-3 overflow-hidden rounded-full">{ZONES.map(([c, w]) => <span key={c} style={{ width: `${w}%`, background: c }} />)}</div>
          </div>
          {score == null && <p className="mt-2 text-center text-sm text-slate-400">Chưa đủ dữ liệu để chấm điểm quý mới nhất.</p>}
          <ResponsiveContainer width="100%" height={220}>
            <LineChart data={history} margin={{ top: 24, right: 16, left: -24 }}>
              <CartesianGrid stroke="#33374a" vertical={false} />
              <XAxis dataKey="q" stroke="#94a3b8" fontSize={11} />
              <YAxis domain={[0, 100]} stroke="#94a3b8" fontSize={11} />
              <Tooltip contentStyle={TIP} />
              <Line dataKey="v" name="Điểm" type="monotone" stroke={score == null ? '#94a3b8' : color(score)} strokeWidth={2} dot={{ r: 3 }} isAnimationActive={false}>
                <LabelList dataKey="v" position="top" fill="#e2e8f0" fontSize={11} />
              </Line>
            </LineChart>
          </ResponsiveContainer>
        </div>
        <div className="min-w-0 bg-[#120d2b] p-3">
          <ResponsiveContainer width="100%" height={320}>
            <RadarChart data={radar} outerRadius="70%">
              <PolarGrid stroke="#64748b" />
              <PolarAngleAxis dataKey="name" tick={{ fill: '#e2e8f0', fontSize: 11 }} />
              <PolarRadiusAxis domain={[0, 100]} tick={false} axisLine={false} />
              <Radar dataKey="v" name="Điểm" stroke="#ff9500" strokeWidth={2} fill="#ff9500" fillOpacity={0.3} dot={{ r: 3, fill: '#fff' }} isAnimationActive={false} />
              <Tooltip contentStyle={TIP} formatter={v => fmt(Number(v))} />
            </RadarChart>
          </ResponsiveContainer>
        </div>
      </div>
      <details className="bg-[#262a3b] px-3 py-2 text-sm">
        <summary className="cursor-pointer font-bold">Cách chấm điểm {board.title} ({quarters[last]})</summary>
        <table className="mt-2 w-full">
          <thead className="text-slate-400"><tr><th className="text-left">Tiêu chí</th><th className="text-right">Giá trị</th><th className="text-right">Mốc 100 điểm</th><th className="text-right">Điểm</th></tr></thead>
          <tbody>{board.criteria.map(c => (
            <tr key={c.name} className="border-t border-[#33374a]">
              <td>{c.name}</td>
              <td className="text-right">{fmt(c.values[last])} {c.unit}</td>
              <td className="text-right">{c.full < c.zero ? '≤' : '≥'} {fmt(c.full)} {c.unit}</td>
              <td className="text-right">{fmt(points(c, last), 0)}</td>
            </tr>
          ))}</tbody>
        </table>
      </details>
    </div>
  );
}

export default function FundamentalScore({ data }: { data: Data }) {
  const quarters = data.income.rows.map(label);
  if (!quarters.length) return <p>Chưa có báo cáo quý để chấm điểm.</p>;
  return <div className="space-y-4">{scorecards(data).map(b => <Row key={b.title} board={b} quarters={quarters} />)}</div>;
}
