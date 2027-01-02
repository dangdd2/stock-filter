"use client";

import { useState } from 'react';
import { FilePlus } from 'lucide-react';
import css from './StockFilter.module.css';
import { FIELD_META, extractField, type FieldKey } from '@/lib/screener';
import { getSector } from '@/lib/sectors';
import { MASTER_ID } from '@/types';
import type { UseWatchlistsReturn } from '@/hooks/useWatchlists';
import type { StockIndicatorResult as Stock } from '@/types';

export type Names = { names: Record<string, string>; floors: Record<string, string> };
type Value = number | string | null;
/** kind: pct = tô màu tăng/giảm, num = số thường. Cột không có `get` là chưa có dữ liệu. */
export type Column = { label: string; get?: (s: Stock) => Value; kind?: 'pct' };

const avg = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
const last = (a: number[] | undefined, n: number) => (a && a.length >= n ? a.slice(-n) : null);
const vs = (a: number | null | undefined, b: number | null | undefined) => (a != null && b ? (a / b - 1) * 100 : null);
const sma = (n: number): Column => ({ label: `Giá vs SMA${n}`, kind: 'pct', get: s => { const a = last(s.closes6m, n); return a && vs(s.price, avg(a)); } });
const range = (n: number): Column => ({
  label: `Giá vs phạm vi ${n}D (%)`, get: s => {
    const h = last(s.highs6m, n), l = last(s.lows6m, n);
    if (!h || !l) return null;
    const lo = Math.min(...l), hi = Math.max(...h);
    return hi > lo ? ((s.price - lo) / (hi - lo)) * 100 : null;
  },
});
const volAvg = (n: number): Column => ({ label: `KLTB ${n}D (cp)`, get: s => { const a = last(s.volumes6m, n); return a && avg(a); } });
const field = (k: FieldKey, label = FIELD_META[k].label): Column => ({ label, get: s => extractField(s, k), kind: k.startsWith('change') || k.startsWith('distFrom') ? 'pct' : undefined });
const none = (...labels: string[]): Column[] => labels.map(label => ({ label }));
const price = field('price', 'Giá (VND)');

export const TABS = ['Tiêu chí đã chọn', 'Thông tin chung', 'Định giá', 'Cơ bản', 'Biến động giá', 'Phạm vi giá', 'Thanh khoản', 'Chỉ báo kỹ thuật', 'System'] as const;
export type Tab = (typeof TABS)[number];

