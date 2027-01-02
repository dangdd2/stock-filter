"use client";

import { useEffect, useState } from 'react';
import { Bar, BarChart, Cell, ComposedChart, Legend, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useJson } from '@/components/dashboard/useJson';
import { propRows } from '@/components/dashboard/HeatmapView';
import { dateMs } from '@/components/FundamentalSide';
import type { FlowDay } from '@/app/api/flows/route';

// tự doanh chỉ có nguồn theo từng mã nên giới hạn số mã phải tải
const PROP_LIMIT = 60;
const num = (n: number) => n.toLocaleString('vi-VN', { maximumFractionDigits: 1 });
const day = (d: string) => `${d.slice(8)}/${d.slice(5, 7)}`;
const tip = { background: '#0f172a', border: '1px solid #334155', fontSize: 12, color: '#f1f5f9' };
const tick = { fontSize: 11 };

/** Tự doanh mua ròng (tỷ) theo ngày, cộng từ các mã. Ngày nguồn chưa có thì không có khoá. */
function usePropNet(tickers: string[]) {
  const key = tickers.join();
  const [state, setState] = useState<{ key: string; byDate: Record<string, number>; done: number; failed: number }>({ key: '', byDate: {}, done: 0, failed: 0 });
  useEffect(() => {
    if (!key) return;
    let alive = true, next = 0, done = 0, failed = 0;
    const list = key.split(','), byDate: Record<string, number> = {};
    const worker = async () => {
      while (alive && next < list.length) {
        const rows = await propRows(list[next++]).catch(() => { failed++; return []; });
        for (const r of rows) {
          const ms = dateMs(r.Ngay ?? r.Date);
          if (Number.isNaN(ms)) continue;
          const date = new Date(ms + 7 * 3600_000).toISOString().slice(0, 10);
          byDate[date] = (byDate[date] ?? 0) + (Number(r.GtMua ?? r.GTMua ?? 0) - Number(r.GtBan ?? r.GTBan ?? 0)) / 1e9;
        }
        done++;
        if (alive && (done % 10 === 0 || done === list.length)) setState({ key, byDate: { ...byDate }, done, failed });
      }
    };
    for (let i = 0; i < 6; i++) void worker();
    return () => { alive = false; };
  }, [key]);
  return state.key === key ? state : { key, byDate: {} as Record<string, number>, done: 0, failed: 0 };
}

export default function FlowPanel({ tickers }: { tickers: string[] }) {
  const { data, failed } = useJson<{ days: FlowDay[] }>('/api/flows');
  const [side, setSide] = useState<'nn' | 'td'>('nn');
  const info = useJson<{ floors: Record<string, string> }>('/api/company-names');
  // chỉ lấy mã HOSE cho khớp VN-Index; chờ danh sách sàn để khỏi tải hai lần
  const list = info.data || info.failed ? tickers.filter(t => !info.data || info.data.floors[t] === 'HOSE').slice(0, PROP_LIMIT).sort() : [];
  const prop = usePropNet(list);
  if (!data) return <p role="status" className="text-sm text-slate-400">{failed ? 'Không lấy được dữ liệu khối ngoại.' : 'Đang tải dòng tiền (lần đầu hơi lâu)...'}</p>;
  const ready = list.length > 0 && prop.done === list.length;
  // Tổng mua = tổng bán nên cá nhân và tổ chức trong nước là phần đối ứng của hai khối kia
  const days = data.days.map(d => {
    const td = ready ? prop.byDate[d.date] ?? null : null;
    return { date: d.date, index: d.index, nn: d.net, td, cn: td == null ? null : -(d.net + td) };
  });
  const last = days[days.length - 1];

  return (
    <div className="space-y-2">
      <div className="flex items-baseline justify-between">
        <h3 className="text-sm font-bold">Dòng tiền ròng</h3>
        <span className="text-xs text-slate-400">VNINDEX · tỷ đồng · phiên {day(last.date)}</span>
      </div>
      <div className="h-64">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={days} stackOffset="sign">
            <XAxis dataKey="date" tickFormatter={day} tick={tick} />
            <YAxis yAxisId="net" orientation="right" width={45} tick={tick} />
            <YAxis yAxisId="index" hide domain={['auto', 'auto']} />
            <Tooltip contentStyle={tip} itemStyle={{ color: '#f1f5f9' }} labelFormatter={d => day(String(d))} formatter={(v, n) => [num(Number(v)), n]} />
            <Legend verticalAlign="top" wrapperStyle={{ fontSize: 11 }} />
            <ReferenceLine yAxisId="net" y={0} stroke="#64748b" />
            <Bar yAxisId="net" stackId="flow" dataKey="nn" name="NN ròng" fill="#4aa3df" isAnimationActive={false} />
            <Bar yAxisId="net" stackId="flow" dataKey="td" name="TD ròng" fill="#e060b0" isAnimationActive={false} />
            <Bar yAxisId="net" stackId="flow" dataKey="cn" name="CN&TC" fill="#eac800" isAnimationActive={false} />
            <Line yAxisId="index" dataKey="index" name="VNINDEX" stroke="#94a3b8" dot={{ r: 2 }} isAnimationActive={false} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <p className="text-xs text-slate-400">
        {!list.length ? 'Chưa có mã để tính tự doanh.'
          : !ready ? `Đang tải tự doanh ${prop.done}/${list.length} mã...`
          : `Tự doanh cộng từ ${list.length - prop.failed}/${list.length} mã thanh khoản nhất nên TD và CN&TC là số ước tính.`}
      </p>

      <div className="flex items-center justify-between pt-1">
        <h3 className="text-sm font-bold">Lịch sử {days.length} phiên</h3>
        <div className="flex gap-1">
          {([['nn', 'Nước ngoài ròng'], ['td', 'Tự doanh ròng']] as const).map(([id, label]) => (
            <button key={id} aria-pressed={side === id} onClick={() => setSide(id)}
              className={`rounded-md px-2 py-1 text-xs font-semibold ${side === id ? 'bg-slate-700' : 'text-slate-400'}`}>{label}</button>
          ))}
        </div>
      </div>
      <div className="h-40">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={days}>
            <XAxis dataKey="date" tickFormatter={day} tick={tick} />
            <YAxis orientation="right" width={45} tick={tick} />
            <Tooltip contentStyle={tip} itemStyle={{ color: '#f1f5f9' }} labelFormatter={d => day(String(d))} formatter={(v, n) => [num(Number(v)), n]} />
            <ReferenceLine y={0} stroke="#64748b" />
            <Bar dataKey={side} name={side === 'nn' ? 'NN ròng' : 'TD ròng'} isAnimationActive={false}>
              {days.map(d => <Cell key={d.date} fill={(d[side] ?? 0) < 0 ? '#f0245a' : '#22c55e'} />)}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
