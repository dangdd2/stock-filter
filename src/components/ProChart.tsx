"use client";

import { useEffect, useRef, useState } from 'react';
import { CandlestickSeries, AreaSeries, HistogramSeries, LineSeries, PriceScaleMode, createChart, type IChartApi, type ISeriesApi, type UTCTimestamp } from 'lightweight-charts';
import { Camera, Crosshair, Eye, EyeOff, Maximize, Minus, Plus, Redo2, Trash2, TrendingUp, Undo2, X, ZoomIn, ZoomOut } from 'lucide-react';
import SidePanel from '@/components/chart/SidePanel';
import type { UseWatchlistsReturn } from '@/hooks/useWatchlists';
import type { StockIndicatorResult } from '@/types';

type Bar = { time: number; open: number; high: number; low: number; close: number; volume: number };
type Point = { time: number; price: number };
type Line = [Point] | [Point, Point]; // 1 điểm: đường ngang, 2 điểm: đường xu hướng

const RANGES = [['5 Năm', 0], ['1 Năm', 250], ['6 Tháng', 130], ['1 Tháng', 22], ['1 Tuần', 5]] as const;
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

export default function ProChart({ data, wl }: { data: StockIndicatorResult[]; wl: UseWatchlistsReturn }) {
  const [tabs, setTabs] = useState<string[]>(() => load('prochart:tabs', [wl.activeWatchlist?.tickers[0] ?? 'VCB']));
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
  const [redo, setRedo] = useState<Line[]>([]);
  const [shown_, setShown] = useState({ ma20: true, ma50: true, bb: false, rsi: false, macd: false });
  const [percent, setPercent] = useState(false);
  const [visible, setVisible] = useState(true);
  const [now, setNow] = useState('');
  const api = useRef<{ chart: IChartApi; main: ISeriesApi<'Area'> | ISeriesApi<'Candlestick'>; list: Bar[] } | null>(null);
  const [hover, setHover] = useState<Bar | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const shot = useRef<() => void>(() => {});
  const click = useRef<(p: Point) => void>(() => {});

  useEffect(() => { save('prochart:tabs', tabs); }, [tabs]);
  useEffect(() => { save('prochart:lines', drawings); }, [drawings]);
  useEffect(() => {
    let alive = true;
    fetch(`/api/chart/${symbol}?range=5y`)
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
      setRedo([]); setStart(null); setTool('none');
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
      rightPriceScale: { mode: percent ? PriceScaleMode.Percentage : log ? PriceScaleMode.Logarithmic : PriceScaleMode.Normal },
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
    if (shown_.ma20) chart.addSeries(LineSeries, { ...quiet, color: '#f59e0b' }).setData(sma(list, 20));
    if (shown_.ma50) chart.addSeries(LineSeries, { ...quiet, color: '#38bdf8' }).setData(sma(list, 50));
    const closes = list.map(b => b.close);
    const line = (values: (number | null)[], color: string, pane = 0) => chart.addSeries(LineSeries, { ...quiet, color }, pane)
      .setData(values.flatMap((v, i) => (v == null ? [] : [{ time: at(list[i]), value: v }])));
    if (shown_.bb) {
      const band = (k: number) => closes.map((_, i) => {
        if (i < 19) return null;
        const w = closes.slice(i - 19, i + 1), m = w.reduce((s, v) => s + v, 0) / 20;
        return m + k * Math.sqrt(w.reduce((s, v) => s + (v - m) ** 2, 0) / 20);
      });
      line(band(2), '#64748b'); line(band(-2), '#64748b');
    }
    let pane = 1;
    if (shown_.rsi) {
      let up = 0, down = 0;
      line(closes.map((c, i) => {
        if (!i) return null;
        const d = c - closes[i - 1], k = Math.min(i, 14);
        up += (Math.max(d, 0) - up) / k; down += (Math.max(-d, 0) - down) / k;
        return i < 14 ? null : 100 - 100 / (1 + up / (down || 1e-9));
      }), '#c084fc', pane++);
    }
    if (shown_.macd) {
      const ema = (v: number[], n: number) => v.reduce<number[]>((o, x, i) => [...o, i ? o[i - 1] + (x - o[i - 1]) * 2 / (n + 1) : x], []);
      const slow = ema(closes, 26), macd = ema(closes, 12).map((v, i) => v - slow[i]);
      line(macd, '#38bdf8', pane); line(ema(macd, 9), '#f59e0b', pane);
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
    api.current = { chart, main, list };
    return () => { shot.current = () => {}; api.current = null; chart.remove(); };
  }, [bars, symbol, frame, area, log, percent, range, shown_]);

  useEffect(() => {
    if (!api.current || !visible) return;
    const { chart, main, list } = api.current;
    const snap = (t: number) => ([...list].reverse().find(x => x.time <= t) ?? list[0]).time as UTCTimestamp;
    const undo: (() => void)[] = [];
    for (const [a, b] of lines ?? []) {
      if (!b) { const p = main.createPriceLine({ price: a.price, color: '#e879f9', lineWidth: 1 }); undo.push(() => main.removePriceLine(p)); continue; }
      const from = snap(a.time), to = snap(b.time);
      if (from === to) continue;
      const series = chart.addSeries(LineSeries, { color: '#e879f9', priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false });
      series.setData([{ time: from, value: a.price }, { time: to, value: b.price }]);
      undo.push(() => chart.removeSeries(series));
    }
    // nếu biểu đồ đã bị huỷ thì không cần gỡ
    return () => { if (api.current?.chart === chart) undo.forEach(f => f()); };
  }, [bars, symbol, frame, area, log, percent, range, shown_, lines, visible]);

  useEffect(() => {
    const tick = () => setNow(new Date().toLocaleTimeString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' }));
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);

  const zoom = (k: number) => {
    const scale = api.current?.chart.timeScale(), r = scale?.getVisibleLogicalRange();
    if (scale && r) scale.setVisibleLogicalRange({ from: r.to - (r.to - r.from) * k, to: r.to });
  };
  const undoLine = () => {
    const last = drawings[symbol]?.at(-1);
    if (!last) return;
    setDrawings(d => ({ ...d, [symbol]: d[symbol].slice(0, -1) })); setRedo(r => [...r, last]);
  };
  const redoLine = () => {
    const next = redo.at(-1);
    if (!next) return;
    setDrawings(d => ({ ...d, [symbol]: [...(d[symbol] ?? []), next] })); setRedo(r => r.slice(0, -1));
  };

  const open = (t: string) => {
    setTabs(x => (x.includes(t) ? x : [...x, t].slice(-6)));
    setSymbol(t); setStart(null); setHover(null); setRedo([]);
  };
  const close = (t: string) => {
    const rest = tabs.filter(x => x !== t);
    setTabs(rest);
    if (t === symbol) open(rest[0]);
  };

  const own = bars.symbol === symbol ? bars.list : [];
  const shown = hover ?? group(own, frame).at(-1);

  return (
    <div ref={root} className="grid gap-2 bg-slate-900 lg:grid-cols-[minmax(0,1fr)_390px]">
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
          <select value={frame} onChange={e => setFrame(e.target.value as 'D' | 'W' | 'M')} aria-label="Khung thời gian" className="rounded-md bg-slate-800 px-2 py-1 text-xs">
            <option value="D">Ngày</option><option value="W">Tuần</option><option value="M">Tháng</option>
          </select>
          <select value={area ? 'area' : 'candle'} onChange={e => setArea(e.target.value === 'area')} aria-label="Kiểu biểu đồ" className="rounded-md bg-slate-800 px-2 py-1 text-xs">
            <option value="candle">Nến</option><option value="area">Vùng</option>
          </select>
          <details className="relative">
            <summary className={`${btn()} cursor-pointer list-none`}>ƒx Các chỉ báo</summary>
            <div className="absolute left-0 z-20 mt-1 w-40 rounded-lg border border-slate-700 bg-slate-800 p-2 text-sm shadow-xl">
              {([['ma20', 'MA 20'], ['ma50', 'MA 50'], ['bb', 'Bollinger'], ['rsi', 'RSI 14'], ['macd', 'MACD']] as const).map(([k, l]) => (
                <label key={k} className="flex gap-2 py-1"><input type="checkbox" checked={shown_[k]} onChange={() => setShown(v => ({ ...v, [k]: !v[k] }))} />{l}</label>
              ))}
            </div>
          </details>
          <button onClick={undoLine} aria-label="Hoàn tác hình vẽ" className={btn()}><Undo2 size={14} /></button>
          <button onClick={redoLine} aria-label="Làm lại hình vẽ" className={btn()}><Redo2 size={14} /></button>
          <span className="ml-auto flex gap-1">
            <button onClick={() => shot.current()} aria-label="Chụp ảnh" className={btn()}><Camera size={14} /></button>
            <button onClick={() => root.current?.requestFullscreen?.()} aria-label="Toàn màn hình" className={btn()}><Maximize size={14} /></button>
          </span>
        </div>
        <div className="flex min-h-0 flex-1">
          <div className="flex flex-col gap-1 border-r border-slate-800 p-1">
            <button onClick={() => { setTool('none'); setStart(null); }} title="Con trỏ" className={btn(tool === 'none')}><Crosshair size={16} /></button>
            <button onClick={() => { setTool(tool === 'h' ? 'none' : 'h'); setStart(null); }} title="Đường ngang" className={btn(tool === 'h')}><Minus size={16} /></button>
            <button onClick={() => { setTool(tool === 'trend' ? 'none' : 'trend'); setStart(null); }} title="Đường xu hướng" className={btn(tool === 'trend')}><TrendingUp size={16} /></button>
            <button onClick={() => zoom(0.7)} title="Phóng to" className={btn()}><ZoomIn size={16} /></button>
            <button onClick={() => zoom(1.4)} title="Thu nhỏ" className={btn()}><ZoomOut size={16} /></button>
            <button onClick={() => setVisible(v => !v)} title="Ẩn hoặc hiện hình vẽ" className={btn()}>{visible ? <Eye size={16} /> : <EyeOff size={16} />}</button>
            <button onClick={() => setDrawings(d => ({ ...d, [symbol]: [] }))} title="Xoá hình vẽ của mã này" className={btn()}><Trash2 size={16} /></button>
          </div>
          <div className="relative min-w-0 flex-1">
            <p className="pointer-events-none absolute left-2 top-1 z-10 text-xs text-slate-300">
              <b>{symbol}</b> {shown && `O ${num(shown.open)}  H ${num(shown.high)}  L ${num(shown.low)}  C ${num(shown.close)}`} {shown_.ma20 && <span className="text-amber-400">MA20 </span>}{shown_.ma50 && <span className="text-sky-400">MA50</span>}
              {tool !== 'none' && <span className="block text-fuchsia-300">{tool === 'h' ? 'Bấm vào mức giá' : start ? 'Bấm điểm thứ hai' : 'Bấm điểm thứ nhất'}</span>}
            </p>
            {!own.length && <p className="absolute inset-0 grid place-content-center text-sm text-slate-400">{bars.symbol === symbol && bars.error ? `Không tải được biểu đồ ${symbol}.` : 'Đang tải biểu đồ...'}</p>}
            <div ref={box} className="absolute inset-0" />
          </div>
        </div>
        <div className="flex gap-1 border-t border-slate-800 px-2 py-1">
          {RANGES.map(([label, n]) => <button key={label} onClick={() => { setFrame('D'); setRange(n); }} className={btn(frame === 'D' && range === n)}>{label}</button>)}
          <span className="ml-auto self-center text-xs tabular-nums text-slate-400">{now} (UTC+7)</span>
          <button onClick={() => { setPercent(v => !v); setLog(false); }} className={btn(percent)}>%</button>
          <button onClick={() => { setLog(v => !v); setPercent(false); }} className={btn(log)}>log</button>
          <button onClick={() => api.current?.chart.priceScale('right').applyOptions({ autoScale: true })} className={btn()}>tự động</button>
        </div>
      </section>

      <SidePanel symbol={symbol} data={data} wl={wl} onOpen={open} />
    </div>
  );
}