export function columnsOf(tab: Tab, chosen: FieldKey[], info: Names | null): Column[] {
  const industry: Column = { label: 'Ngành', get: s => getSector(s.ticker) };
  const floor: Column = { label: 'Sàn', get: s => info?.floors[s.ticker] || null };
  switch (tab) {
    case 'Tiêu chí đã chọn': return [industry, floor, ...chosen.map(k => field(k))];
    case 'Thông tin chung': return [industry, floor, { label: 'Tên công ty', get: s => info?.names[s.ticker] || null }, field('marketCapB', 'Vốn hoá TT (tỷ)'),
      { label: 'SLCP lưu hành (cp)', get: s => (s.marketCap && s.price ? s.marketCap / s.price : null) }, ...none('Vốn điều lệ (tỷ)', '% freefloat', '% room NN còn lại', 'GDNN ròng (tỷ)')];
    case 'Định giá': return [field('eps', 'EPS (VND)'), field('pe', 'P/E (lần)'), { label: 'BVPS (VND)', get: s => s.bookValue ?? null },
      { label: 'P/B (lần)', get: s => (s.bookValue ? s.price / s.bookValue : null) }, ...none('Tăng trưởng EPS (%)', 'Tăng trưởng BVPS (%)')];
    case 'Cơ bản': return none('Doanh thu thuần', 'Tăng trưởng DTT (%)', 'LNST', 'Tăng trưởng LNST (%)', 'Biên LN ròng (%)', 'ROE (%)', 'ROA (%)');
    case 'Biến động giá': return [price, field('changePct', 'Thay đổi 1D (%)'), field('consecutiveUp'), field('consecutiveDown'), field('change1w', '1W (%)'),
      { label: '2W (%)', kind: 'pct', get: s => vs(s.price, s.closes6m?.at(-11)) }, field('change1m', '1M (%)'), field('change3m', '3M (%)'), field('change6m', '6M (%)'), ...none('1Y (%)')];
    case 'Phạm vi giá': return [price, range(10), range(20), range(50), { label: 'Giá với đỉnh 52W (%)', kind: 'pct', get: s => vs(s.price, s.high52w) },
      { label: 'Giá với đáy 52W (%)', kind: 'pct', get: s => vs(s.price, s.low52w) }];
    case 'Thanh khoản': return [{ label: 'KLGD 1D (cp)', get: s => s.volume }, volAvg(5), volAvg(10), volAvg(20), volAvg(50),
      field('relVolume', 'KLGD vs KLTB 20D (lần)'), { label: 'GTGD 1D (tỷ, ước tính)', get: s => (s.price * s.volume) / 1e9 }];
    case 'Chỉ báo kỹ thuật': return [price, sma(10), sma(20), sma(50), sma(100), ...none('Giá vs SMA200'),
      { label: 'RSI (14)', get: s => (s.rsi == null ? null : s.rsi > 70 ? 'Vùng quá mua' : s.rsi < 30 ? 'Vùng quá bán' : 'Vùng trung tính') },
      { label: 'MACD vs Signal', get: s => (s.macd == null || s.macdSignal == null ? null : s.macd > s.macdSignal ? 'Trên' : 'Dưới') },
      { label: 'Giá vs Bollinger', get: s => (s.bbUpper == null || s.bbLower == null || s.bbMiddle == null ? null : s.price > s.bbUpper ? 'Trên dải trên' : s.price < s.bbLower ? 'Dưới dải dưới' : s.price >= s.bbMiddle ? 'Nửa trên' : 'Nửa dưới') }];
    case 'System': return none('Điểm 4M', 'Điểm CANSLIM', 'RS-S', 'RS-M', 'RS-L', 'RS Ngành', 'Trạng thái RRG');
  }
}

const COLORS: Record<string, string> = { 'Vùng quá mua': '#f43f5e', 'Vùng quá bán': '#22c55e', 'Vùng trung tính': '#fb923c', 'Trên': '#22c55e', 'Dưới': '#f43f5e' };
const color = (v: Value, kind?: 'pct') => typeof v === 'string' ? COLORS[v] : v == null ? '#fb923c' : kind !== 'pct' ? undefined : v > 0 ? '#22c55e' : v < 0 ? '#f43f5e' : '#fb923c';
const text = (v: Value, kind?: 'pct') => v == null ? '--' : typeof v === 'string' ? v : `${v.toLocaleString('en-US', { maximumFractionDigits: 2 })}${kind ? '%' : ''}`;
const SIZE = 20;

