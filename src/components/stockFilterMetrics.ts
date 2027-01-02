import { useEffect, useState } from 'react';
import { FIELD_META, extractField, type FieldKey } from '@/lib/screener';
import { series, type Data } from '@/lib/fundamental';
import type { FinancialsData } from '@/app/api/financials/[ticker]/route';
import { WANTED, type Row } from '@/lib/vietcapFigures';
import { scorecards, total } from '@/lib/scorecard';
import { getSector } from '@/lib/sectors';
import type { StockIndicatorResult as Stock } from '@/types';

type Num = number | null;
export type Ctx = { fin: Map<string, Record<string, Num>>; rs: Map<string, Record<string, Num>> };
type Extra = { label: string; unit: string; get: (s: Stock, c: Ctx) => Num };
export const EXTRA: Record<string, Extra> = {};
const add = (id: string, unit: string, get: Extra['get'], label = id.replace('|', ' - ')) => { EXTRA[id] = { label, unit, get }; };

const avg = (a: number[] | undefined, n: number) => (a && a.length >= n ? a.slice(-n).reduce((x, y) => x + y, 0) / n : null);
const vs = (a: Num | undefined, b: Num | undefined) => (a != null && b ? (a / b - 1) * 100 : null);
const values = (s: Stock) => s.closes6m?.map((c, i) => (c * (s.volumes6m?.[i] ?? 0)) / 1e9);

for (const n of [10, 20, 50, 100]) add(`Giá vs SMA${n}`, '%', s => vs(s.price, avg(s.closes6m, n)));
for (const [a, b] of [[10, 20], [10, 50], [10, 100], [20, 50], [20, 100], [50, 100]]) add(`SMA${a} vs SMA${b}`, '%', s => vs(avg(s.closes6m, a), avg(s.closes6m, b)));
for (const n of [3, 5, 10, 20, 50]) {
  if (n !== 20) {
    add(`KLTB ${n}D`, 'cp', s => avg(s.volumes6m, n));
    add(`KLGD vs KLTB ${n}D`, 'lần', s => { const a = avg(s.volumes6m, n); return a ? s.volume / a : null; });
  }
  add(`GTTB ${n}D`, 'tỷ', s => avg(values(s), n));
  add(`GTGD vs GTTB ${n}D`, 'lần', s => { const a = avg(values(s), n); return a ? (s.price * s.volume) / 1e9 / a : null; });
}
add('GTGD 1D', 'tỷ', s => (s.price * s.volume) / 1e9);
for (const n of [10, 20, 50]) add(`Giá vs phạm vi ${n}D`, '%', s => {
  const h = s.highs6m?.slice(-n), l = s.lows6m?.slice(-n);
  if (!h?.length || !l?.length) return null;
  const lo = Math.min(...l), hi = Math.max(...h);
  return hi > lo ? ((s.price - lo) / (hi - lo)) * 100 : null;
});
add('Đỉnh 52W', 'VND', s => s.high52w ?? null);
add('Đáy 52W', 'VND', s => s.low52w ?? null);
add('Giá với đỉnh 52W', '%', s => vs(s.price, s.high52w));
add('Giá với đáy 52W', '%', s => vs(s.price, s.low52w));
add('Biến động giá 3D', '%', s => vs(s.price, s.closes6m?.at(-4)));
add('Biến động giá 2W', '%', s => vs(s.price, s.closes6m?.at(-11)));
add('Đường MACD vs đường Signal', '', s => (s.macd != null && s.macdSignal != null ? s.macd - s.macdSignal : null));

const money = ['Doanh thu thuần', 'LNST', 'EPS', 'BVPS', 'Biên LN ròng', 'ROE', 'ROA', 'Tăng trưởng EPS', 'Tăng trưởng DTT', 'Tăng trưởng LNST', 'Tăng trưởng BVPS'];
export const FIN_IDS = new Set<string>(['Điểm 4M', 'Điểm CANSLIM', 'Thay đổi điểm 4M gần đây', 'Thay đổi điểm Canslim gần đây']);
for (const name of money) for (const p of ['Quý', 'Năm', 'TTM']) FIN_IDS.add(`${name}|${p}`);
for (const id of FIN_IDS) add(id, /Tăng trưởng|Biên|RO/.test(id) ? '%' : /Điểm|điểm/.test(id) ? '' : /EPS|BVPS/.test(id) ? 'VND' : 'tỷ', (s, c) => c.fin.get(s.ticker)?.[id] ?? null);

