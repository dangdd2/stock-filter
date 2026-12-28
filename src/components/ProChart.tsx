"use client";

import { useEffect, useRef, useState } from 'react';
import { AreaSeries, BarSeries, BaselineSeries, CandlestickSeries, HistogramSeries, LineSeries, PriceScaleMode, createChart, type UTCTimestamp } from 'lightweight-charts';
import {
  ArrowUpRight, Brush, Camera, Crosshair, Eraser, Eye, EyeOff, GitCommitVertical, Layers, LayoutTemplate, Lock, Magnet, Maximize, Minus, MoveDiagonal,
  PencilLine, Plus, PlusCircle, Redo2, Ruler, Save, Search, Settings, Smile, Square, Trash2, TrendingDown, TrendingUp, Type, Undo2, Unlock, Waypoints, X, ZoomIn, ZoomOut,
  AlignJustify, Spline, Rows3,
} from 'lucide-react';
import SidePanel from '@/components/chart/SidePanel';
import DrawingLayer, { type Api, type Drawing, type Tool } from '@/components/chart/DrawingLayer';
import { bollinger, ema, group, heikin, obv, rsi, sma, stochastic, vwap, type Bar, type Frame, type Values } from '@/components/chart/indicators';
import type { UseWatchlistsReturn } from '@/hooks/useWatchlists';
import type { StockIndicatorResult } from '@/types';

const RANGES = [['5 Năm', 0], ['1 Năm', 250], ['6 Tháng', 130], ['1 Tháng', 22], ['1 Tuần', 5]] as const;
const TYPES = { candle: 'Nến', hollow: 'Nến rỗng', heikin: 'Heikin Ashi', bar: 'Thanh OHLC', line: 'Đường', area: 'Vùng', baseline: 'Đường cơ sở' };
const INDICATORS = { vol: 'Khối lượng', ma20: 'MA 20', ma50: 'MA 50', ma200: 'MA 200', ema9: 'EMA 9', ema21: 'EMA 21', vwap: 'VWAP 20', bb: 'Bollinger', rsi: 'RSI 14', macd: 'MACD', stoch: 'Stochastic', obv: 'OBV' };
type Ind = keyof typeof INDICATORS;
const TEMPLATES: [string, Ind[]][] = [['Mặc định', ['vol', 'ma20', 'ma50']], ['Xu hướng dài', ['vol', 'ma50', 'ma200']], ['Động lượng', ['vol', 'ema9', 'ema21', 'rsi', 'macd']], ['Dao động', ['bb', 'stoch', 'vol']], ['Chỉ nến', []]];
const GROUPS: { title: string; items: [Tool, string, typeof Minus][] }[] = [
  { title: 'Con trỏ', items: [['cursor', 'Chữ thập', Crosshair], ['eraser', 'Tẩy (bấm vào hình)', Eraser]] },
  { title: 'Đường', items: [['trend', 'Đường xu hướng', TrendingUp], ['ray', 'Tia', ArrowUpRight], ['extended', 'Đường kéo dài', MoveDiagonal], ['hline', 'Đường ngang', Minus], ['vline', 'Đường dọc', GitCommitVertical], ['channel', 'Kênh song song (3 điểm)', Rows3]] },
  { title: 'Fibonacci', items: [['fib', 'Fibonacci thoái lui', AlignJustify]] },
  { title: 'Mô hình', items: [['xabcd', 'XABCD (5 điểm)', Waypoints]] },
  { title: 'Vị thế', items: [['long', 'Vị thế mua', TrendingUp], ['short', 'Vị thế bán', TrendingDown]] },
  { title: 'Hình vẽ', items: [['brush', 'Cọ vẽ tay', Brush], ['rect', 'Hình chữ nhật', Square]] },
  { title: 'Chữ', items: [['text', 'Ghi chữ', Type]] },
];
const EMOJIS = ['🚀', '🔥', '⭐', '✅', '❌', '⚠️', '🐂', '🐻', '⬆️', '⬇️'];
const DEFAULTS = { frame: 'D' as Frame, type: 'candle' as keyof typeof TYPES, inds: TEMPLATES[0][1], grid: true, watermark: false };