export default function StockFilterTable({ rows, columns, wl, selected, onPick }: { rows: Stock[]; columns: Column[]; wl: UseWatchlistsReturn; selected?: string; onPick: (t: string) => void }) {
  const [page, setPage] = useState(0);
  const [sort, setSort] = useState<{ i: number; dir: 1 | -1 }>({ i: -1, dir: 1 });
  const [checked, setChecked] = useState<string[]>([]);
  const [menu, setMenu] = useState<string | null>(null);

  const get = sort.i < 0 ? (s: Stock) => s.ticker : columns[sort.i]?.get;
  const sorted = [...rows].sort((a, b) => {
    const x = get?.(a) ?? null, y = get?.(b) ?? null;
    if (x == null || y == null) return x == null ? (y == null ? 0 : 1) : -1;
    return sort.dir * (typeof x === 'number' ? x - (y as number) : x.localeCompare(y as string));
  });
  const pages = Math.max(1, Math.ceil(rows.length / SIZE));
  const at = Math.min(page, pages - 1);
  const shown = sorted.slice(at * SIZE, (at + 1) * SIZE);
  const sortBy = (i: number) => { setSort({ i, dir: sort.i === i && sort.dir === 1 ? -1 : 1 }); setPage(0); };
  const add = (id: string, tickers: string[]) => {
    wl.setWatchlists(prev => prev.map(w => (w.id === id ? { ...w, tickers: [...new Set([...w.tickers, ...tickers])] } : w)));
    setMenu(null);
  };
  const targets = (ticker: string) => (checked.includes(ticker) ? checked : [ticker]);
  const lists = wl.watchlists.filter(w => w.id !== MASTER_ID);

  return (
    <div>
      <div className="overflow-x-auto rounded-b-lg border border-slate-700">
        <table className="w-full whitespace-nowrap text-xs">
          <thead className="bg-slate-800">
            <tr>
              <th className="p-2"><input type="checkbox" aria-label="Chọn cả trang" checked={!!shown.length && shown.every(s => checked.includes(s.ticker))}
                onChange={e => setChecked(e.target.checked ? [...new Set([...checked, ...shown.map(s => s.ticker)])] : checked.filter(t => !shown.some(s => s.ticker === t)))} /></th>
              <th className="cursor-pointer p-2" onClick={() => sortBy(-1)}>Mã CK ↕</th>
              {columns.map((c, i) => <th key={c.label} title={c.get ? undefined : 'Chưa có dữ liệu'} className="cursor-pointer border-l border-slate-700 p-2" onClick={() => c.get && sortBy(i)}>{c.label} ↕</th>)}
            </tr>
          </thead>
          <tbody>
            {shown.map(s => (
              <tr key={s.ticker} onClick={() => onPick(s.ticker)} className={`cursor-pointer border-t border-slate-700 hover:brightness-150 ${selected === s.ticker ? 'bg-slate-800' : ''}`}>
                <td className="p-2 text-center" onClick={e => e.stopPropagation()}><input type="checkbox" aria-label={`Chọn ${s.ticker}`} checked={checked.includes(s.ticker)} onChange={() => setChecked(checked.includes(s.ticker) ? checked.filter(t => t !== s.ticker) : [...checked, s.ticker])} /></td>
                <td className="relative p-2" onClick={e => e.stopPropagation()}>
                  <button className="w-10 font-bold text-violet-400" onClick={() => onPick(s.ticker)}>{s.ticker}</button>
                  <button aria-label={`Thêm ${s.ticker} vào Watchlist`} title="Thêm vào Watchlist" className="ml-2 align-middle text-fuchsia-500" onClick={() => setMenu(menu === s.ticker ? null : s.ticker)}><FilePlus size={15} /></button>
                  {menu === s.ticker && (
                    <div className={`${css.box} absolute left-full top-0 z-10 border border-violet-500 text-left`}>
                      <b>Thêm {targets(s.ticker).length > 1 ? `${checked.length} mã` : s.ticker} vào</b>
                      {lists.map(w => <button key={w.id} className="block w-full py-1 text-left hover:text-violet-400" onClick={() => add(w.id, targets(s.ticker))}>{w.name}{w.tickers.includes(s.ticker) ? ' ✓' : ''}</button>)}
                      {!lists.length && <p>Chưa có watchlist riêng</p>}
                    </div>
                  )}
                </td>
                {columns.map(c => { const v = c.get?.(s) ?? null; return <td key={c.label} className={`border-l border-slate-700 p-2 ${typeof v === 'number' ? 'text-right tabular-nums' : 'text-center'}`} style={{ color: color(v, c.kind) }}>{text(v, c.kind)}</td>; })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap items-center gap-1 pt-2 text-xs">
        <button className={css.btn} aria-label="Trang trước" disabled={!at} onClick={() => setPage(at - 1)}>‹</button>
        <span className="px-2">Trang <b>{at + 1}</b> / {pages}</span>
        <button className={css.btn} aria-label="Trang sau" disabled={at >= pages - 1} onClick={() => setPage(at + 1)}>›</button>
      </div>
    </div>
  );
}