// RS: thứ hạng phần trăm (0–100) của mức tăng giá trong rổ; S = 1 tháng, M = 3 tháng, L = 6 tháng
const RS_IDS = ['RS-S Cổ phiếu', 'RS-M Cổ phiếu', 'RS-L Cổ phiếu', 'RS Ngành'];
for (const id of RS_IDS) add(id, '', (s, c) => c.rs.get(s.ticker)?.[id] ?? null);
export function relativeStrength(data: Stock[]): Ctx['rs'] {
  const out: Ctx['rs'] = new Map(data.map(s => [s.ticker, {}]));
  (['change1m', 'change3m', 'change6m'] as const).forEach((k, i) => {
    const ranked = data.filter(s => s[k] != null).sort((a, b) => a[k]! - b[k]!);
    ranked.forEach((s, r) => { out.get(s.ticker)![RS_IDS[i]] = (r / Math.max(1, ranked.length - 1)) * 100; });
  });
  const bySector = Map.groupBy(data, s => getSector(s.ticker));
  for (const group of bySector.values()) {
    const v = group.map(s => out.get(s.ticker)!['RS-M Cổ phiếu']).filter((x): x is number => x != null);
    for (const s of group) out.get(s.ticker)!['RS Ngành'] = v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
  }
  return out;
}

function figures(d: Data): Record<string, Num> {
  const at = (r: Row) => Number(r.yearReport) * 4 + Number(r.lengthReport);
  const q = [...d.income.rows].filter(r => Number(r.lengthReport) <= 4).sort((a, b) => at(a) - at(b));
  const n = q.length - 1;
  const rev = series(d.income, WANTED.revenue, q), profit = series(d.income, WANTED.profit, q), eps = series(d.income, WANTED.eps, q, 1);
  const assets = series(d.balance, [/^tổng (cộng )?tài sản/], q), equity = series(d.balance, [/^vốn chủ sở hữu/], q);
  const capital = series(d.balance, [/^vốn góp của chủ sở hữu|^vốn điều lệ/, /^cổ phiếu phổ thông/], q);
  const sum = (a: Num[], end: number) => { const p = a.slice(end - 3, end + 1); return end >= 3 && p.every(v => v != null) ? p.reduce<number>((x, y) => x + y!, 0) : null; };
  // "Năm": năm dương lịch gần nhất đã đủ quý 4
  const y = q.findLastIndex(r => Number(r.lengthReport) === 4);
  const out: Record<string, Num> = {};
  for (const [p, end, flow] of [['Quý', n, false], ['Năm', y, true], ['TTM', n, true]] as const) {
    const read = (a: Num[], i: number) => (i < 0 ? null : flow ? sum(a, i) : a[i] ?? null);
    const bv = (i: number) => (equity[i] != null && capital[i] ? (equity[i]! / capital[i]!) * 10000 : null);
    const pct = (a: Num, b: Num) => (a != null && b ? (a / b) * 100 : null);
    const grow = (now: Num, old: Num) => (now != null && old ? ((now - old) / Math.abs(old)) * 100 : null);
    const old = end - 4;
    const set = (name: string, v: Num) => { out[`${name}|${p}`] = v; };
    set('Doanh thu thuần', read(rev, end)); set('LNST', read(profit, end)); set('EPS', read(eps, end)); set('BVPS', bv(end));
    set('Tăng trưởng DTT', grow(read(rev, end), read(rev, old))); set('Tăng trưởng LNST', grow(read(profit, end), read(profit, old)));
    set('Tăng trưởng EPS', grow(read(eps, end), read(eps, old))); set('Tăng trưởng BVPS', grow(bv(end), bv(old)));
    set('Biên LN ròng', pct(read(profit, end), read(rev, end)));
    set('ROE', pct(read(profit, end), equity[end] ?? null)); set('ROA', pct(read(profit, end), assets[end] ?? null));
  }
  const last = d.income.rows.length - 1;
  scorecards(d).forEach((b, i) => {
    const now = total(b, last), before = last > 0 ? total(b, last - 1) : null;
    out[i === 0 ? 'Điểm 4M' : 'Điểm CANSLIM'] = now;
    out[i === 0 ? 'Thay đổi điểm 4M gần đây' : 'Thay đổi điểm Canslim gần đây'] = now != null && before != null ? now - before : null;
  });
  return out;
}

const cache: Ctx['fin'] = new Map();
/** Tải báo cáo tài chính từng mã (4 mã một lúc), chỉ khi có tiêu chí cần đến. */
export function useFinancials(tickers: string[], needed: boolean) {
  const [done, setDone] = useState(0);
  const key = tickers.join();
  useEffect(() => {
    if (!needed) return;
    let stop = false;
    const queue = key.split(',').filter(t => t && !cache.has(t));
    const work = async () => {
      for (let t = queue.shift(); t && !stop; t = queue.shift()) {
        try {
          const res = await fetch(`/api/financials/${t}`);
          if (res.ok) cache.set(t, figures(((await res.json()) as FinancialsData).quarterly));
        } catch (e) { console.warn('Không tải được BCTC', t, e); }
        if (!stop) setDone(d => d + 1);
      }
    };
    for (let i = 0; i < 4; i++) work();
    return () => { stop = true; };
  }, [key, needed]);
  return { fin: cache, done, loaded: tickers.filter(t => cache.has(t)).length };
}

export const meta = (id: string) => (id in FIELD_META ? FIELD_META[id as FieldKey] : EXTRA[id]);
export const value = (s: Stock, id: string, c: Ctx): Num => (id in FIELD_META ? extractField(s, id as FieldKey) : EXTRA[id]?.get(s, c) ?? null);
