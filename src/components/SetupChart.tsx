"use client";

// Biểu đồ TradingView (lightweight-charts) cho tab Cơ hội: kéo, thu phóng, chữ thập, công cụ vẽ.
// Chú thích của thiết lập là một lớp SVG bám theo thang giá và thời gian của biểu đồ.
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { CandlestickSeries, HistogramSeries, LineSeries, createChart, type UTCTimestamp } from 'lightweight-charts';
import { Eraser, Maximize, Minimize, Minus, MousePointer2, Rows3, Ruler, Square, Trash2, TrendingUp } from 'lucide-react';
import DrawingLayer, { loadDrawings, saveDrawings, type Api, type Drawing, type Tool } from '@/components/chart/DrawingLayer';
import { getServerTheme, getTheme, subscribeTheme } from '@/lib/theme';
import type { StockChartData as Bar } from '@/lib/stockApi';

export type Geo = { x: (i: number) => number; y: (v: number) => number; width: number; height: number };
export type Level = { price: number; color: string; title?: string };

const MAS = [[10, '#f87171'], [20, '#4ade80'], [50, '#94a3b8'], [200, '#c084fc']] as const;
const CANVAS = {
  dark: { background: '#171b26', text: '#b2b5be', grid: '#232735', border: '#2b2b43' },
  light: { background: '#ffffff', text: '#434651', grid: '#eef0f3', border: '#e0e3eb' },
};
const TOOLS = [
  ['cursor', 'Con trỏ (kéo biểu đồ)', MousePointer2], ['trend', 'Đường xu hướng', TrendingUp], ['hline', 'Đường ngang', Minus],
  ['fib', 'Fibonacci thoái lui', Rows3], ['rect', 'Hình chữ nhật', Square], ['measure', 'Thước đo', Ruler], ['eraser', 'Tẩy (bấm vào hình)', Eraser],
] as const;
const AHEAD = 18; // số nến trống bên phải cho vùng mục tiêu / cắt lỗ

const price = (v: number) => (v / 1000).toFixed(2);
const sma = (v: number[], n: number) => v.map((_, i) => i < n - 1 ? null : v.slice(i - n + 1, i + 1).reduce((a, b) => a + b, 0) / n);
const btn = (on = false) => `rounded-md px-1.5 py-1 text-xs font-semibold ${on ? 'bg-violet-600 text-white' : 'text-slate-300 hover:bg-slate-700'}`;

interface Props {
  ticker: string;
  bars: Bar[];
  /** Nến đầu tiên của khung "Mẫu hình". */
  from: number;
  levels: Level[];
  children?: (geo: Geo) => ReactNode;
}

