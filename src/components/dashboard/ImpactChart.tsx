import { Bar, BarChart, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { HNX_TO_HOSE_SET } from '@/data/hnxToHose';
import type { StockIndicatorResult } from '@/types';

/** Điểm đóng góp ≈ tỷ trọng vốn hoá phiên trước × % thay đổi × VN-Index tham chiếu. */
export default function ImpactChart({ data, ref_ }: { data: StockIndicatorResult[]; ref_: number }) {
  const list = data.filter(d => !d.error && d.marketCap && d.changePct != null && !HNX_TO_HOSE_SET.has(d.ticker))
    .map(d => ({ t: d.ticker, pct: d.changePct! / 100, cap: d.marketCap! / (1 + d.changePct! / 100) }));
  const total = list.reduce((s, x) => s + x.cap, 0);
  const all = list.map(x => ({ t: x.t, v: x.cap / total * x.pct * ref_ })).sort((a, b) => b.v - a.v);
  const rows = [...all.filter(x => x.v > 0).slice(0, 12), ...all.filter(x => x.v < 0).slice(-12)];
  return (
    <div>
      <h3 className="text-sm font-bold">Tác động chỉ số VN-Index (điểm, ước tính)</h3>
      {!rows.length ? <p className="text-sm text-slate-400">Chưa có dữ liệu vốn hoá để tính.</p> : (
        <div className="h-52">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={rows}>
              <XAxis dataKey="t" interval={0} angle={-90} textAnchor="end" height={38} tick={{ fontSize: 10 }} />
              <YAxis orientation="right" width={40} tick={{ fontSize: 11 }} />
              <Tooltip cursor={false} contentStyle={{ background: '#0f172a', border: '1px solid #334155', fontSize: 12 }} itemStyle={{ color: '#f1f5f9' }} formatter={v => [`${Number(v).toFixed(2)} điểm`, 'Tác động']} />
              <Bar dataKey="v" isAnimationActive={false}>{rows.map(r => <Cell key={r.t} fill={r.v > 0 ? '#19c964' : '#f0384a'} />)}</Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}
