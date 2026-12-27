"use client";

import { Bar, BarChart, Cell, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useJson } from '@/components/dashboard/useJson';
import { HNX_TO_HOSE_SET } from '@/data/hnxToHose';
import { getSector } from '@/lib/sectors';
import { tone } from '@/lib/treemap';
import type { StockIndicatorResult } from '@/types';

type Row = { t: string; v: number; share: number; price: number; change: number; pct: number; volume: number };

const num = (n: number, d = 2) => n.toLocaleString('en-US', { maximumFractionDigits: d });
const signed = (n: number) => `${n > 0 ? '+' : ''}${num(n)}`;

function Detail({ row, name }: { row: Row; name?: string }) {
  const lines: [string, string, string?][] = [
    ['Đóng góp', `${signed(row.v)} điểm (${signed(row.share)}%)`, tone(row.v)],
    ['Giá', num(row.price / 1000)],
    ['Thay đổi', `${signed(row.change / 1000)} (${signed(row.pct)}%)`, tone(row.change)],
    ['Khối lượng', `${num(row.volume / 1e6)} triệu`],
    ['Giá trị (ước)', `${num(row.price * row.volume / 1e9)} tỷ`],
  ];
  return (
    <div className="max-w-64 rounded-lg border border-slate-700 bg-slate-900 p-3 text-xs shadow-xl">
      <b className="text-sm text-violet-300">{row.t}</b>
      <p className="mb-1">{name || getSector(row.t)}</p>
      {lines.map(([label, value, color]) => <p key={label}>{label}: <b style={{ color }}>{value}</b></p>)}
    </div>
  );
}

/** Điểm đóng góp ≈ tỷ trọng vốn hoá phiên trước × % thay đổi × VN-Index tham chiếu. */
export default function ImpactChart({ data, ref_ }: { data: StockIndicatorResult[]; ref_: number }) {
  const names = useJson<{ names: Record<string, string> }>('/api/company-names').data?.names;
  const list = data.filter(d => !d.error && d.marketCap && d.changePct != null && !HNX_TO_HOSE_SET.has(d.ticker))
    .map(d => ({ d, cap: d.marketCap! / (1 + d.changePct! / 100) }));
  const total = list.reduce((s, x) => s + x.cap, 0);
  const all: Row[] = list.map(({ d, cap }) => {
    const share = cap / total * d.changePct!;
    return { t: d.ticker, v: share / 100 * ref_, share, price: d.price, change: d.change ?? 0, pct: d.changePct!, volume: d.volume };
  }).sort((a, b) => b.v - a.v);
  const up = all.filter(x => x.v > 0), down = all.filter(x => x.v < 0);
  const rows = [...up.slice(0, 15), ...down.slice(-15)];
  const sum = (l: Row[]) => l.reduce((s, x) => s + x.v, 0);

  return (
    <div>
      <h3 className="text-sm font-bold">Tác động chỉ số VN-Index (điểm, ước tính)</h3>
      {!rows.length ? <p className="text-sm text-slate-400">Chưa tính được: cần mã HOSE có dữ liệu vốn hoá (không tính mã vừa chuyển từ HNX).</p> : <>
        <p className="text-xs text-slate-400">
          {up.length} mã kéo <b style={{ color: tone(1) }}>{signed(sum(up))}</b>, {down.length} mã đè <b style={{ color: tone(-1) }}>{signed(sum(down))}</b>, tổng <b style={{ color: tone(sum(all)) }}>{signed(sum(all))}</b>
        </p>
        <div className="h-56">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={rows} margin={{ top: 8 }}>
              <XAxis dataKey="t" interval={0} angle={-90} textAnchor="end" height={38} tick={{ fontSize: 10 }} />
              <YAxis orientation="right" width={40} tick={{ fontSize: 11 }} />
              <ReferenceLine y={0} stroke="#64748b" />
              <Tooltip cursor={{ fill: '#64748b33' }} wrapperStyle={{ zIndex: 20 }}
                content={({ active, payload }) => (active && payload?.[0] ? <Detail row={payload[0].payload as Row} name={names?.[(payload[0].payload as Row).t]} /> : null)} />
              <Bar dataKey="v" radius={3} isAnimationActive={false}>{rows.map(r => <Cell key={r.t} fill={tone(r.v)} />)}</Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </>}
    </div>
  );
}
