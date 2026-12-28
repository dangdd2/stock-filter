"use client";

import { useEffect, useRef, useState } from 'react';
import { CandlestickSeries, AreaSeries, HistogramSeries, LineSeries, PriceScaleMode, createChart, type UTCTimestamp } from 'lightweight-charts';
import { Camera, Maximize, Minus, Plus, Trash2, TrendingUp, X } from 'lucide-react';
import { tone } from '@/lib/treemap';
import type { StockIndicatorResult } from '@/types';

type Bar = { time: number; open: number; high: number; low: number; close: number; volume: number };
type Point = { time: number; price: number };
type Line = [Point] | [Point, Point]; // 1 điểm: đường ngang, 2 điểm: đường xu hướng

const RANGES = [['1T', 22], ['3T', 66], ['6T', 130], ['1N', 250], ['2N', 0]] as const;
const num = (n: number) => n.toLocaleString('vi-VN', { maximumFractionDigits: 2 });
const load = <T,>(key: string, def: T): T => {
  try { return JSON.parse(localStorage.getItem(key) ?? '') as T; } catch { return def; }
};
const save = (key: string, v: unknown) => { try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* bộ nhớ bị chặn */ } };

/** Gộp nến ngày thành nến tuần (bắt đầu thứ Hai) hoặc tháng. */
function group(bars: Bar[], frame: 'D' | 'W' | 'M') {
  if (frame === 'D') return bars;
  const out = new Map<string, Bar>();
  for (const b of bars) {
    const d = new Date(b.time * 1000);
    const key = frame === 'M' ? `${d.getUTCFullYear()}-${d.getUTCMonth()}` : String(Math.floor((b.time / 86400 + 3) / 7));
    const g = out.get(key);
    if (!g) out.set(key, { ...b });
    else Object.assign(g, { high: Math.max(g.high, b.high), low: Math.min(g.low, b.low), close: b.close, volume: g.volume + b.volume });
  }
  return [...out.values()];
}

const sma = (bars: Bar[], n: number) => bars.slice(n - 1).map((b, i) => ({
  time: b.time as UTCTimestamp, value: bars.slice(i, i + n).reduce((s, x) => s + x.close, 0) / n,
}));

const btn = (on = false) => `rounded-md px-2 py-1 text-xs font-semibold ${on ? 'bg-violet-600 text-white' : 'text-slate-400 hover:bg-slate-700'}`;

