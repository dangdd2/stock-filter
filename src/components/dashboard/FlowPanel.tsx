"use client";

import { Bar, Cell, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useJson } from '@/components/dashboard/useJson';
import type { FlowDay } from '@/app/api/flows/route';

const num = (n: number) => n.toLocaleString('vi-VN', { maximumFractionDigits: 1 });
const day = (d: string) => `${d.slice(8)}/${d.slice(5, 7)}`;
const tip = { background: '#0f172a', border: '1px solid #334155', fontSize: 12, color: '#f1f5f9' };

export default function FlowPanel() {
  const { data, failed } = useJson<{ days: FlowDay[] }>('/api/flows');
  if (!data) return <p role="status" className="text-sm text-slate-400">{failed ? 'Không lấy được dữ liệu khối ngoại.' : 'Đang tải dòng tiền khối ngoại (lần đầu hơi lâu)...'}</p>;
  const last = data.days[data.days.length - 1];
  return (
    <div className="space-y-2">
      <p className="text-sm">Khối ngoại HOSE phiên {day(last.date)}: mua <b>{num(last.buy)}</b>, bán <b>{num(last.sell)}</b>, ròng <b className={last.net < 0 ? 'text-rose-400' : 'text-emerald-400'}>{num(last.net)} tỷ</b></p>
      <p className="text-xs text-slate-400">Cột: mua bán ròng (tỷ đồng). Đường: VN-Index. {data.days.length} phiên gần nhất.</p>
      <div className="h-64">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data.days}>
            <XAxis dataKey="date" tickFormatter={day} tick={{ fontSize: 11 }} />
            <YAxis yAxisId="net" width={50} tick={{ fontSize: 11 }} />
            <YAxis yAxisId="index" orientation="right" width={50} domain={['auto', 'auto']} tick={{ fontSize: 11 }} />
            <Tooltip contentStyle={tip} itemStyle={{ color: '#f1f5f9' }} labelFormatter={d => day(String(d))} formatter={(v, n) => [num(Number(v)), n]} />
            <ReferenceLine yAxisId="net" y={0} stroke="#64748b" />
            <Bar yAxisId="net" dataKey="net" name="Ngoại ròng" isAnimationActive={false}>{data.days.map(d => <Cell key={d.date} fill={d.net < 0 ? '#f0384a' : '#19c964'} />)}</Bar>
            <Line yAxisId="index" dataKey="index" name="VN-Index" stroke="#94a3b8" isAnimationActive={false} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
