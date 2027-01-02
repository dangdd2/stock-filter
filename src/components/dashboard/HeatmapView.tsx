"use client";

import { useEffect, useState } from 'react';
import { SlidersHorizontal } from 'lucide-react';
import Heatmap, { type HeatRow, type HeatSector } from '@/components/dashboard/Heatmap';
import { useJson } from '@/components/dashboard/useJson';
import { records } from '@/components/FundamentalExtras';
import { getSector } from '@/lib/sectors';
import type { ForeignByStock, Trade } from '@/app/api/heatmap-foreign/route';
import type { MarketInfo } from '@/app/api/heatmap-market/route';
import type { StockIndicatorResult, Watchlist } from '@/types';

const SCOPES = [['all', 'Tất cả'], ['floor', 'Sàn'], ['watchlist', 'Watchlist'], ['sector', 'Ngành']] as const;
const GROUPS = [['stock', 'Cổ phiếu'], ['sector', 'Ngành']] as const;
const SPANS = [[1, '1 ngày'], [5, '5 ngày'], [20, '20 ngày']] as const;
const METRICS = [['volume', 'Khối lượng GD'], ['value', 'Giá trị GD'], ['cap', 'Vốn hoá'], ['foreign', 'GDNN'], ['foreignNet', 'GDNN ròng'], ['prop', 'GDTD'], ['propNet', 'GDTD ròng']] as const;
const DEFAULTS = { scope: 'all' as (typeof SCOPES)[number][0], pick: '', group: 'stock' as (typeof GROUPS)[number][0], span: 1 as (typeof SPANS)[number][0], metric: 'value' as (typeof METRICS)[number][0] };
// tự doanh chỉ có nguồn theo từng mã nên giới hạn số mã phải tải
const PROP_LIMIT = 60;
// ngưỡng coi là trần / sàn: biên độ của sàn trừ sai số do làm tròn bước giá
const BAND = { HOSE: 6.7, HNX: 9.5, UPCOM: 14.3 };