const price = (v: number) => (Math.abs(v) >= 1000 ? v / 1000 : v).toFixed(2);
const short = (v: number) => (v >= 1e6 ? `${(v / 1e6).toFixed(3)} M` : v >= 1e3 ? `${(v / 1e3).toFixed(1)} K` : String(v));
const load = <T,>(key: string, def: T): T => {
  try { return JSON.parse(localStorage.getItem(key) ?? '') as T; } catch { return def; }
};
const save = (key: string, v: unknown) => { try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* bộ nhớ bị chặn */ } };

/** Hình vẽ của bản trước: mỗi đường là 1 hoặc 2 điểm. */
const loadDrawings = (): Record<string, Drawing[]> => load('prochart:draw', Object.fromEntries(
  Object.entries(load<Record<string, Drawing['pts'][]>>('prochart:lines', {}))
    .map(([k, lines]) => [k, lines.map((pts, i): Drawing => ({ id: i + 1, kind: pts.length === 1 ? 'hline' : 'trend', pts }))])));

const btn = (on = false) => `flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-semibold ${on ? 'bg-violet-600 text-white' : 'text-slate-300 hover:bg-slate-700'}`;
const item = (on = false) => `flex w-full items-center gap-2 whitespace-nowrap rounded px-2 py-1.5 text-left text-sm ${on ? 'bg-violet-600 text-white' : 'hover:bg-slate-700'}`;
const pop = 'absolute z-30 max-h-72 min-w-44 overflow-y-auto rounded-lg border border-slate-700 bg-slate-800 p-1 shadow-xl';
const Sep = () => <span className="mx-0.5 h-5 w-px bg-slate-700" />;