export default function ProChart({ data, watchlist }: { data: StockIndicatorResult[]; watchlist: string[] }) {
  const [tabs, setTabs] = useState<string[]>(() => load('prochart:tabs', [watchlist[0] ?? 'VCB']));
  const [symbol, setSymbol] = useState(() => tabs[0] ?? 'VCB');
  const [query, setQuery] = useState('');
  const [bars, setBars] = useState<{ symbol: string; list: Bar[]; error?: boolean }>({ symbol: '', list: [] });
  const [frame, setFrame] = useState<'D' | 'W' | 'M'>('D');
  const [area, setArea] = useState(false);
  const [log, setLog] = useState(false);
  const [range, setRange] = useState(130);
  const [tool, setTool] = useState<'none' | 'h' | 'trend'>('none');
  const [start, setStart] = useState<Point | null>(null);
  const [drawings, setDrawings] = useState<Record<string, Line[]>>(() => load('prochart:lines', {}));
  const [side, setSide] = useState<'info' | 'list'>('info');
  const [hover, setHover] = useState<Bar | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const shot = useRef<() => void>(() => {});
  const click = useRef<(p: Point) => void>(() => {});

  useEffect(() => { save('prochart:tabs', tabs); }, [tabs]);
  useEffect(() => { save('prochart:lines', drawings); }, [drawings]);
  useEffect(() => {
    let alive = true;
    fetch(`/api/chart/${symbol}?range=2y`)
      .then(r => (r.ok ? r.json() : Promise.reject(r.status)))
      .then((list: Bar[]) => { if (alive) setBars({ symbol, list }); })
      .catch(() => { if (alive) setBars({ symbol, list: [], error: true }); });
    return () => { alive = false; };
  }, [symbol]);

  useEffect(() => {
    click.current = p => {
      if (tool === 'none') return;
      if (tool === 'trend' && !start) { setStart(p); return; }
      if (start && start.time === p.time) return;
      const line: Line = tool === 'h' ? [p] : [start!, p].sort((a, b) => a.time - b.time) as [Point, Point];
      setDrawings(d => ({ ...d, [symbol]: [...(d[symbol] ?? []), line] }));
      setStart(null); setTool('none');
    };
  });

  const lines = drawings[symbol];
  useEffect(() => {
    if (!box.current || bars.symbol !== symbol || !bars.list.length) return;
    const list = group(bars.list, frame);
    const chart = createChart(box.current, {
      autoSize: true,
      layout: { background: { color: '#0f172a' }, textColor: '#94a3b8' },
      grid: { vertLines: { color: '#1e293b' }, horzLines: { color: '#1e293b' } },
      rightPriceScale: { mode: log ? PriceScaleMode.Logarithmic : PriceScaleMode.Normal },
    });
    const at = (b: Bar) => b.time as UTCTimestamp;
    const main = area
      ? chart.addSeries(AreaSeries, { lineColor: '#a855f7', topColor: '#a855f766', bottomColor: '#a855f700' })
      : chart.addSeries(CandlestickSeries, { upColor: '#10b981', downColor: '#f43f5e', wickUpColor: '#10b981', wickDownColor: '#f43f5e', borderVisible: false });
    main.setData(list.map(b => ({ time: at(b), open: b.open, high: b.high, low: b.low, close: b.close, value: b.close })));
    const vol = chart.addSeries(HistogramSeries, { priceScaleId: 'vol', priceFormat: { type: 'volume' }, lastValueVisible: false, priceLineVisible: false });
    vol.setData(list.map(b => ({ time: at(b), value: b.volume, color: b.close >= b.open ? '#10b98166' : '#f43f5e66' })));
    chart.priceScale('vol').applyOptions({ scaleMargins: { top: 0.8, bottom: 0 } });
    const quiet = { lineWidth: 1 as const, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false };
    chart.addSeries(LineSeries, { ...quiet, color: '#f59e0b' }).setData(sma(list, 20));
    chart.addSeries(LineSeries, { ...quiet, color: '#38bdf8' }).setData(sma(list, 50));
    for (const [a, b] of lines ?? []) {
      if (!b) { main.createPriceLine({ price: a.price, color: '#e879f9', lineWidth: 1 }); continue; }
      // điểm vẽ ở khung khác được dời về nến gần nhất, tránh chèn mốc thời gian lạ
      const snap = (t: number) => at([...list].reverse().find(x => x.time <= t) ?? list[0]);
      const from = snap(a.time), to = snap(b.time);
      if (from !== to) chart.addSeries(LineSeries, { ...quiet, lineWidth: 2, color: '#e879f9' }).setData([{ time: from, value: a.price }, { time: to, value: b.price }]);
    }
    if (range && frame === 'D') chart.timeScale().setVisibleLogicalRange({ from: list.length - range, to: list.length + 3 });
    else chart.timeScale().fitContent();
    chart.subscribeClick(p => {
      const price = p.point ? main.coordinateToPrice(p.point.y) : null;
      if (price != null && p.time != null) click.current({ time: p.time as number, price });
    });
    chart.subscribeCrosshairMove(p => setHover(list.find(b => b.time === p.time) ?? null));
    shot.current = () => {
      const a = document.createElement('a');
      a.href = chart.takeScreenshot().toDataURL(); a.download = `${symbol}.png`; a.click();
    };
    return () => { shot.current = () => {}; chart.remove(); };
  }, [bars, symbol, frame, area, log, range, lines]);

  const open = (t: string) => {
    setTabs(x => (x.includes(t) ? x : [...x, t].slice(-6)));
    setSymbol(t); setStart(null); setHover(null);
  };
  const close = (t: string) => {
    const rest = tabs.filter(x => x !== t);
    setTabs(rest);
    if (t === symbol) open(rest[0]);
  };

  const info = data.find(d => d.ticker === symbol);
  const own = bars.symbol === symbol ? bars.list : [];
  const last = own[own.length - 1], prev = own[own.length - 2];
  const diff = last && prev ? last.close - prev.close : 0;
  const shown = hover ?? group(own, frame).at(-1);
  const year = own.slice(-250);
  const stats: [string, string][] = last ? [
    ['Mở cửa', num(last.open)], ['Cao nhất', num(last.high)], ['Thấp nhất', num(last.low)], ['Khối lượng', num(last.volume)],
    ['Đỉnh 52 tuần', num(Math.max(...year.map(b => b.high)))], ['Đáy 52 tuần', num(Math.min(...year.map(b => b.low)))],
    ['RSI (14)', info?.rsi != null ? num(info.rsi) : '—'], ['P/E', info?.pe != null ? num(info.pe) : '—'], ['EPS', info?.eps != null ? num(info.eps) : '—'],
  ] : [];

  return (
    <div ref={root} className="grid gap-2 bg-slate-900 lg:grid-cols-[minmax(0,1fr)_300px]">
      <section className="flex h-[calc(100dvh-7rem)] min-h-[480px] flex-col overflow-hidden rounded-xl border border-violet-500/40 bg-slate-900 shadow-[0_0_30px_-8px_#a855f7]">
        <div className="flex flex-wrap items-center gap-1 border-b border-slate-800 bg-violet-950/40 px-2 py-1.5">
          {tabs.map(t => (
            <span key={t} className={`flex items-center rounded-md ${t === symbol ? 'bg-slate-700' : ''}`}>
              <button onClick={() => open(t)} className="px-2 py-1 text-sm font-bold">{t}</button>
              {tabs.length > 1 && <button onClick={() => close(t)} aria-label={`Đóng ${t}`} className="pr-1 text-slate-400"><X size={12} /></button>}
            </span>
          ))}
          <form className="flex items-center gap-1" onSubmit={e => { e.preventDefault(); const t = query.trim().toUpperCase(); if (/^[A-Z0-9]{3,10}$/.test(t)) { open(t); setQuery(''); } }}>
            <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Thêm mã" aria-label="Thêm mã" className="w-24 rounded-md bg-slate-800 px-2 py-1 text-xs uppercase" />
            <button aria-label="Mở mã" className={btn()}><Plus size={14} /></button>
          </form>
        </div>
        <div className="flex flex-wrap items-center gap-1 border-b border-slate-800 px-2 py-1">
          {(['D', 'W', 'M'] as const).map(f => <button key={f} onClick={() => setFrame(f)} className={btn(frame === f)}>{f}</button>)}
          <button onClick={() => setArea(a => !a)} className={btn()}>{area ? 'Vùng' : 'Nến'}</button>
          <button onClick={() => setLog(v => !v)} className={btn(log)}>log</button>
          <span className="ml-auto flex gap-1">
            <button onClick={() => shot.current()} aria-label="Chụp ảnh" className={btn()}><Camera size={14} /></button>
            <button onClick={() => root.current?.requestFullscreen?.()} aria-label="Toàn màn hình" className={btn()}><Maximize size={14} /></button>
          </span>
        </div>
        <div className="flex min-h-0 flex-1">
          <div className="flex flex-col gap-1 border-r border-slate-800 p-1">
            <button onClick={() => { setTool(tool === 'h' ? 'none' : 'h'); setStart(null); }} title="Đường ngang" className={btn(tool === 'h')}><Minus size={16} /></button>
            <button onClick={() => { setTool(tool === 'trend' ? 'none' : 'trend'); setStart(null); }} title="Đường xu hướng" className={btn(tool === 'trend')}><TrendingUp size={16} /></button>
            <button onClick={() => setDrawings(d => ({ ...d, [symbol]: [] }))} title="Xoá hình vẽ của mã này" className={btn()}><Trash2 size={16} /></button>
          </div>
          <div className="relative min-w-0 flex-1">
            <p className="pointer-events-none absolute left-2 top-1 z-10 text-xs text-slate-300">
              <b>{symbol}</b> {shown && `O ${num(shown.open)}  H ${num(shown.high)}  L ${num(shown.low)}  C ${num(shown.close)}`} <span className="text-amber-400">MA20</span> <span className="text-sky-400">MA50</span>
              {tool !== 'none' && <span className="block text-fuchsia-300">{tool === 'h' ? 'Bấm vào mức giá' : start ? 'Bấm điểm thứ hai' : 'Bấm điểm thứ nhất'}</span>}
            </p>
            {!own.length && <p className="absolute inset-0 grid place-content-center text-sm text-slate-400">{bars.symbol === symbol && bars.error ? `Không tải được biểu đồ ${symbol}.` : 'Đang tải biểu đồ...'}</p>}
            <div ref={box} className="absolute inset-0" />
          </div>
        </div>
        <div className="flex gap-1 border-t border-slate-800 px-2 py-1">
          {RANGES.map(([label, n]) => <button key={label} onClick={() => { setFrame('D'); setRange(n); }} className={btn(frame === 'D' && range === n)}>{label}</button>)}
        </div>
      </section>

      <aside className="space-y-3 rounded-xl border border-slate-700 bg-slate-800 p-3">
        <div>
          <p className="text-lg font-bold">{symbol}</p>
          {last && <p className="text-2xl font-bold tabular-nums" style={{ color: tone(diff) }}>{num(last.close)} <span className="text-sm">{diff > 0 ? '+' : ''}{num(diff)} ({prev ? num(diff / prev.close * 100) : 0}%)</span></p>}
        </div>
        <div className="flex gap-1">
          <button onClick={() => setSide('info')} className={btn(side === 'info')}>Thông tin</button>
          <button onClick={() => setSide('list')} className={btn(side === 'list')}>Watchlist</button>
        </div>
        {side === 'info' ? stats.map(([k, v]) => (
          <p key={k} className="flex justify-between border-b border-slate-700 pb-1 text-sm"><span className="text-slate-400">{k}</span><b className="tabular-nums">{v}</b></p>
        )) : (
          <div className="max-h-[60dvh] overflow-y-auto">
            {watchlist.map(t => {
              const d = data.find(x => x.ticker === t);
              return (
                <button key={t} onClick={() => open(t)} className="flex w-full justify-between border-b border-slate-700 py-1.5 text-sm hover:bg-slate-700">
                  <b>{t}</b><span style={{ color: tone(d?.changePct ?? 0) }}>{d ? `${num(d.price)} (${num(d.changePct ?? 0)}%)` : '—'}</span>
                </button>
              );
            })}
          </div>
        )}
      </aside>
    </div>
  );
}