export default function SetupChart({ ticker, bars, from, levels, children }: Props) {
  const theme = useSyncExternalStore(subscribeTheme, getTheme, getServerTheme);
  const [range, setRange] = useState(0); // 0 = vừa khung mẫu hình
  const [tool, setTool] = useState<Tool>('cursor');
  const [drawings, setDrawings] = useState<Drawing[]>(() => loadDrawings()[ticker] ?? []);
  const [hover, setHover] = useState<number | null>(null);
  const [geo, setGeo] = useState<(Geo & { key: string }) | null>(null);
  const [full, setFull] = useState(false);
  const [reset, setReset] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const api = useRef<Api | null>(null);
  const levelKey = JSON.stringify(levels);

  useEffect(() => {
    if (!box.current || !bars.length) return;
    const paint = CANVAS[theme], marks: Level[] = JSON.parse(levelKey);
    const chart = createChart(box.current, {
      autoSize: true,
      layout: { background: { color: paint.background }, textColor: paint.text, fontSize: 11 },
      grid: { vertLines: { color: paint.grid }, horzLines: { color: paint.grid } },
      rightPriceScale: { borderColor: paint.border, scaleMargins: { top: 0.08, bottom: 0.22 } },
      timeScale: { borderColor: paint.border },
      localization: { dateFormat: 'dd/MM/yyyy' },
    });
    const at = (i: number) => bars[i].time as UTCTimestamp;
    const priceFormat = { type: 'custom' as const, formatter: price, minMove: 10 };
    const main = chart.addSeries(CandlestickSeries, {
      upColor: '#089981', downColor: '#f23645', wickUpColor: '#089981', wickDownColor: '#f23645', borderVisible: false, priceFormat,
      // thang giá luôn thấy đủ mục tiêu và cắt lỗ
      autoscaleInfoProvider: (original: () => import('lightweight-charts').AutoscaleInfo | null) => {
        const r = original();
        if (!r?.priceRange) return r;
        const v = marks.map(m => m.price);
        return { ...r, priceRange: { minValue: Math.min(r.priceRange.minValue, ...v), maxValue: Math.max(r.priceRange.maxValue, ...v) } };
      },
    });
    main.setData(bars.map((b, i) => ({ time: at(i), open: b.open, high: b.high, low: b.low, close: b.close })));
    marks.forEach(m => main.createPriceLine({ price: m.price, color: m.color, title: m.title ?? '', lineVisible: false, axisLabelVisible: true }));

    const quiet = { lineWidth: 1 as const, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false };
    const line = (values: (number | null)[], color: string, priceScaleId = 'right') => {
      chart.addSeries(LineSeries, { ...quiet, color, priceScaleId, ...(priceScaleId === 'right' && { priceFormat }) })
        .setData(values.flatMap((v, i) => v == null ? [] : [{ time: at(i), value: v }]));
    };
    const volume = chart.addSeries(HistogramSeries, { priceScaleId: 'vol', priceFormat: { type: 'volume' }, priceLineVisible: false, lastValueVisible: false });
    volume.setData(bars.map((b, i) => ({ time: at(i), value: b.volume, color: b.close >= b.open ? '#08998166' : '#f2364566' })));
    line(sma(bars.map(b => b.volume), 20), '#eab308', 'vol');
    chart.priceScale('vol').applyOptions({ scaleMargins: { top: 0.82, bottom: 0 } });
    MAS.forEach(([n, color]) => line(sma(bars.map(b => b.close), n), color));

    chart.timeScale().setVisibleLogicalRange({ from: range ? bars.length - range : from, to: bars.length + AHEAD });
    chart.subscribeCrosshairMove(p => { const i = bars.findIndex(b => b.time === p.time); setHover(i < 0 ? null : i); });
    api.current = { chart, main, list: bars };

    // lớp chú thích vẽ lại mỗi khi người dùng kéo, thu phóng hoặc đổi thang giá
    let raf = 0;
    const watch = () => {
      const scale = chart.timeScale(), r = scale.getVisibleLogicalRange();
      const width = scale.width(), height = chart.panes()[0].getHeight(), last = bars[bars.length - 1].close;
      const key = [r?.from, r?.to, main.priceToCoordinate(last), main.priceToCoordinate(last * 1.1), width, height].join();
      setGeo(g => g?.key === key ? g : {
        key, width, height,
        x: i => scale.logicalToCoordinate(i as import('lightweight-charts').Logical) ?? 0,
        y: v => main.priceToCoordinate(v) ?? 0,
      });
      raf = requestAnimationFrame(watch);
    };
    raf = requestAnimationFrame(watch);
    return () => { cancelAnimationFrame(raf); api.current = null; setGeo(null); chart.remove(); };
  }, [bars, from, levelKey, range, reset, theme]);

  useEffect(() => {
    const change = () => setFull(document.fullscreenElement === root.current);
    document.addEventListener('fullscreenchange', change);
    return () => document.removeEventListener('fullscreenchange', change);
  }, []);
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setTool('cursor'); };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);

  const write = (list: Drawing[]) => { setDrawings(list); saveDrawings(ticker, list); };
  const i = hover ?? bars.length - 1;
  const bar = bars[i], prev = bars[i - 1];
  const change = bar && prev ? (bar.close / prev.close - 1) * 100 : 0;
  const closes = bars.map(b => b.close);

  return (
    <div ref={root} className="flex flex-col gap-1 bg-[var(--chart-bg)]">
      <div className="flex flex-wrap items-center gap-0.5">
        {TOOLS.map(([id, name, Icon]) => (
          <button key={id} onClick={() => setTool(id)} title={name} aria-label={name} aria-pressed={tool === id} className={btn(tool === id)}><Icon size={15} /></button>
        ))}
        <button onClick={() => write([])} disabled={!drawings.length} title="Xoá hình vẽ của mã này" aria-label="Xoá hình vẽ của mã này" className={`${btn()} disabled:opacity-40`}><Trash2 size={15} /></button>
        <span className="ml-auto flex items-center gap-0.5">
          {([[0, 'Mẫu hình'], [130, '6T'], [250, '1N'], [bars.length, '2N']] as const).map(([n, label]) => (
            // bấm lại khung đang chọn sẽ đưa biểu đồ về vị trí ban đầu
            <button key={label} onClick={() => { setRange(n); setReset(v => v + 1); }} aria-pressed={range === n} className={btn(range === n)}>{label}</button>
          ))}
          <button onClick={() => (document.fullscreenElement ? document.exitFullscreen() : root.current?.requestFullscreen?.())}
            title={full ? 'Thu nhỏ' : 'Toàn màn hình'} aria-label={full ? 'Thu nhỏ' : 'Toàn màn hình'} className={btn()}>{full ? <Minimize size={15} /> : <Maximize size={15} />}</button>
        </span>
      </div>

      {bar && (
        <div className="flex flex-wrap gap-x-2 text-xs tabular-nums">
          <span style={{ color: change >= 0 ? '#089981' : '#f23645' }}>O{price(bar.open)} H{price(bar.high)} L{price(bar.low)} C{price(bar.close)} {change >= 0 ? '+' : ''}{change.toFixed(2)}%</span>
          <span className="text-slate-400">KL {(bar.volume / 1e6).toFixed(2)}M</span>
          {MAS.map(([n, color]) => { const v = sma(closes.slice(0, i + 1).slice(-n), n).at(-1); return v ? <span key={n} style={{ color }}>MA{n}: {price(v)}</span> : null; })}
        </div>
      )}

      <div className={`relative ${full ? 'min-h-0 flex-1' : 'h-[400px]'}`}>
        <div ref={box} className="absolute inset-0" />
        {geo && children && (
          <svg width={geo.width} height={geo.height} className="pointer-events-none absolute left-0 top-0 z-[3] overflow-hidden text-slate-400" fontSize="10">
            {children(geo)}
          </svg>
        )}
        <DrawingLayer api={api} tool={tool} drawings={drawings} emoji="" magnet={false} locked={false} hidden={false}
          onAdd={d => write([...drawings, d])} onRemove={id => write(drawings.filter(d => d.id !== id))} onDone={() => setTool('cursor')} />
      </div>
    </div>
  );
}
