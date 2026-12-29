"use client";

import { useState } from 'react';
import { ArrowDown, ArrowUp } from 'lucide-react';

type Tick = { price: number; vol: number; side: 'M' | 'B' | '' };
export type PriceRow = { price: number; buy: number; sell: number; other: number; total: number };

/** Gộp lệnh khớp trong phiên theo từng mức giá. */
export function byPrice(ticks: Tick[]): PriceRow[] {
  const rows = new Map<number, PriceRow>();
  for (const t of ticks) {
    const r = rows.get(t.price) ?? { price: t.price, buy: 0, sell: 0, other: 0, total: 0 };
    r[t.side === 'M' ? 'buy' : t.side === 'B' ? 'sell' : 'other'] += t.vol;
    r.total += t.vol;
    rows.set(t.price, r);
  }
  return [...rows.values()];
}

const short = (v: number) => (v >= 1e6 ? `${+(v / 1e6).toFixed(2)}M` : v >= 100 ? `${+(v / 1e3).toFixed(1)}K` : String(v));
const PARTS = [['buy', 'Mua', '#16c964'], ['sell', 'Bán', '#f31d5b'], ['other', 'Không xác định', '#6b7280']] as const;

export default function VolumeByPrice({ ticks, color }: { ticks: Tick[]; color: (price: number) => string | undefined }) {
  const [sort, setSort] = useState<{ by: 'price' | 'total'; up: boolean }>({ by: 'price', up: true });
  const [size, setSize] = useState(10);
  const [page, setPage] = useState(0);

  const rows = byPrice(ticks).sort((a, b) => (a[sort.by] - b[sort.by]) * (sort.up ? 1 : -1));
  const total = rows.reduce((s, r) => s + r.total, 0);
  const max = Math.max(1, ...rows.map(r => r.total));
  const sum = (k: 'buy' | 'sell') => rows.reduce((s, r) => s + r[k], 0);
  const pages = Math.max(1, Math.ceil(rows.length / (size || rows.length || 1)));
  const at = Math.min(page, pages - 1);
  const shown = size ? rows.slice(at * size, (at + 1) * size) : rows;

  const head = (by: 'price' | 'total', label: string) => (
    <th aria-sort={sort.by === by ? (sort.up ? 'ascending' : 'descending') : 'none'} className="border-r border-slate-700">
      <button onClick={() => { setSort(s => ({ by, up: s.by === by ? !s.up : by === 'price' })); setPage(0); }} className="flex w-full items-center justify-between gap-1 px-3 py-2">
        <span className="flex-1">{label}</span>
        {sort.by === by && !sort.up ? <ArrowDown size={14} /> : <ArrowUp size={14} className={sort.by === by ? '' : 'text-slate-600'} />}
      </button>
    </th>
  );

  return (
    <section>
      <h3 className="rounded bg-[var(--chart-active)] py-3 text-center text-sm font-bold">Thống kê khối lượng theo giá</h3>
      <p className="flex justify-between border-b border-slate-700/60 py-2.5 text-sm font-bold tabular-nums">
        <span>KL: {short(total)}</span><span className="text-[#16c964]">M: {short(sum('buy'))}</span><span className="text-[#f31d5b]">B: {short(sum('sell'))}</span>
      </p>
      <div className="flex items-center justify-between gap-2 py-2">
        <p className="flex flex-wrap gap-x-3 text-sm">
          {PARTS.map(([k, label, c]) => <span key={k} style={{ color: c }}>■ {label}</span>)}
        </p>
        <select value={size} onChange={e => { setSize(Number(e.target.value)); setPage(0); }} aria-label="Số mức giá mỗi trang" className="rounded border border-slate-600 bg-[var(--chart-raise)] px-2 py-1.5 text-sm">
          {[10, 20, 50].map(n => <option key={n} value={n}>{n}</option>)}
          <option value={0}>Tất cả</option>
        </select>
      </div>
      <table className="w-full table-fixed text-sm tabular-nums">
        <colgroup><col className="w-20" /><col /><col className="w-16" /></colgroup>
        <thead className="bg-[var(--chart-raise)]">
          <tr>{head('price', 'Giá')}{head('total', 'Tổng')}<th className="py-2">%</th></tr>
        </thead>
        <tbody>
          {shown.map(r => (
            <tr key={r.price}>
              <td className="py-2 pl-3" style={{ color: color(r.price) }}>{+(r.price >= 1000 ? r.price / 1000 : r.price).toFixed(2)}</td>
              <td className="px-2">
                <span className="flex items-center gap-2">
                  <span className="w-14 shrink-0 -translate-y-1 text-right text-xs text-slate-400">{short(r.total)}</span>
                  <span className="flex h-4 flex-1">
                    {PARTS.map(([k, , c]) => !!r[k] && <span key={k} style={{ width: `${r[k] / max * 100}%`, background: c }} />)}
                  </span>
                </span>
              </td>
              <td className="pl-3">{(r.total / (total || 1) * 100).toFixed(2)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {pages > 1 && (
        <div className="flex items-center justify-center gap-3 py-2 pr-12 text-sm">
          <button disabled={!at} onClick={() => setPage(at - 1)} aria-label="Trang trước" className="rounded border border-slate-600 px-3 py-1 disabled:opacity-40">‹</button>
          <span>{at + 1}/{pages}</span>
          <button disabled={at === pages - 1} onClick={() => setPage(at + 1)} aria-label="Trang sau" className="rounded border border-slate-600 px-3 py-1 disabled:opacity-40">›</button>
        </div>
      )}
    </section>
  );
}
