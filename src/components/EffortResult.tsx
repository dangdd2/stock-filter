import { useState } from 'react';
import { getSector } from '@/lib/sectors';
import type { StockIndicatorResult } from '@/types';

const PERIODS = [[1, '1 ngày'], [5, '1 tuần'], [20, '1 tháng']] as const;
const num = (n: number) => `${n.toLocaleString('vi-VN', { maximumFractionDigits: 2 })}%`;
const select = 'bg-slate-700 rounded-lg px-2 py-1.5 text-sm';

/** Nỗ lực: giá trị khớp kỳ này so với kỳ liền trước. Kết quả: giá thay đổi trong kỳ (trọng số giá trị). */
function compute(data: StockIndicatorResult[], n: number, bySector: boolean) {
  const groups = new Map<string, { now: number; before: number; weighted: number }>();
  for (const d of data) {
    const c = d.closes60d, v = d.volumes60d;
    if (d.error || !c || !v || c.length < n * 2 + 1 || c.length !== v.length) continue;
    const sum = (from: number, to: number) => c.slice(from, to).reduce((s, price, i) => s + price * v[from + i], 0);
    const len = c.length;
    const now = sum(len - n, len), before = sum(len - 2 * n, len - n);
    const base = c[len - n - 1];
    if (!now || !before || !base) continue;
    const key = bySector ? getSector(d.ticker) : d.ticker;
    const g = groups.get(key) ?? { now: 0, before: 0, weighted: 0 };
    g.now += now;
    g.before += before;
    g.weighted += now * (c[len - 1] / base - 1) * 100;
    groups.set(key, g);
  }
  return Array.from(groups, ([name, g]) => ({ name, value: g.now, effort: (g.now / g.before - 1) * 100, result: g.weighted / g.now }))
    .sort((a, b) => b.value - a.value)
    .slice(0, 20);
}

export default function EffortResult({ data }: { data: StockIndicatorResult[] }) {
  const [period, setPeriod] = useState<number>(1);
  const [bySector, setBySector] = useState(true);
  const rows = compute(data, period, bySector);
  const maxEffort = Math.max(1, ...rows.map(r => Math.abs(r.effort)));
  const maxResult = Math.max(1, ...rows.map(r => Math.abs(r.result)));
  // Trục 0 nằm ở 30% bề ngang: âm vẽ sang trái, dương vẽ sang phải
  const bar = (v: number, max: number, share: number, striped: boolean) => {
    const width = Math.max(0.6, Math.abs(v) / max * share);
    const color = v > 0 ? '#16b85c' : v < 0 ? '#e11d55' : '#f5a524';
    return (
      <div className="relative h-6">
        <span className="absolute top-0.5 h-5" style={{ width: `${width}%`, left: `${v < 0 ? 30 - width : 30}%`,
          background: striped ? `repeating-linear-gradient(135deg, ${color} 0 6px, ${color}b0 6px 12px)` : color }} />
        <span className="absolute top-1 whitespace-nowrap pl-1.5 text-xs font-medium tabular-nums" style={{ left: `${v < 0 ? 30 : 30 + width}%` }}>{num(v)}</span>
      </div>
    );
  };

  return (
    <div>
      <div className="flex justify-end gap-2 mb-3">
        <select aria-label="Kỳ" value={period} onChange={e => setPeriod(Number(e.target.value))} className={select}>
          {PERIODS.map(([v, text]) => <option key={v} value={v}>{text}</option>)}
        </select>
        <select aria-label="Nhóm theo" value={bySector ? 'sector' : 'ticker'} onChange={e => setBySector(e.target.value === 'sector')} className={select}>
          <option value="sector">Ngành</option>
          <option value="ticker">Cổ phiếu</option>
        </select>
      </div>
      <p className="text-[11px] text-slate-500 mb-2">Thanh trên: giá trị khớp so với kỳ trước. Thanh dưới: thay đổi giá.</p>
      {rows.length === 0 && <p className="text-sm text-slate-400">{data.some(d => d.volumes60d?.length) ? 'Chưa đủ lịch sử cho kỳ này.' : 'Dữ liệu đang giữ chưa có khối lượng từng phiên. Tải lại trang để cập nhật.'}</p>}
      {rows.map(r => (
        <div key={r.name} className="grid grid-cols-[110px_1fr] gap-2 items-center py-1.5">
          <span className="text-right text-[11px] font-semibold uppercase text-slate-400">{r.name}</span>
          <div>{bar(r.effort, maxEffort, r.effort < 0 ? 28 : 38, true)}{bar(r.result, maxResult, 20, false)}</div>
        </div>
      ))}
    </div>
  );
}
