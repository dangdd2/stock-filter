"use client";

// Biểu đồ TradingView (lightweight-charts) cho tab Cơ hội: kéo, thu phóng, chữ thập. Nhấp đúp để về khung ban đầu.
// Chú thích của thiết lập là một lớp SVG bám theo thang giá và thời gian của biểu đồ.
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { CandlestickSeries, HistogramSeries, LineSeries, createChart, type UTCTimestamp } from 'lightweight-charts';
import { Maximize, Minimize } from 'lucide-react';
import { getServerTheme, getTheme, subscribeTheme } from '@/lib/theme';
import type { StockChartData as Bar } from '@/lib/stockApi';

export type Geo = { x: (i: number) => number; y: (v: number) => number; width: number; height: number };
export type Level = { price: number; color: string; title?: string };

const MAS = [[10, '#f87171'], [20, '#4ade80'], [50, '#94a3b8'], [200, '#c084fc']] as const;
const CANVAS = {
  dark: { background: '#171b26', text: '#b2b5be', grid: '#232735', border: '#2b2b43' },
  light: { background: '#ffffff', text: '#434651', grid: '#eef0f3', border: '#e0e3eb' },
};
const AHEAD = 18; // số nến trống bên phải cho vùng mục tiêu / cắt lỗ

const price = (v: number) => (v / 1000).toFixed(2);
const sma = (v: number[], n: number) => v.map((_, i) => i < n - 1 ? null : v.slice(i - n + 1, i + 1).reduce((a, b) => a + b, 0) / n);
interface Props {
  bars: Bar[];
  /** Nến đầu tiên của khung "Mẫu hình". */
  from: number;
  levels: Level[];
  /** Chiều cao khi không toàn màn hình. */
  height?: number;
  children?: (geo: Geo) => ReactNode;
}

export default function SetupChart({ bars, from, levels, height = 380, children }: Props) {
  const theme = useSyncExternalStore(subscribeTheme, getTheme, getServerTheme);
  const [hover, setHover] = useState<number | null>(null);
  const [geo, setGeo] = useState<(Geo & { key: string }) | null>(null);
  const [full, setFull] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const fit = useRef(() => {});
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
      localization: { locale: 'vi-VN', dateFormat: 'dd/MM/yyyy' },
    });
    const at = (i: number) => bars[i].time as UTCTimestamp;
    const priceFormat = { type: 'custom' as const, formatter: (v: number) => v < 0 ? '' : price(v), minMove: 10 };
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
    line(sma(bars.map(b => b.volume), 20), theme === 'dark' ? '#ffffff' : '#131722', 'vol');
    chart.priceScale('vol').applyOptions({ scaleMargins: { top: 0.82, bottom: 0 } });
    MAS.forEach(([n, color]) => line(sma(bars.map(b => b.close), n), color));

    fit.current = () => {
      chart.timeScale().setVisibleLogicalRange({ from, to: bars.length + AHEAD });
      chart.priceScale('right').applyOptions({ autoScale: true });
    };
    fit.current();
    chart.subscribeCrosshairMove(p => { const i = bars.findIndex(b => b.time === p.time); setHover(i < 0 ? null : i); });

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
    return () => { cancelAnimationFrame(raf); setGeo(null); chart.remove(); };
  }, [bars, from, levelKey, theme]);

  useEffect(() => {
    const change = () => setFull(document.fullscreenElement === root.current);
    document.addEventListener('fullscreenchange', change);
    return () => document.removeEventListener('fullscreenchange', change);
  }, []);
  const i = hover ?? bars.length - 1;
  const closes = bars.map(b => b.close);
  const volume20 = sma(bars.slice(0, i + 1).slice(-20).map(b => b.volume), 20).at(-1);

  return (
    <div ref={root} className="flex flex-col gap-1 bg-[var(--chart-bg)]">
      <div className="flex items-start justify-between gap-2">
        <div className="flex flex-wrap gap-x-2 text-xs tabular-nums">
          {MAS.map(([n, color]) => { const v = sma(closes.slice(0, i + 1).slice(-n), n).at(-1); return <span key={n} style={{ color }}>MA{n}: {v ? price(v) : '–'}</span>; })}
        </div>
        <button onClick={() => (document.fullscreenElement ? document.exitFullscreen() : root.current?.requestFullscreen?.())}
          title={full ? 'Thu nhỏ' : 'Toàn màn hình'} aria-label={full ? 'Thu nhỏ' : 'Toàn màn hình'} className="shrink-0 rounded p-0.5 text-slate-400 hover:bg-slate-700 hover:text-slate-200">
          {full ? <Minimize size={14} /> : <Maximize size={14} />}
        </button>
      </div>

      <div onDoubleClick={() => fit.current()} className={`relative ${full ? 'min-h-0 flex-1' : ''}`} style={full ? undefined : { height }}>
        <div ref={box} className="absolute inset-0" />
        {geo && children && (
          <svg width={geo.width} height={geo.height} className="pointer-events-none absolute left-0 top-0 z-[3] overflow-hidden text-slate-400" fontSize="10">
            {children(geo)}
          </svg>
        )}
        {volume20 && <p className="pointer-events-none absolute left-2 top-[76%] z-[4] flex items-center gap-1.5 text-xs font-semibold text-slate-200"><span className="h-0.5 w-3 bg-current" />KL TB20: {(volume20 / 1e6).toFixed(2)}M</p>}
      </div>
    </div>
  );
}