const ty = (n: number) => n.toLocaleString('vi-VN', { maximumFractionDigits: 2 });
const propCache = new Map<string, Promise<Record<string, unknown>[]>>();
export const propRows = (ticker: string) => {
  let hit = propCache.get(ticker);
  if (!hit) {
    hit = fetch(`/api/fundamental/${ticker}/prop`).then(r => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`)))).then(j => records(j.data));
    hit.catch(() => propCache.delete(ticker));
    propCache.set(ticker, hit);
  }
  return hit;
};
const pick = (r: Record<string, unknown>, ...keys: string[]) => { const k = keys.find(k => typeof r[k] === 'number'); return k ? (r[k] as number) : 0; };

/** Tự doanh mua / bán (tỷ đồng) của các mã, cộng N phiên gần nhất. */
function useProp(tickers: string[], span: number) {
  const key = tickers.join();
  const [state, setState] = useState<{ key: string; stocks: Record<string, Trade>; done: number }>({ key: '', stocks: {}, done: 0 });
  useEffect(() => {
    if (!key) return;
    let alive = true;
    const list = key.split(','), stocks: Record<string, Trade> = {}, id = `${key}|${span}`;
    let next = 0, done = 0;
    const worker = async () => {
      while (alive && next < list.length) {
        const t = list[next++];
        const rows = await propRows(t).catch(() => []);
        // nguồn trả phiên mới nhất trước
        stocks[t] = rows.slice(0, span).reduce<Trade>((s, r) => ({ buy: s.buy + pick(r, 'GtMua', 'GTMua') / 1e9, sell: s.sell + pick(r, 'GtBan', 'GTBan') / 1e9 }), { buy: 0, sell: 0 });
        done++;
        if (alive && (done % 10 === 0 || done === list.length)) setState({ key: id, stocks: { ...stocks }, done });
      }
    };
    for (let i = 0; i < 6; i++) void worker();
    return () => { alive = false; };
  }, [key, span]);
  return state.key === `${key}|${span}` ? state : { key: '', stocks: {} as Record<string, Trade>, done: 0 };
}

interface Props { data: StockIndicatorResult[]; watchlists: Watchlist[]; full: boolean; onPick: (t: string) => void }

export default function HeatmapView({ data, watchlists, full, onPick }: Props) {
  const [f, setF] = useState(DEFAULTS);
  const [open, setOpen] = useState(false);
  const market = useJson<MarketInfo>('/api/heatmap-market');
  const isForeign = f.metric === 'foreign' || f.metric === 'foreignNet';
  const isProp = f.metric === 'prop' || f.metric === 'propNet';
  const net = f.metric === 'foreignNet' || f.metric === 'propNet';

  // lựa chọn con của phạm vi: sàn, watchlist hoặc ngành
  const options: [string, string][] =
    f.scope === 'floor' ? [['HOSE', 'HOSE'], ['HNX', 'HNX'], ['UPCOM', 'UPCoM']]
    : f.scope === 'watchlist' ? watchlists.map(w => [w.id, w.name])
    : f.scope === 'sector' ? [...new Set(data.map(d => getSector(d.ticker)))].sort().map(s => [s, s])
    : [];
  const chosen = options.some(([id]) => id === f.pick) ? f.pick : options[0]?.[0] ?? '';

  const inList = new Set(watchlists.find(w => w.id === chosen)?.tickers);
  const stocks = data.filter(d => !d.error && d.price > 0 && (
    f.scope === 'floor' ? market.data?.[d.ticker]?.floor === chosen
    : f.scope === 'watchlist' ? inList.has(d.ticker)
    : f.scope === 'sector' ? getSector(d.ticker) === chosen
    : true));

  const foreign = useJson<ForeignByStock>(`/api/heatmap-foreign?days=${f.span}`);
  const propTickers = isProp ? [...stocks].sort((a, b) => b.price * b.volume - a.price * a.volume).slice(0, PROP_LIMIT).map(d => d.ticker) : [];
  const prop = useProp(propTickers, f.span);

  // mỗi mã: độ lớn của ô (size), tiền mua trừ bán (flow), % giá trong khoảng đã chọn
  const rows = stocks.map(d => {
    const closes = d.closes6m ?? [], volumes = d.volumes6m ?? [];
    let pct = d.changePct ?? 0, volume = d.volume, value = d.price * d.volume / 1e9, change = d.change ?? null;
    if (f.span > 1) {
      const base = closes[closes.length - 1 - f.span];
      change = base ? d.price - base : null;
      pct = base ? (d.price / base - 1) * 100 : 0;
      volume = volumes.slice(-f.span).reduce((s, v) => s + v, 0);
      value = volumes.slice(-f.span).reduce((s, v, i) => s + v * (closes.slice(-f.span)[i] ?? d.price), 0) / 1e9;
    }
    const shares = market.data?.[d.ticker]?.shares;
    const trade = isForeign ? foreign.data?.stocks[d.ticker] : isProp ? prop.stocks[d.ticker] : undefined;
    const flow = trade ? trade.buy - trade.sell : 0;
    const size = f.metric === 'volume' ? volume : f.metric === 'value' ? value
      : f.metric === 'cap' ? (shares ? shares * d.price : d.marketCap ?? 0) / 1e9
      : !trade ? 0 : net ? Math.abs(flow) : trade.buy + trade.sell;
    const floor = market.data?.[d.ticker]?.floor;
    // biên độ chỉ áp dụng cho một phiên
    const limit: HeatRow['limit'] = f.span === 1 && floor && Math.abs(pct) >= BAND[floor] ? (pct > 0 ? 'ceil' : 'floor') : undefined;
    return { symbol: d.ticker, limit, sector: getSector(d.ticker), pct, price: d.price, change, volume, value: size, flow };
  }).filter(r => r.value > 0);

  const total = (items: { value: number }[]) => items.reduce((s, r) => s + r.value, 0);
  const average = (items: HeatRow[]) => items.reduce((s, r) => s + r.pct * r.value, 0) / (total(items) || 1);
  const box = (name: string, items: HeatRow[], color?: string): HeatSector => ({ name, items, value: total(items), pct: average(items), color });
  const names = [...new Set(rows.map(r => r.sector))];
  // xem theo ngành: mỗi ngành là một ô
  const tiles: (HeatRow & { sector: string; flow: number })[] = f.group === 'stock' ? rows : names.map(name => {
    const items = rows.filter(r => r.sector === name);
    const flow = items.reduce((s, r) => s + r.flow, 0);
    return { symbol: name, sector: 'Ngành', pct: average(items), price: 0, change: null, volume: items.reduce((s, r) => s + r.volume, 0), value: net ? Math.abs(flow) : total(items), flow };
  }).filter(r => r.value > 0);

  let sectors: HeatSector[];
  if (net) {
    const side = (label: string, items: typeof tiles, color: string) => box(`${label} ${ty(total(items))} Tỷ`, items, color);
    sectors = [side('MUA', tiles.filter(r => r.flow > 0), '#0ea65b'), side('BÁN', tiles.filter(r => r.flow < 0), '#e0354d')];
  } else if (f.group === 'sector') sectors = [box('Ngành', tiles)];
  else sectors = names.map(name => box(name, tiles.filter(r => r.sector === name))).sort((a, b) => b.value - a.value);
  sectors = sectors.filter(s => s.value > 0);

  const click = (symbol: string) => {
    if (f.group === 'stock') return onPick(symbol);
    setF({ ...f, group: 'stock', scope: 'sector', pick: symbol }); // bấm ô ngành: xem cổ phiếu trong ngành
  };

  const loading = (isForeign && !foreign.data && !foreign.failed) || (isProp && prop.done < propTickers.length) || (f.scope === 'floor' && !market.data && !market.failed);
  const failed = (isForeign && foreign.failed) || (f.scope === 'floor' && market.failed);
  const metric = METRICS.find(m => m[0] === f.metric)![1];
  const note = [
    isForeign && foreign.data ? `${foreign.data.sessions} phiên đến ${foreign.data.to.split('-').reverse().join('/')}` : '',
    isProp ? `Tự doanh: ${propTickers.length} mã thanh khoản nhất trong phạm vi` : '',
    isForeign || isProp || f.metric === 'value' || f.metric === 'cap' ? 'Giá trị: tỷ đồng' : '',
  ].filter(Boolean).join('. ');

  const changed = (['scope', 'group', 'span', 'metric'] as const).some(k => f[k] !== DEFAULTS[k]);

  const chips = <T extends string | number>(title: string, list: readonly (readonly [T, string])[], value: T, set: (v: T) => void) => (
    <fieldset>
      <legend className="mb-1.5 text-xs font-semibold text-slate-400">{title}</legend>
      <div className="flex flex-wrap gap-1 rounded-xl bg-slate-800 p-1">
        {list.map(([id, label]) => (
          <button key={id} onClick={() => set(id)} aria-pressed={value === id}
            className={`flex-auto rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${value === id ? 'bg-violet-600 text-white shadow' : 'text-slate-300 hover:bg-slate-700'}`}>{label}</button>
        ))}
      </div>
    </fieldset>
  );

  return (
    <div className="space-y-1.5">
      <div className="relative">
        {sectors.length
          ? <Heatmap sectors={sectors} full={full} onPick={click} />
          : <p role="status" className={`flex items-center justify-center text-sm text-slate-400 ${full ? 'h-[calc(100dvh-11.5rem)] min-h-[480px]' : 'h-[640px]'}`}>
              {failed ? 'Không lấy được dữ liệu cho lựa chọn này.' : loading ? 'Đang tải dữ liệu...' : 'Không có mã nào khớp bộ lọc.'}
            </p>}
        {open && <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />}
        <button onClick={() => setOpen(o => !o)} aria-expanded={open} aria-label="Bộ lọc bản đồ nhiệt" title={`Bộ lọc: ${metric}, ${f.span} ngày`}
          className="absolute bottom-3 left-3 z-50 flex h-10 w-10 items-center justify-center rounded-xl border border-white/20 bg-black/55 text-white shadow-lg backdrop-blur-md transition hover:bg-black/75">
          <SlidersHorizontal size={17} />
          {changed && <span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-violet-400 ring-2 ring-slate-900" />}
        </button>
        {open && (
          <div role="dialog" aria-label="Bộ lọc" onKeyDown={e => e.key === 'Escape' && setOpen(false)}
            className="thin-scroll absolute bottom-16 left-3 z-50 max-h-[min(70dvh,560px)] w-[320px] space-y-3 overflow-y-auto rounded-2xl border border-slate-700 bg-slate-900/95 p-3 shadow-2xl backdrop-blur-md">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold">Bộ lọc</h3>
              <button onClick={() => setF(DEFAULTS)} disabled={!changed} className="text-xs font-semibold text-violet-300 disabled:opacity-40">Đặt lại</button>
            </div>
            {chips('Phạm vi', SCOPES, f.scope, scope => setF({ ...f, scope, pick: '' }))}
            {f.scope !== 'all' && (
              <select value={chosen} onChange={e => setF({ ...f, pick: e.target.value })} aria-label="Chọn trong phạm vi" className="w-full rounded-lg border border-slate-700 bg-slate-800 px-2 py-1.5 text-xs">
                {options.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
              </select>
            )}
            {chips('Hiển thị theo', GROUPS, f.group, group => setF({ ...f, group }))}
            {chips('Khoảng thời gian', SPANS, f.span, span => setF({ ...f, span }))}
            {chips('Dữ liệu', METRICS, f.metric, m => setF({ ...f, metric: m }))}
          </div>
        )}
      </div>
      {(note || (isProp && loading)) && <p className="text-xs text-slate-400">{isProp && loading ? `Đang tải tự doanh ${prop.done}/${propTickers.length}...` : note}</p>}
    </div>
  );
}
