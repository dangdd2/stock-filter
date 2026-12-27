"use client";

import { Bar, BarChart, CartesianGrid, Cell, LabelList, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useJson } from '@/components/dashboard/useJson';
import { HNX_TO_HOSE_SET } from '@/data/hnxToHose';
import { getSector } from '@/lib/sectors';
import { tone } from '@/lib/treemap';
import type { StockIndicatorResult } from '@/types';

type Row = { t: string; v: number; share: number; price: number; change: number; pct: number; volume: number };

const num = (n: number, d = 2) => n.toLocaleString('en-US', { maximumFractionDigits: d });
const signed = (n: number) => `${n > 0 ? '+' : ''}${num(n)}`;

type Box = { x?: number | string; y?: number | string; width?: number | string; height?: number | string; index?: number };

/** Tên mã nằm sát trục 0, phía đối diện với cột: mã tăng ghi dưới, mã giảm ghi trên. */
function Ticker({ box, row }: { box: Box; row?: Row }) {
  if (!row) return null;
  const y = Number(box.y), end = y + Number(box.height), up = row.v > 0;
  const zero = up ? Math.max(y, end) : Math.min(y, end);
  return (
    <text transform={`translate(${Number(box.x) + Number(box.width) / 2 + 3},${zero + (up ? 6 : -6)}) rotate(-65)`}
      textAnchor={up ? 'end' : 'start'} fontSize="10" fontWeight="600" fill="#e5e1ff">{row.t}</text>
  );
}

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
  const bound = Math.ceil(Math.max(0.1, ...rows.map(r => Math.abs(r.v))) * 2) / 2;
  const sum = (l: Row[]) => l.reduce((s, x) => s + x.v, 0);

  return (
    <div>
      <h3 className="text-sm font-bold">Tác động chỉ số VN-Index (điểm, ước tính)</h3>
      {!rows.length ? <p className="text-sm text-slate-400">Chưa tính được: cần mã HOSE có dữ liệu vốn hoá (không tính mã vừa chuyển từ HNX).</p> : <>
        <p className="text-xs text-slate-400">
          {up.length} mã kéo <b style={{ color: tone(1) }}>{signed(sum(up))}</b>, {down.length} mã đè <b style={{ color: tone(-1) }}>{signed(sum(down))}</b>, tổng <b style={{ color: tone(sum(all)) }}>{signed(sum(all))}</b>
        </p>
        <div className="h-64 rounded-lg bg-[#130c2e] py-1">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={rows} margin={{ top: 8, left: 6 }} barCategoryGap="18%">
              <CartesianGrid stroke="#ffffff1a" vertical={false} />
              <XAxis dataKey="t" hide />
              <YAxis orientation="right" width={36} domain={[-bound, bound]} ticks={[-bound, -bound / 2, 0, bound / 2, bound]} tick={{ fontSize: 11, fill: '#a8a3c7' }} axisLine={false} tickLine={false} />
              <ReferenceLine y={0} stroke="#ffffff55" />
              <Tooltip cursor={{ fill: '#ffffff14' }} wrapperStyle={{ zIndex: 20 }}
                content={({ active, payload }) => (active && payload?.[0] ? <Detail row={payload[0].payload as Row} name={names?.[(payload[0].payload as Row).t]} /> : null)} />
              <Bar dataKey="v" radius={3} isAnimationActive={false}>
                {rows.map(r => <Cell key={r.t} fill={tone(r.v)} />)}
                <LabelList content={p => <Ticker box={p} row={rows[p.index ?? -1]} />} />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </>}
    </div>
  );
}