export default function ProChart({ data, wl }: { data: StockIndicatorResult[]; wl: UseWatchlistsReturn }) {
  const [tabs, setTabs] = useState<string[]>(() => load('prochart:tabs', [wl.activeWatchlist?.tickers[0] ?? 'VCB']));
  const [symbol, setSymbol] = useState(() => tabs[0] ?? 'VCB');
  const [layout, setLayout] = useState(() => ({ ...DEFAULTS, ...load<Partial<typeof DEFAULTS>>('prochart:layout', {}) }));
  const [mine, setMine] = useState<Ind[] | null>(() => load('prochart:template', null));
  const [saved, setSaved] = useState(false);
  const [bars, setBars] = useState<{ symbol: string; list: Bar[]; error?: boolean }>({ symbol: '', list: [] });
  const [compare, setCompare] = useState<{ symbol: string; list: Bar[] } | null>(null);
  const [percent, setPercent] = useState(false);
  const [log, setLog] = useState(false);
  const [range, setRange] = useState(130);
  const [tool, setTool] = useState<Tool>('cursor');
  const [picked, setPicked] = useState<Record<string, Tool>>({});
  const [emoji, setEmoji] = useState(EMOJIS[0]);
  const [magnet, setMagnet] = useState(false);
  const [keep, setKeep] = useState(false);
  const [locked, setLocked] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [drawings, setDrawings] = useState(loadDrawings);
  const [redo, setRedo] = useState<Drawing[]>([]);
  const [menu, setMenu] = useState('');
  const [corp, setCorp] = useState({ symbol: '', name: '', board: '' });
  const [hover, setHover] = useState<Bar | null>(null);
  const [now, setNow] = useState('');
  const box = useRef<HTMLDivElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const area = useRef<HTMLDivElement>(null);
  const api = useRef<Api | null>(null);
  const { frame, type, inds, grid, watermark } = layout;
  const set = (p: Partial<typeof DEFAULTS>) => { setLayout(l => ({ ...l, ...p })); setSaved(false); };

  useEffect(() => { save('prochart:tabs', tabs); }, [tabs]);
  useEffect(() => { save('prochart:draw', drawings); }, [drawings]);
  useEffect(() => {
    let alive = true;
    fetch(`/api/chart/${symbol}?range=5y`)
      .then(r => (r.ok ? r.json() : Promise.reject(r.status)))
      .then((list: Bar[]) => { if (alive) setBars({ symbol, list }); })
      .catch(() => { if (alive) setBars({ symbol, list: [], error: true }); });
    return () => { alive = false; };
  }, [symbol]);

  useEffect(() => {
    if (!box.current || bars.symbol !== symbol || !bars.list.length) return;
    const raw = group(bars.list, frame);
    const list = type === 'heikin' ? heikin(raw) : raw;
    const lines = grid ? '#232735' : 'transparent';
    const chart = createChart(box.current, {
      autoSize: true,
      layout: { background: { color: '#171b26' }, textColor: '#b2b5be', fontSize: 13 },
      grid: { vertLines: { color: lines }, horzLines: { color: lines } },
      rightPriceScale: { mode: percent || compare ? PriceScaleMode.Percentage : log ? PriceScaleMode.Logarithmic : PriceScaleMode.Normal },
    });
    const at = (b: Bar) => b.time as UTCTimestamp;
    const up = '#089981', downColor = '#f23645';
    const priceFormat = { type: 'custom' as const, formatter: price, minMove: 10 };
    const candle = { upColor: type === 'hollow' ? 'transparent' : up, downColor, wickUpColor: up, wickDownColor: downColor, borderUpColor: up, borderDownColor: downColor, borderVisible: type === 'hollow' };
    const main: Api['main'] = type === 'bar' ? chart.addSeries(BarSeries, { upColor: up, downColor })
      : type === 'line' ? chart.addSeries(LineSeries, { color: '#a855f7' })
      : type === 'area' ? chart.addSeries(AreaSeries, { lineColor: '#a855f7', topColor: '#a855f766', bottomColor: '#a855f700' })
      : type === 'baseline' ? chart.addSeries(BaselineSeries, { baseValue: { type: 'price', price: list[Math.max(0, list.length - (range || list.length))].close } })
      : chart.addSeries(CandlestickSeries, candle);
    main.applyOptions({ priceFormat });
    main.setData(list.map(b => ({ time: at(b), open: b.open, high: b.high, low: b.low, close: b.close, value: b.close })));

    const quiet = { lineWidth: 1 as const, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false };
    const line = (values: Values, color: string, pane = 0) => chart.addSeries(LineSeries, { ...quiet, color, ...(pane === 0 && { priceFormat }) }, pane)
      .setData(values.flatMap((v, i) => (v == null ? [] : [{ time: at(list[i]), value: v }])));
    const has = (k: Ind) => inds.includes(k);
    const closes = raw.map(b => b.close);
    if (has('vol')) {
      const vol = chart.addSeries(HistogramSeries, { priceScaleId: 'vol', priceFormat: { type: 'volume' }, lastValueVisible: false, priceLineVisible: false });
      vol.setData(raw.map(b => ({ time: at(b), value: b.volume, color: b.close >= b.open ? '#08998180' : '#f2364580' })));
      chart.priceScale('vol').applyOptions({ scaleMargins: { top: 0.8, bottom: 0 } });
    }
    if (has('ma20')) line(sma(closes, 20), '#f59e0b');
    if (has('ma50')) line(sma(closes, 50), '#38bdf8');
    if (has('ma200')) line(sma(closes, 200), '#f472b6');
    if (has('ema9')) line(ema(closes, 9), '#a3e635');
    if (has('ema21')) line(ema(closes, 21), '#fb923c');
    if (has('vwap')) line(vwap(raw), '#2dd4bf');
    if (has('bb')) { line(bollinger(closes, 2), '#64748b'); line(bollinger(closes, -2), '#64748b'); }
    let pane = 1;
    if (has('rsi')) line(rsi(closes), '#c084fc', pane++);
    if (has('macd')) {
      const slow = ema(closes, 26), macd = ema(closes, 12).map((v, i) => v - slow[i]);
      line(macd, '#38bdf8', pane); line(ema(macd, 9), '#f59e0b', pane++);
    }
    if (has('stoch')) {
      const k = stochastic(raw);
      line(k, '#38bdf8', pane); line(sma(k.map(v => v ?? 50), 3), '#f59e0b', pane++);
    }
    if (has('obv')) line(obv(raw), '#2dd4bf', pane++);
    if (compare) {
      // lấy giá đóng cửa mới nhất của mã so sánh tính đến hết mỗi nến
      let j = 0;
      chart.addSeries(LineSeries, { color: '#facc15', lineWidth: 2, title: compare.symbol, priceFormat }).setData(list.flatMap((b, i) => {
        const end = list[i + 1]?.time ?? Infinity;
        while (j < compare.list.length && compare.list[j].time < end) j++;
        return j ? [{ time: at(b), value: compare.list[j - 1].close }] : [];
      }));
    }
    // thang % chỉ áp cho khung giá, các khung chỉ báo giữ giá trị gốc
    for (let i = 1; i < pane; i++) chart.priceScale('right', i).applyOptions({ mode: PriceScaleMode.Normal });
    if (range && frame === 'D') chart.timeScale().setVisibleLogicalRange({ from: list.length - range, to: list.length + 3 });
    else chart.timeScale().fitContent();
    chart.subscribeCrosshairMove(p => setHover(raw.find(b => b.time === p.time) ?? null));
    api.current = { chart, main, list };
    return () => { api.current = null; chart.remove(); };
  }, [bars, symbol, frame, type, inds, grid, compare, log, percent, range]);

  useEffect(() => {
    const tick = () => setNow(new Date().toLocaleTimeString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' }));
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);

  const lines = drawings[symbol] ?? [];
  const write = (list: Drawing[]) => setDrawings(d => ({ ...d, [symbol]: list }));
  const remove = (id: number) => write(lines.filter(x => x.id !== id));
  const undoDraw = () => { const last = lines.at(-1); if (last && !locked) { write(lines.slice(0, -1)); setRedo(r => [...r, last]); } };
  const redoDraw = () => { const next = redo.at(-1); if (next) { write([...lines, next]); setRedo(r => r.slice(0, -1)); } };

  // Esc bỏ công cụ, Ctrl+Z / Ctrl+Y hoàn tác hình vẽ (không chen vào ô đang gõ)
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input, textarea, select')) return;
      if (e.key === 'Escape') { setTool('cursor'); setMenu(''); }
      if ((e.ctrlKey || e.metaKey) && e.key === 'z') { e.preventDefault(); undoDraw(); }
      if ((e.ctrlKey || e.metaKey) && e.key === 'y') { e.preventDefault(); redoDraw(); }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });

  const open = (t: string) => {
    setTabs(x => (x.includes(t) ? x : [...x, t].slice(-6)));
    setSymbol(t); setHover(null); setRedo([]); setCompare(null); setMenu('');
  };
  const close = (t: string) => {
    const rest = tabs.filter(x => x !== t);
    setTabs(rest);
    if (t === symbol) open(rest[0]);
  };
  const addCompare = (t: string) => {
    setMenu('');
    fetch(`/api/chart/${t}?range=5y`).then(r => (r.ok ? r.json() : Promise.reject()))
      .then((list: Bar[]) => setCompare({ symbol: t, list }))
      .catch(() => setCompare(null));
  };
  const zoom = (k: number) => {
    const scale = api.current?.chart.timeScale(), r = scale?.getVisibleLogicalRange();
    if (scale && r) scale.setVisibleLogicalRange({ from: r.to - (r.to - r.from) * k, to: r.to });
  };
  /** Ảnh chụp gồm cả lớp hình vẽ. */
  const screenshot = () => {
    const chart = api.current?.chart, svg = area.current?.querySelector<SVGSVGElement>('svg.drawing-layer');
    if (!chart || !svg || !box.current) return;
    const canvas = chart.takeScreenshot(), k = canvas.width / box.current.clientWidth;
    const done = () => { const a = document.createElement('a'); a.href = canvas.toDataURL(); a.download = `${symbol}.png`; a.click(); };
    const copy = svg.cloneNode(true) as SVGSVGElement;
    copy.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    const img = new Image();
    img.onload = () => { canvas.getContext('2d')?.drawImage(img, 0, 0, svg.clientWidth * k, svg.clientHeight * k); done(); };
    img.onerror = done;
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(copy.outerHTML)}`;
  };

  const own = bars.symbol === symbol ? bars.list : [];
  const all = group(own, frame);
  const shown = hover ?? all.at(-1);
  const before = shown && all[all.findIndex(b => b.time === shown.time) - 1];
  const change = shown && before ? shown.close - before.close : 0;
  const company = corp.symbol === symbol ? corp : null;
  const toggle = (id: string) => setMenu(m => (m === id ? '' : id));
  const symbolForm = (submit: (t: string) => void, label: string) => (
    <form className={`${pop} left-0 top-full mt-1 flex gap-1`} onSubmit={e => {
      e.preventDefault();
      const t = String(new FormData(e.currentTarget).get('t')).trim().toUpperCase();
      if (/^[A-Z0-9]{3,10}$/.test(t)) submit(t);
    }}>
      <input autoFocus name="t" aria-label={label} placeholder={label} className="w-32 rounded bg-slate-900 px-2 py-1 text-xs uppercase" />
      <button className="rounded bg-violet-600 px-2 text-xs font-bold text-white">OK</button>
    </form>
  );
  const drop = (id: string, label: React.ReactNode, title: string, body: React.ReactNode, on = false) => (
    <div className="relative">
      <button onClick={() => toggle(id)} title={title} aria-label={title} aria-expanded={menu === id} className={btn(on || menu === id)}>{label}</button>
      {menu === id && body}
    </div>
  );
  const side = (title: string, Icon: typeof Minus, onClick: () => void, on = false) => (
    <button onClick={onClick} title={title} aria-label={title} aria-pressed={on} className={btn(on)}><Icon size={17} /></button>
  );

  return (
    <div ref={root} className="grid h-full gap-1 bg-[#0c0e15] lg:grid-cols-[minmax(0,1fr)_clamp(360px,29vw,560px)] lg:grid-rows-[minmax(0,1fr)]">
      <section className="flex h-[80dvh] min-h-0 flex-col rounded-lg border border-violet-400/60 bg-[#171b26] lg:h-full">
        <div className="flex items-center gap-1 rounded-t-lg bg-[#222644] px-2 py-1.5">
          {tabs.map(t => (
            <span key={t} className={`flex items-center rounded-md ${t === symbol ? 'bg-slate-700' : ''}`}>
              <button onClick={() => open(t)} className="px-2 py-1 text-sm font-bold">{t}</button>
              {tabs.length > 1 && <button onClick={() => close(t)} aria-label={`Đóng ${t}`} className="pr-1 text-slate-400"><X size={12} /></button>}
            </span>
          ))}
          {drop('add', <Plus size={14} />, 'Mở thêm mã', symbolForm(open, 'Mã cần mở'))}
        </div>

        <div className="flex flex-wrap items-center gap-1 border-b-4 border-[#2a2e39] px-2 py-1.5 [&_button]:text-sm">
          {drop('find', <><Search size={14} /><b>{symbol}</b></>, 'Tìm mã', symbolForm(open, 'Tìm mã'))}
          {drop('compare', <PlusCircle size={16} />, 'So sánh mã', compare
            ? <div className={`${pop} left-0 top-full mt-1`}><button className={item()} onClick={() => { setCompare(null); setMenu(''); }}><X size={14} />Bỏ so sánh {compare.symbol}</button></div>
            : symbolForm(addCompare, 'So sánh với'), !!compare)}
          <Sep />
          {drop('frame', <b>{frame}</b>, 'Khung thời gian', <div className={`${pop} left-0 top-full mt-1`}>
            {([['D', 'Ngày'], ['W', 'Tuần'], ['M', 'Tháng']] as const).map(([v, l]) => <button key={v} className={item(frame === v)} onClick={() => { set({ frame: v }); setMenu(''); }}>{l}</button>)}
          </div>)}
          {drop('type', <><Spline size={15} />{TYPES[type]}</>, 'Kiểu biểu đồ', <div className={`${pop} left-0 top-full mt-1`}>
            {(Object.keys(TYPES) as (keyof typeof TYPES)[]).map(k => <button key={k} className={item(type === k)} onClick={() => { set({ type: k }); setMenu(''); }}>{TYPES[k]}</button>)}
          </div>)}
          <Sep />
          {drop('ind', <><span className="italic">ƒx</span>Các chỉ báo</>, 'Các chỉ báo', <div className={`${pop} left-0 top-full mt-1`}>
            {(Object.keys(INDICATORS) as Ind[]).map(k => (
              <label key={k} className={item()}><input type="checkbox" checked={inds.includes(k)} onChange={() => set({ inds: inds.includes(k) ? inds.filter(x => x !== k) : [...inds, k] })} />{INDICATORS[k]}</label>
            ))}
          </div>)}
          {drop('tpl', <><LayoutTemplate size={14} />Mẫu chỉ báo</>, 'Mẫu chỉ báo', <div className={`${pop} left-0 top-full mt-1`}>
            {[...TEMPLATES, ...(mine ? [['Mẫu của tôi', mine] as [string, Ind[]]] : [])].map(([name, list]) => <button key={name} className={item()} onClick={() => { set({ inds: list }); setMenu(''); }}>{name}</button>)}
            <button className={`${item()} border-t border-slate-700`} onClick={() => { setMine(inds); save('prochart:template', inds); setMenu(''); }}><Save size={14} />Lưu thành mẫu của tôi</button>
          </div>)}
          <Sep />
          <button onClick={undoDraw} title="Hoàn tác (Ctrl+Z)" aria-label="Hoàn tác" className={btn()}><Undo2 size={15} /></button>
          <button onClick={redoDraw} title="Làm lại (Ctrl+Y)" aria-label="Làm lại" className={btn()}><Redo2 size={15} /></button>
          <span className="ml-auto flex items-center gap-0.5">
            <button onClick={() => { save('prochart:layout', layout); setSaved(true); }} title="Lưu khung, kiểu và chỉ báo làm mặc định" className={btn()}><Save size={14} />{saved ? 'Đã lưu' : 'Lưu'}</button>
            {drop('set', <Settings size={15} />, 'Cài đặt biểu đồ', <div className={`${pop} right-0 top-full mt-1`}>
              <label className={item()}><input type="checkbox" checked={grid} onChange={() => set({ grid: !grid })} />Lưới</label>
              <label className={item()}><input type="checkbox" checked={watermark} onChange={() => set({ watermark: !watermark })} />Chìm tên mã</label>
              <button className={item()} onClick={() => { set(DEFAULTS); setMenu(''); }}>Khôi phục mặc định</button>
            </div>)}
            <button onClick={() => (document.fullscreenElement ? document.exitFullscreen() : root.current?.requestFullscreen?.())} title="Toàn màn hình" aria-label="Toàn màn hình" className={btn()}><Maximize size={15} /></button>
            <button onClick={screenshot} title="Chụp ảnh" aria-label="Chụp ảnh" className={btn()}><Camera size={15} /></button>
          </span>
        </div>

        <div className="flex min-h-0 flex-1">
          <div className="flex w-14 shrink-0 flex-col items-center justify-between border-r-4 border-[#2a2e39] px-1 py-2 [&_svg]:size-5">
            {GROUPS.map(g => {
              const current = g.items.find(i => i[0] === picked[g.title]) ?? g.items[0];
              const [id, name, Icon] = current, on = g.items.some(i => i[0] === tool);
              const choose = (t: Tool) => { setTool(t); setPicked(p => ({ ...p, [g.title]: t })); setHidden(false); setMenu(''); };
              return (
                <div key={g.title} className="relative flex items-center">
                  <button onClick={() => choose(id)} title={name} aria-label={name} className={btn(on)}><Icon size={17} /></button>
                  {g.items.length > 1 && <button onClick={() => toggle(g.title)} aria-label={`Thêm công cụ ${g.title}`} className="absolute -right-1 bottom-0 text-[9px] text-slate-400">▸</button>}
                  {menu === g.title && <div className={`${pop} left-full top-0 ml-2`}>
                    {g.items.map(([t, label, I]) => <button key={t} className={item(tool === t)} onClick={() => choose(t)}><I size={15} />{label}</button>)}
                  </div>}
                </div>
              );
            })}
            {drop('emoji', <Smile size={17} />, 'Biểu tượng', <div className={`${pop} left-full top-0 ml-2 grid grid-cols-5`}>
              {EMOJIS.map(e => <button key={e} className="rounded p-1 text-xl hover:bg-slate-700" onClick={() => { setEmoji(e); setTool('emoji'); setHidden(false); setMenu(''); }}>{e}</button>)}
            </div>, tool === 'emoji')}
            <span className="my-0.5 h-px w-6 bg-slate-700" />
            {side('Thước đo', Ruler, () => setTool(t => (t === 'measure' ? 'cursor' : 'measure')), tool === 'measure')}
            {side('Phóng to vùng chọn', ZoomIn, () => setTool(t => (t === 'zoom' ? 'cursor' : 'zoom')), tool === 'zoom')}
            {side('Thu nhỏ', ZoomOut, () => zoom(1.4))}
            <span className="my-0.5 h-px w-6 bg-slate-700" />
            {side('Nam châm: bám vào giá mở, cao, thấp, đóng', Magnet, () => setMagnet(v => !v), magnet)}
            {side('Giữ công cụ để vẽ liên tiếp', PencilLine, () => setKeep(v => !v), keep)}
            {side('Khoá hình vẽ', locked ? Lock : Unlock, () => setLocked(v => !v), locked)}
            {side('Ẩn hoặc hiện hình vẽ', hidden ? EyeOff : Eye, () => setHidden(v => !v), hidden)}
            {side('Xoá tất cả hình vẽ của mã này', Trash2, () => { if (!locked && lines.length) { setRedo([...lines].reverse()); write([]); } })}
            {drop('tree', <Layers size={17} />, 'Danh sách hình vẽ', <div className={`${pop} bottom-0 left-full ml-2`}>
              {!lines.length && <p className="px-2 py-1 text-xs text-slate-400">Chưa có hình vẽ.</p>}
              {lines.map((d, i) => <div key={d.id} className="flex items-center justify-between gap-3 px-2 py-1 text-sm">
                <span className="whitespace-nowrap">{i + 1}. {GROUPS.flatMap(g => g.items).find(x => x[0] === d.kind)?.[1] ?? d.text ?? d.kind}</span>
                <button disabled={locked} onClick={() => remove(d.id)} aria-label={`Xoá hình ${i + 1}`} className="text-rose-400 disabled:opacity-40"><X size={14} /></button>
              </div>)}
            </div>)}
          </div>

          <div ref={area} className="relative min-w-0 flex-1">
            <div className="pointer-events-none absolute left-3 top-2 z-10 space-y-0.5 text-sm text-slate-200">
              <p className="flex flex-wrap items-center gap-x-2 text-base">
                <span>{company?.name || symbol}{company?.board && ` - ${company.board}`} · 1{frame}</span>
                {shown && <span className="text-sm tabular-nums" style={{ color: change >= 0 ? '#089981' : '#f23645' }}>
                  O{price(shown.open)} H{price(shown.high)} L{price(shown.low)} C{price(shown.close)} {change >= 0 ? '+' : ''}{(change / (shown.close >= 1000 ? 1000 : 1)).toFixed(2)} ({before ? (change / before.close * 100).toFixed(2) : '0.00'}%)
                </span>}
              </p>
              {inds.includes('vol') && shown && <p>Khối lượng <span style={{ color: change >= 0 ? '#089981' : '#f23645' }}>{short(shown.volume)}</span></p>}
              <p className="text-xs text-slate-400">{inds.filter(k => k !== 'vol').map(k => INDICATORS[k]).join(' · ')}{compare && ` · so với ${compare.symbol}`}</p>
            </div>
            {watermark && <p className="pointer-events-none absolute inset-0 z-[1] grid place-content-center text-7xl font-black text-white/5">{symbol}</p>}
            {!own.length && <p className="absolute inset-0 grid place-content-center text-sm text-slate-400">{bars.symbol === symbol && bars.error ? `Không tải được biểu đồ ${symbol}.` : 'Đang tải biểu đồ...'}</p>}
            <div ref={box} className="absolute inset-0" />
            {!!own.length && <DrawingLayer key={symbol} api={api} tool={tool} drawings={lines} emoji={emoji} magnet={magnet} locked={locked} hidden={hidden}
              onAdd={d => { write([...lines, d]); setRedo([]); }} onRemove={remove} onDone={() => { if (!keep) setTool('cursor'); }} />}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 border-t-4 border-[#2a2e39] px-2 py-1.5 [&_button]:text-sm">
          {RANGES.map(([label, n]) => <button key={label} onClick={() => { set({ frame: 'D' }); setRange(n); }} className={btn(frame === 'D' && range === n)}>{label}</button>)}
          <span className="ml-auto text-xs tabular-nums text-slate-400">{now} (UTC+7)</span>
          <button onClick={() => { setPercent(v => !v); setLog(false); }} className={btn(percent || !!compare)}>%</button>
          <button onClick={() => { setLog(v => !v); setPercent(false); }} className={btn(log && !compare)}>log</button>
          <button onClick={() => api.current?.chart.priceScale('right').applyOptions({ autoScale: true })} className={`${btn()} !text-blue-500`}>tự động</button>
        </div>
      </section>

      <SidePanel symbol={symbol} data={data} wl={wl} onOpen={open} onInfo={setCorp} />
    </div>
  );
}
