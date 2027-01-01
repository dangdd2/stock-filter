"use client";

import { Fragment, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { AreaSeries, BarSeries, BaselineSeries, CandlestickSeries, HistogramSeries, LineSeries, CrosshairMode, PriceScaleMode, createChart, type UTCTimestamp } from 'lightweight-charts';
import {
  ArrowUpRight, Brush, Camera, Crosshair, Dot, Eraser, MousePointer2, GitCommitVertical, LayoutTemplate, Maximize, Minus, MoveDiagonal, Plus, PlusCircle, Redo2, Save, Search, Settings, Square, TrendingDown, TrendingUp, Type, Undo2, Waypoints, X, Spline, Rows3, type LucideProps,
} from 'lucide-react';
import { BrushIcon, ClosedLockIcon, CrossIcon, DrawLockIcon, EyeIcon, EyeOffIcon, FibIcon, LayersIcon, MagnetIcon, OpenLockIcon, PatternIcon, PositionIcon, RulerIcon, SmileIcon, TextIcon, TrashIcon, TrendIcon, ZoomIcon } from '@/components/chart/toolbarIcons';
import SidePanel from '@/components/chart/SidePanel';
import { LINE_TOOLS, MEASURE_TOOLS, SHAPE_TOOLS, TEXT_TOOLS } from '@/components/chart/moreShapes';
import DrawingLayer, { isCursor, type Api, type Drawing, type Tool } from '@/components/chart/DrawingLayer';
import { STUDIES, TUNES, group, heikin, isHourly, type Bar, type Frame } from '@/components/chart/indicators';
import { useFeed } from '@/lib/feed';
import { align, linesOf, shownIn } from '@/components/chart/compute';
import EventLayer from '@/components/chart/EventLayer';
import { FIB_TOOLS } from '@/components/chart/fibGann';
import { MARKS, visibleEvents, type ChartEvent, type MarkKind } from '@/lib/chartEvents';
import SymbolSearch from '@/components/chart/SymbolSearch';
import IndicatorLegend, { type IndConfig } from '@/components/chart/IndicatorLegend';
import { getServerTheme, getTheme, subscribeTheme } from '@/lib/theme';
import IndicatorSettings from '@/components/chart/IndicatorSettings';
import IndicatorDialog from '@/components/chart/IndicatorDialog';
import type { UseWatchlistsReturn } from '@/hooks/useWatchlists';
import type { StockIndicatorResult } from '@/types';

const RANGES = [['5 Năm', 0], ['1 Năm', 250], ['6 Tháng', 130], ['1 Tháng', 22], ['1 Tuần', 5]] as const;
const TYPES = { candle: 'Nến', hollow: 'Nến rỗng', heikin: 'Heikin Ashi', bar: 'Thanh OHLC', line: 'Đường', area: 'Vùng', baseline: 'Đường cơ sở' };
type Ind = string;
const TEMPLATES: [string, Ind[]][] = [['Mặc định', ['vol', 'ma20', 'ma50']], ['Xu hướng dài', ['vol', 'ma50', 'ma200']], ['Động lượng', ['vol', 'ema9', 'ema21', 'rsi', 'macd']], ['Dao động', ['bb', 'stoch', 'vol']], ['Chỉ nến', []]];
const GROUPS: { title: string; icon: React.ComponentType<LucideProps>; items: (readonly [Tool, string, React.ComponentType<LucideProps>])[] }[] = [
  { title: 'Con trỏ', icon: CrossIcon, items: [['cursor', 'Đường chéo', Crosshair], ['dot', 'Dấu chấm', Dot], ['pointer', 'Mũi tên', MousePointer2], ['eraser', 'Tẩy (bấm vào hình)', Eraser]] },
  { title: 'Đường', icon: TrendIcon, items: [['trend', 'Đường xu hướng', TrendingUp], ['ray', 'Tia', ArrowUpRight], ['extended', 'Đường kéo dài', MoveDiagonal], ['hline', 'Đường ngang', Minus], ['vline', 'Đường dọc', GitCommitVertical], ['channel', 'Kênh song song (3 điểm)', Rows3], ...LINE_TOOLS] },
  { title: 'Fibonacci', icon: FibIcon, items: [...FIB_TOOLS] },
  { title: 'Mô hình', icon: PatternIcon, items: [['xabcd', 'XABCD (5 điểm)', Waypoints]] },
  { title: 'Vị thế', icon: PositionIcon, items: [['long', 'Vị thế mua', TrendingUp], ['short', 'Vị thế bán', TrendingDown], ...MEASURE_TOOLS] },
  { title: 'Hình vẽ', icon: BrushIcon, items: [['brush', 'Cọ vẽ tay', Brush], ['rect', 'Hình chữ nhật', Square], ...SHAPE_TOOLS] },
  { title: 'Chữ', icon: TextIcon, items: [['text', 'Ghi chữ', Type], ...TEXT_TOOLS] },
];
const EMOJIS = '😀 😃 😄 😁 😆 😅 😂 🤣 😊 😇 🙂 😉 😍 🥰 😘 😋 😜 🤨 🧐 🤓 😎 🤩 🥳 😏 😒 😞 😔 😟 🙁 😣 😢 😭 😤 😠 😡 🤯 😳 🥶 😱 😨 🤗 🤔 🤫 😶 😐 🙄 😴 🤢 🤑 🤡 💩 👻 💀 👽 🤖 👋 👌 ✌️ 🤞 👈 👉 👆 👇 👍 👎 👏 🙏 💪 🐂 🐻 🐳 🦈 🚀 🔥 💎 💰 💸 📈 📉 🎯 💡 ⏰ 🏆 ❤️ 💔 ⭐ ✅ ❌ ⚠️ ❓ ❗ ⬆️ ⬇️ 🚩 🏁'.split(' ');
// thư viện vẽ trên canvas không đọc được biến CSS nên khai báo màu theo giao diện ở đây
const CANVAS = {
  dark: { background: '#171b26', text: '#b2b5be', grid: '#232735', border: '#2b2b43' },
  light: { background: '#ffffff', text: '#434651', grid: '#eef0f3', border: '#e0e3eb' },
};
const DEFAULTS = { frame: 'D' as Frame, type: 'candle' as keyof typeof TYPES, inds: TEMPLATES[0][1], grid: true, watermark: false };

const FRAMES: [string, [Frame, string][]][] = [
  ['GIỜ', [['1H', '1 giờ'], ['2H', '2 giờ'], ['3H', '3 giờ']]],
  ['NGÀY', [['D', '1 ngày'], ['W', '1 tuần'], ['M', '1 tháng']]],
];
const price = (v: number) => (Math.abs(v) >= 1000 ? v / 1000 : v).toFixed(2);
const short = (v: number, d?: number) => (v >= 1e6 ? `${(v / 1e6).toFixed(d ?? 3)} M` : v >= 1e3 ? `${(v / 1e3).toFixed(d ?? 1)} K` : v.toFixed(d ?? 0));
const load = <T,>(key: string, def: T): T => {
  try { return JSON.parse(localStorage.getItem(key) ?? '') as T; } catch { return def; }
};
const save = (key: string, v: unknown) => { try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* bộ nhớ bị chặn */ } };

/** Hình vẽ của bản trước: mỗi đường là 1 hoặc 2 điểm. */
const loadDrawings = (): Record<string, Drawing[]> => load('prochart:draw', Object.fromEntries(
  Object.entries(load<Record<string, Drawing['pts'][]>>('prochart:lines', {}))
    .map(([k, lines]) => [k, lines.map((pts, i): Drawing => ({ id: i + 1, kind: pts.length === 1 ? 'hline' : 'trend', pts }))])));

// đường gióng chỉ hiện với con trỏ đường chéo
const crosshair = (lines: boolean) => ({ mode: CrosshairMode.Normal, vertLine: { visible: lines, labelVisible: lines }, horzLine: { visible: lines, labelVisible: lines } });
const btn = (on = false) => `flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-semibold ${on ? 'bg-violet-600 text-white' : 'text-slate-300 hover:bg-slate-700'}`;
const item = (on = false) => `flex w-full items-center gap-2 whitespace-nowrap rounded px-2 py-1.5 text-left text-sm ${on ? 'bg-violet-600 text-white' : 'hover:bg-slate-700'}`;
const pop = 'absolute z-30 max-h-72 min-w-44 overflow-y-auto rounded-lg border border-slate-700 bg-slate-800 p-1 shadow-xl';
const Sep = () => <span className="mx-0.5 h-5 w-px bg-slate-700" />;

export default function ProChart({ data, wl, initialSymbol, onFundamental }: { data: StockIndicatorResult[]; wl: UseWatchlistsReturn; initialSymbol?: string; onFundamental: (t: string) => void }) {
  const [tabs, setTabs] = useState<string[]>(() => {
    const saved = load('prochart:tabs', [wl.activeWatchlist?.tickers[0] ?? 'VCB']);
    return initialSymbol && !saved.includes(initialSymbol) ? [...saved, initialSymbol] : saved;
  });
  const [symbol, setSymbol] = useState(() => initialSymbol ?? tabs[0] ?? 'VCB');
  const [layout, setLayout] = useState(() => ({ ...DEFAULTS, ...load<Partial<typeof DEFAULTS>>('prochart:layout', {}) }));
  const [mine, setMine] = useState<Ind[] | null>(() => load('prochart:template', null));
  const [saved, setSaved] = useState(false);
  const [bars, setBars] = useState<{ symbol: string; list: Bar[]; hourly?: boolean; error?: boolean; source?: string }>({ symbol: '', list: [] });
  const [compare, setCompare] = useState<{ symbol: string; list: Bar[] } | null>(null);
  const [percent, setPercent] = useState(false);
  const [log, setLog] = useState(false);
  const [range, setRange] = useState(130);
  const [tool, setTool] = useState<Tool>('cursor');
  const [picked, setPicked] = useState<Record<string, Tool>>({});
  // kiểu con trỏ đã chọn, giữ nguyên sau khi vẽ xong hoặc bấm Esc
  const [look, setLook] = useState<'cursor' | 'dot' | 'pointer'>(() => load('prochart:cursor', 'cursor'));
  const lookRef = useRef(look);
  useEffect(() => {
    lookRef.current = look;
    save('prochart:cursor', look);
    api.current?.chart.applyOptions({ crosshair: crosshair(look === 'cursor') });
  }, [look]);
  const [emoji, setEmoji] = useState(EMOJIS[0]);
  const [magnet, setMagnet] = useState(false);
  const [keep, setKeep] = useState(false);
  const [locked, setLocked] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [drawings, setDrawings] = useState(loadDrawings);
  const [redo, setRedo] = useState<Drawing[]>([]);
  const [menu, setMenu] = useState('');
  const [picking, setPicking] = useState(false);
  const [search, setSearch] = useState<string | null>(null); // chuỗi gõ sẵn khi mở hộp tìm mã
  const [corp, setCorp] = useState({ symbol: '', name: '', board: '' });
  const [events, setEvents] = useState<{ symbol: string; list: ChartEvent[]; error?: boolean }>({ symbol: '', list: [] });
  const [off, setOff] = useState<MarkKind[]>(() => load('prochart:events-off', []));
  const [allNews, setAllNews] = useState<boolean>(() => load('prochart:events-all', false));
  useEffect(() => { save('prochart:events-all', allNews); }, [allNews]);
  const [hover, setHover] = useState<Bar | null>(null);
  const [now, setNow] = useState('');
  const box = useRef<HTMLDivElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const area = useRef<HTMLDivElement>(null);
  const api = useRef<Api | null>(null);
  const { frame, type, inds, grid, watermark } = layout;
  const hourly = isHourly(frame);
  const span = hourly ? '1h' : '5y';
  const ready = bars.symbol === symbol && !!bars.hourly === hourly;
  const theme = useSyncExternalStore(subscribeTheme, getTheme, getServerTheme);
  // ẩn/hiện, tham số và màu của từng chỉ báo
  const [cfg, setCfg] = useState<Record<string, IndConfig>>(() => load('prochart:ind-config', {}));
  useEffect(() => { save('prochart:ind-config', cfg); }, [cfg]);
  const [tuning, setTuning] = useState(''); // chỉ báo đang mở hộp cài đặt
  const [links, setLinks] = useState<boolean>(() => load('prochart:event-links', true));
  useEffect(() => { save('prochart:event-links', links); }, [links]);
  const feed = useFeed();
  const volSymbol = cfg.vol?.symbol;
  const [volSrc, setVolSrc] = useState<{ symbol: string; list: Bar[] }>({ symbol: '', list: [] });
  useEffect(() => {
    if (!volSymbol) return;
    let alive = true;
    fetch(`/api/chart/${volSymbol}?range=${span}&source=${feed}`).then(r => (r.ok ? r.json() : Promise.reject()))
      .then((list: Bar[]) => { if (alive) setVolSrc({ symbol: volSymbol, list }); })
      .catch(() => { if (alive) setVolSrc({ symbol: volSymbol, list: [] }); });
    return () => { alive = false; };
  }, [volSymbol, feed, span]);
  const set = (p: Partial<typeof DEFAULTS>) => { setLayout(l => ({ ...l, ...p })); setSaved(false); };

  useEffect(() => { save('prochart:tabs', tabs); }, [tabs]);
  useEffect(() => { save('prochart:draw', drawings); }, [drawings]);
  useEffect(() => {
    let alive = true;
    fetch(`/api/chart/${symbol}?range=${span}&source=${feed}`)
      .then(async r => {
        if (!r.ok) throw r.status;
        const list: Bar[] = await r.json();
        if (alive) setBars({ symbol, list, hourly, source: r.headers.get('X-Source') ?? '' });
      })
      .catch(() => { if (alive) setBars({ symbol, list: [], hourly, error: true }); });
    return () => { alive = false; };
  }, [symbol, feed, span, hourly]);

  useEffect(() => { save('prochart:events-off', off); }, [off]);
  useEffect(() => {
    let alive = true;
    fetch(`/api/chart-events/${symbol}`)
      .then(r => (r.ok ? r.json() : Promise.reject(r.status)))
      .then((list: ChartEvent[]) => { if (alive) setEvents({ symbol, list }); })
      .catch(() => { if (alive) setEvents({ symbol, list: [], error: true }); });
    return () => { alive = false; };
  }, [symbol]);
  const marked = useMemo(() => (events.symbol === symbol ? visibleEvents(events.list, off, allNews) : []), [events, symbol, off, allNews]);

  useEffect(() => {
    if (!box.current || !ready || !bars.list.length) return;
    const raw = group(bars.list, frame);
    const list = type === 'heikin' ? heikin(raw) : raw;
    const paint = CANVAS[theme], lines = grid ? paint.grid : 'transparent';
    const chart = createChart(box.current, {
      autoSize: true,
      crosshair: crosshair(lookRef.current === 'cursor'),
      layout: { background: { color: paint.background }, textColor: paint.text, fontSize: 13 },
      grid: { vertLines: { color: lines }, horzLines: { color: lines } },
      rightPriceScale: { borderColor: paint.border, mode: percent || compare ? PriceScaleMode.Percentage : log ? PriceScaleMode.Logarithmic : PriceScaleMode.Normal },
      timeScale: { borderColor: paint.border, timeVisible: hourly },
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
    if (inds.includes('vol') && !cfg.vol?.hidden && shownIn(cfg.vol, frame)) {
      const source = volSymbol ? align(raw, volSrc.symbol === volSymbol ? volSrc.list : []) : raw;
      const digits = cfg.vol?.precision;
      const volFormat = digits == null ? { type: 'volume' as const } : { type: 'custom' as const, minMove: 1, formatter: (v: number) => short(v, digits) };
      const alpha = Math.round((cfg.vol?.opacity ?? 50) * 2.55).toString(16).padStart(2, '0');
      const shape = cfg.vol?.volPlot ?? 'columns';
      if (!cfg.vol?.volOff) {
        const common = { priceScaleId: 'vol', priceFormat: volFormat, lastValueVisible: cfg.vol?.axisLabel !== false, priceLineVisible: false };
        const points = source.map((b, i) => ({ time: at(b), value: b.volume, color: `${b.close >= (cfg.vol?.prevClose ? source[i - 1]?.close ?? b.open : b.open) ? cfg.vol?.lines?.[0]?.color ?? '#089981' : cfg.vol?.lines?.[1]?.color ?? '#f23645'}${alpha}` }));
        const vol = shape === 'columns' ? chart.addSeries(HistogramSeries, common)
          : shape === 'area' ? chart.addSeries(AreaSeries, { ...common, lineColor: '#64748b', topColor: `#64748b${alpha}`, bottomColor: '#64748b00' })
          : chart.addSeries(LineSeries, { ...common, lineWidth: 1, lineType: shape === 'step' ? 1 : 0 });
        vol.setData(shape === 'area' ? points.map(({ time, value }) => ({ time, value })) : points);
      }
      chart.priceScale('vol').applyOptions({ scaleMargins: { top: 0.8, bottom: 0 } });
      for (const l of linesOf('vol', source, cfg.vol)) {
        if (l.off) continue;
        const style = cfg.vol?.lines?.[l.i];
        chart.addSeries(LineSeries, { ...quiet, priceScaleId: 'vol', priceFormat: volFormat, color: style?.color ?? l.color, lineWidth: style?.width ?? 1, lineStyle: [0, 1, 2][style?.style ?? 0],
          lineType: style?.plot === 'step' ? 1 : 0, lineVisible: style?.plot !== 'dots', pointMarkersVisible: style?.plot === 'dots', pointMarkersRadius: 1.5 })
          .setData(list.flatMap((b, i) => (l.v[i] == null ? [] : [{ time: at(b), value: l.v[i]! }])));
      }
    }
    let pane = 1;
    // Đường vẽ sau nằm trên. MA/EMA (nhất là đường đã đổi định dạng) vẽ sau cùng để không bị đường
    // trùng giá trị che mất, ví dụ MA 20 với đường giữa Bollinger. Chỉ báo có khung riêng giữ nguyên thứ tự.
    const rank = (id: string) => (STUDIES[id]?.pane ? 0 : cfg[id]?.lines ? 2 : /^(ma|ema)\d+$/.test(id) ? 1 : 0);
    for (const id of [...inds].sort((a, b) => rank(a) - rank(b))) {
      const study = STUDIES[id];
      const tune = TUNES[id], c = cfg[id];
      if (id === 'vol' || c?.hidden || !shownIn(c, frame)) continue;
      const plots = linesOf(id, raw, c);
      if (!plots.length) continue;
      const where = study.pane ? pane++ : 0;
      const digits = c?.precision;
      const format = digits != null ? { priceFormat: { type: 'custom' as const, minMove: 10 ** -digits, formatter: (v: number) => (where === 0 && Math.abs(v) >= 1000 ? v / 1000 : v).toFixed(digits) } }
        : where === 0 ? { priceFormat } : {};
      const offset = c?.offset ?? 0;
      let leveled = false;
      plots.forEach(p => {
        const line = c?.lines?.[p.i];
        if (p.off) return;
        const dots = p.dots || line?.plot === 'dots', labeled = c?.axisLabel !== false;
        const points = list.flatMap((b, i) => {
          const v = p.v[i - offset];
          return v == null || !Number.isFinite(v) ? [] : [{ time: at(b), value: v, ...(p.bar && { color: v >= 0 ? '#08998199' : '#f2364599' }) }];
        });
        const series = p.bar
          ? chart.addSeries(HistogramSeries, { priceLineVisible: false, lastValueVisible: labeled, ...format }, where)
          : chart.addSeries(LineSeries, { ...quiet, lastValueVisible: labeled, lineType: line?.plot === 'step' ? 1 : 0, ...format, color: line?.color ?? p.color, lineWidth: line?.width ?? 1, lineStyle: [0, 1, 2][line?.style ?? 0], ...(dots && { lineVisible: false, pointMarkersVisible: true, pointMarkersRadius: 1.5 }) }, where);
        series.setData(points);
        if (!leveled && tune?.levels) {
          leveled = true;
          tune.levels.forEach((v, k) => series.createPriceLine({ price: c?.levels?.[k] ?? v, color: '#64748b', lineWidth: 1, lineStyle: 2, axisLabelVisible: false }));
        }
      });
    }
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
    else if (hourly) chart.timeScale().setVisibleLogicalRange({ from: list.length - 150, to: list.length + 3 });
    else chart.timeScale().fitContent();
    chart.subscribeCrosshairMove(p => setHover(raw.find(b => b.time === p.time) ?? null));
    api.current = { chart, main, list };
    return () => { api.current = null; chart.remove(); };
  }, [bars, symbol, frame, type, inds, grid, compare, log, percent, range, cfg, theme, volSymbol, volSrc, ready, hourly]);

  // Kéo nền lên/xuống: thư viện chỉ cho dời giá khi tắt tự co giãn, nên tắt ngay lúc nhấn chuột.
  // Chỉ bấm hoặc kéo ngang thì bật lại, để giá vẫn tự co giãn như cũ. Nút "tự động" đưa về mặc định.
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    let y = 0, moved = false, restore = false;
    let x = 0;
    const move = (e: PointerEvent) => {
      if (Math.abs(e.clientY - y) > 8) moved = true;
      // chỉ đổi thành bàn tay khi thật sự đang kéo
      if (Math.hypot(e.clientX - x, e.clientY - y) > 3) el.classList.add('panning');
    };
    const up = () => {
      el.classList.remove('panning');
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      if (restore && !moved) api.current?.chart.priceScale('right').applyOptions({ autoScale: true });
    };
    const down = (e: PointerEvent) => {
      const a = api.current, r = el.getBoundingClientRect();
      // chỉ khung giá, không tính thang giá bên phải và các khung chỉ báo bên dưới
      if (!a || e.button !== 0 || e.clientX - r.left > a.chart.timeScale().width() || e.clientY - r.top > a.chart.panes()[0].getHeight()) return;
      const scale = a.chart.priceScale('right');
      x = e.clientX; y = e.clientY; moved = false; restore = scale.options().autoScale;
      scale.applyOptions({ autoScale: false });
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', up);
      window.addEventListener('pointercancel', up);
    };
    // lăn chuột trên thang giá: lăn xuống thu nhỏ, lăn lên phóng to theo chiều dọc
    const wheel = (e: WheelEvent) => {
      const a = api.current, r = el.getBoundingClientRect();
      if (!a || !e.deltaY || e.clientX - r.left <= a.chart.timeScale().width()) return;
      // tìm khung (giá hoặc chỉ báo) đang nằm dưới con trỏ
      const pane = a.chart.panes().findIndex(p => {
        const box = p.getHTMLElement()?.getBoundingClientRect();
        return box && e.clientY >= box.top && e.clientY <= box.bottom;
      });
      if (pane < 0) return;
      const scale = a.chart.priceScale('right', pane), range = scale.getVisibleRange();
      if (!range) return;
      e.preventDefault(); e.stopPropagation(); // không cuộn trang, không thu phóng trục thời gian
      // thang log: đọc ra giá nhưng ghi vào phải đổi sang đơn vị log của thư viện (log10 + 4)
      const log = scale.options().mode === PriceScaleMode.Logarithmic;
      const from = log ? Math.log10(range.from + 1e-4) + 4 : range.from, to = log ? Math.log10(range.to + 1e-4) + 4 : range.to;
      const step = Math.max(-200, Math.min(200, e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY));
      const mid = (from + to) / 2, half = (to - from) / 2 * Math.exp(step * 0.0012);
      scale.setVisibleRange({ from: mid - half, to: mid + half });
    };
    el.addEventListener('pointerdown', down, true);
    el.addEventListener('wheel', wheel, { capture: true, passive: false });
    return () => { el.removeEventListener('pointerdown', down, true); el.removeEventListener('wheel', wheel, true); up(); };
  }, []);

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
      if (search !== null || picking || (e.target as HTMLElement).closest('input, textarea, select, [contenteditable=true], [role=dialog]')) return;
      // đang ở biểu đồ mà gõ chữ hoặc số thì mở hộp tìm mã
      if (!e.ctrlKey && !e.metaKey && !e.altKey && /^[a-z0-9]$/i.test(e.key)) { e.preventDefault(); setMenu(''); setTool('cursor'); setSearch(e.key.toUpperCase()); return; }
      if (e.key === 'Escape') { setTool('cursor'); setMenu(''); }
      if (e.altKey && e.code === 'KeyF') { e.preventDefault(); setTool('fib'); setPicked(p => ({ ...p, Fibonacci: 'fib' })); setHidden(false); setMenu(''); }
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
  /** Bấm mã trong danh sách: đổi mã ngay trên tab đang mở (mã đã có tab thì chuyển sang tab đó). */
  const swap = (t: string) => {
    if (!tabs.includes(t)) setTabs(x => (x.includes(symbol) ? x.map(v => (v === symbol ? t : v)) : [...x, t].slice(-6)));
    open(t);
  };
  const close = (t: string) => {
    const rest = tabs.filter(x => x !== t);
    setTabs(rest);
    if (t === symbol) open(rest[0]);
  };
  const addCompare = (t: string) => {
    setMenu('');
    fetch(`/api/chart/${t}?range=${span}&source=${feed}`).then(r => (r.ok ? r.json() : Promise.reject()))
      .then((list: Bar[]) => setCompare({ symbol: t, list }))
      .catch(() => setCompare(null));
  };
  const compared = compare?.symbol;
  useEffect(() => {
    if (!compared) return;
    let alive = true;
    fetch(`/api/chart/${compared}?range=${span}&source=${feed}`).then(r => (r.ok ? r.json() : Promise.reject()))
      .then((list: Bar[]) => { if (alive) setCompare({ symbol: compared, list }); })
      .catch(() => {});
    return () => { alive = false; };
    // chỉ chạy khi đổi nguồn; lúc thêm mã so sánh đã tải ở addCompare
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [feed, span]);
  /** Ảnh chụp gồm cả lớp hình vẽ. */
  const screenshot = () => {
    const chart = api.current?.chart, svg = area.current?.querySelector<SVGSVGElement>('svg.drawing-layer');
    if (!chart || !svg || !box.current) return;
    const canvas = chart.takeScreenshot(), k = canvas.width / box.current.clientWidth;
    const done = () => { const a = document.createElement('a'); a.href = canvas.toDataURL(); a.download = `${symbol}.png`; a.click(); };
    const copy = svg.cloneNode(true) as SVGSVGElement;
    copy.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    const originals = svg.querySelectorAll('*'), copies = copy.querySelectorAll<SVGElement>('*');
    originals.forEach((el, i) => {
      if (!el.closest('[data-color], [data-width], [data-dash]')) return;
      const css = getComputedStyle(el);
      for (const name of ['stroke', 'stroke-width', 'stroke-dasharray', 'fill', 'fill-opacity']) copies[i].style.setProperty(name, css.getPropertyValue(name));
    });
    copy.querySelectorAll('[data-ui]').forEach(el => el.remove()); // bỏ vùng bấm và nút kéo
    const img = new Image();
    img.onload = () => { canvas.getContext('2d')?.drawImage(img, 0, 0, svg.clientWidth * k, svg.clientHeight * k); done(); };
    img.onerror = done;
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(copy.outerHTML)}`;
  };

  const own = ready ? bars.list : [];
  const all = group(own, frame);
  const shown = hover ?? all.at(-1);
  const before = shown && all[all.findIndex(b => b.time === shown.time) - 1];
  const change = shown && before ? shown.close - before.close : 0;
  const at = shown ? all.findIndex(b => b.time === shown.time) : -1;
  const volBars = useMemo(() => {
    const raw = group(ready ? bars.list : [], frame);
    return volSymbol ? align(raw, volSrc.symbol === volSymbol ? volSrc.list : []) : raw;
  }, [bars, ready, frame, volSymbol, volSrc]);
  const computed = useMemo(() => {
    const raw = group(ready ? bars.list : [], frame);
    return Object.fromEntries(inds.filter(k => STUDIES[k]).map(k => [k, linesOf(k, k === 'vol' ? volBars : raw, cfg[k])]));
  }, [bars, ready, frame, inds, cfg, volBars]);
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
  // nút trên thanh công cụ vẽ: co lại đều khi biểu đồ thấp
  const slot = 'flex min-h-0 w-full max-h-[45px] flex-1 items-center justify-center';
  const glyph = 'h-full max-h-7 w-7';
  const railBtn = (on: boolean) => `flex h-full max-h-10 w-10 items-center justify-center rounded-md hover:bg-[var(--chart-line)] ${on ? 'text-[#2962ff]' : ''}`;
  const sep = <span className="my-1 h-px w-10 shrink-0 bg-[var(--chart-sep)]" />;
  const side = (title: string, Icon: React.ComponentType<LucideProps>, onClick: () => void, on = false) => (
    <div className={slot}><button onClick={onClick} title={title} aria-label={title} aria-pressed={on} className={railBtn(on)}><Icon size={28} className={glyph} /></button></div>
  );

  return (
    <div ref={root} className="relative grid h-full gap-1 bg-[var(--chart-page)] lg:grid-cols-[minmax(0,1fr)_clamp(360px,29vw,560px)] lg:grid-rows-[minmax(0,1fr)]">
      <section className="flex h-[80dvh] min-h-0 flex-col rounded-lg border border-violet-400/60 bg-[var(--chart-bg)] lg:h-full">
        <div className="flex items-center gap-1 rounded-t-lg bg-[var(--chart-tabs)] px-2 py-1.5">
          {tabs.map(t => (
            <span key={t} className={`flex items-center rounded-md ${t === symbol ? 'bg-slate-700' : ''}`}>
              <button onClick={() => open(t)} className="px-2 py-1 text-sm font-bold">{t}</button>
              {tabs.length > 1 && <button onClick={() => close(t)} aria-label={`Đóng ${t}`} className="pr-1 text-slate-400"><X size={12} /></button>}
            </span>
          ))}
          <button onClick={() => { setMenu(''); setTool('cursor'); setSearch(''); }} title="Mở thêm mã" aria-label="Mở thêm mã" className={btn()}><Plus size={14} /></button>
        </div>

        <div className="flex flex-wrap items-center gap-1 border-b-4 border-[var(--chart-line)] px-2 py-1.5 [&_button]:text-sm">
          <button onClick={() => { setMenu(''); setTool('cursor'); setSearch(''); }} title="Tìm mã" aria-label="Tìm mã" className={btn(search !== null)}><Search size={14} /><b>{symbol}</b></button>
          {drop('compare', <PlusCircle size={16} />, 'So sánh mã', compare
            ? <div className={`${pop} left-0 top-full mt-1`}><button className={item()} onClick={() => { setCompare(null); setMenu(''); }}><X size={14} />Bỏ so sánh {compare.symbol}</button></div>
            : symbolForm(addCompare, 'So sánh với'), !!compare)}
          <Sep />
          {drop('frame', <b>{frame}</b>, 'Khung thời gian', <div className={`${pop} left-0 top-full mt-1`}>
            {FRAMES.map(([title, list]) => <Fragment key={title}>
              <p className="px-2 py-1 text-xs text-slate-400">{title}</p>
              {list.map(([v, l]) => <button key={v} className={item(frame === v)} onClick={() => { set({ frame: v }); setMenu(''); }}>{l}</button>)}
            </Fragment>)}
          </div>)}
          {drop('type', <><Spline size={15} />{TYPES[type]}</>, 'Kiểu biểu đồ', <div className={`${pop} left-0 top-full mt-1`}>
            {(Object.keys(TYPES) as (keyof typeof TYPES)[]).map(k => <button key={k} className={item(type === k)} onClick={() => { set({ type: k }); setMenu(''); }}>{TYPES[k]}</button>)}
          </div>)}
          <Sep />
          <button onClick={() => { setMenu(''); setTool('cursor'); setPicking(true); }} aria-expanded={picking} className={btn(picking)}><span className="italic">ƒx</span>Các chỉ báo</button>
          {drop('tpl', <><LayoutTemplate size={14} />Mẫu chỉ báo</>, 'Mẫu chỉ báo', <div className={`${pop} left-0 top-full mt-1`}>
            {[...TEMPLATES, ...(mine ? [['Mẫu của tôi', mine] as [string, Ind[]]] : [])].map(([name, list]) => <button key={name} className={item()} onClick={() => { set({ inds: list }); setMenu(''); }}>{name}</button>)}
            <button className={`${item()} border-t border-slate-700`} onClick={() => { setMine(inds); save('prochart:template', inds); setMenu(''); }}><Save size={14} />Lưu thành mẫu của tôi</button>
          </div>)}
          {drop('events', <>Sự kiện</>, 'Sự kiện trên biểu đồ', <div className={`${pop} left-0 top-full mt-1`}>
            {(Object.keys(MARKS) as MarkKind[]).filter(k => allNews || k !== 'meeting').map(k => <label key={k} className={item()}>
              <input type="checkbox" checked={!off.includes(k)} onChange={() => setOff(o => (o.includes(k) ? o.filter(x => x !== k) : [...o, k]))} />
              <b style={{ color: MARKS[k].color }}>{MARKS[k].letter}</b>{MARKS[k].label}
            </label>)}
            <label className={`${item()} border-t border-slate-700`}><input type="checkbox" checked={allNews} onChange={() => setAllNews(v => !v)} />Hiện tất cả công bố</label>
            <label className={item()}><input type="checkbox" checked={links} onChange={() => setLinks(v => !v)} />Link file công bố</label>
            {events.symbol === symbol && (events.error || !events.list.length) && <p className="px-2 py-1 text-xs text-slate-400">{events.error ? 'Không tải được sự kiện.' : 'Chưa có sự kiện.'}</p>}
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
          <div className="flex w-14 shrink-0 flex-col items-center border-r-4 border-[var(--chart-line)] py-1 text-[var(--chart-fg)]">
            {GROUPS.map(g => {
              const current = g.items.find(i => i[0] === (g.title === 'Con trỏ' && tool !== 'eraser' ? look : picked[g.title])) ?? g.items[0];
              const [id, name, ItemIcon] = current, on = g.items.some(i => i[0] === tool);
              // công cụ mặc định của nhóm dùng icon theo mẫu
              const Icon = current === g.items[0] ? g.icon : ItemIcon;
              const choose = (t: Tool) => { if (isCursor(t)) setLook(t); setTool(t); setPicked(p => ({ ...p, [g.title]: t })); setHidden(false); setMenu(''); };
              return (
                <div key={g.title} className={`group relative ${slot}`}>
                  <button onClick={() => choose(id)} title={name} aria-label={name} aria-pressed={on} className={railBtn(on)}><Icon size={28} className={glyph} /></button>
                  {g.items.length > 1 && <button onClick={() => toggle(g.title)} aria-label={`Thêm công cụ ${g.title}`} aria-expanded={menu === g.title}
                    className="absolute -right-1 top-0 h-full w-3 rounded bg-slate-700 text-xs text-slate-300 opacity-0 focus-visible:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-100">›</button>}
                  {menu === g.title && <div className={`${pop} left-full top-0 ml-2 ${'!max-h-[min(32rem,calc(100dvh-17rem))]'}`}>
                    {g.items.map(([t, label, I]) => <Fragment key={t}>
                      {t === 'gannbox' && <p className="mt-1 border-t border-slate-600 px-2 pb-1 pt-2 text-xs text-slate-400">GANN</p>}
                      <button className={`${item()} ${tool === t ? '!bg-[#4a5bf5] text-white' : ''}`} onClick={() => choose(t)}>
                        <I size={20} />{label}{t === 'fib' && <span className="ml-auto pl-8 text-xs text-slate-400">Alt + F</span>}
                      </button>
                    </Fragment>)}
                  </div>}
                </div>
              );
            })}
            <div className={`relative ${slot}`}>
              <button onClick={() => toggle('emoji')} title="Biểu tượng" aria-label="Biểu tượng" aria-expanded={menu === 'emoji'} className={railBtn(tool === 'emoji')}><SmileIcon className={glyph} /></button>
              {menu === 'emoji' && <div className={`${pop} left-full top-0 ml-2 grid w-72 grid-cols-8`}>
                {EMOJIS.map(e => <button key={e} className="rounded p-1 text-xl hover:bg-slate-700" onClick={() => { setEmoji(e); setTool('emoji'); setHidden(false); setMenu(''); }}>{e}</button>)}
              </div>}
            </div>
            {sep}
            {side('Thước đo', RulerIcon, () => setTool(t => (t === 'measure' ? 'cursor' : 'measure')), tool === 'measure')}
            {side('Phóng to vùng chọn', ZoomIcon, () => setTool(t => (t === 'zoom' ? 'cursor' : 'zoom')), tool === 'zoom')}
            {sep}
            {side('Nam châm: bám vào giá mở, cao, thấp, đóng', MagnetIcon, () => setMagnet(v => !v), magnet)}
            {side('Giữ công cụ để vẽ liên tiếp', DrawLockIcon, () => setKeep(v => !v), keep)}
            {side('Khoá hình vẽ', locked ? ClosedLockIcon : OpenLockIcon, () => setLocked(v => !v), locked)}
            {side('Ẩn hoặc hiện hình vẽ', hidden ? EyeOffIcon : EyeIcon, () => setHidden(v => !v), hidden)}
            {sep}
            {side('Xoá tất cả hình vẽ của mã này', TrashIcon, () => { if (!locked && lines.length) { setRedo(lines.filter(x => !x.locked).reverse()); write(lines.filter(x => x.locked)); } })}
            <div className={`relative mt-auto ${slot}`}>
              <button onClick={() => toggle('tree')} title="Danh sách hình vẽ" aria-label="Danh sách hình vẽ" aria-expanded={menu === 'tree'} className={railBtn(menu === 'tree')}><LayersIcon className={glyph} /></button>
              {menu === 'tree' && <div className={`${pop} bottom-0 left-full ml-2`}>
              {!lines.length && <p className="px-2 py-1 text-xs text-slate-400">Chưa có hình vẽ.</p>}
              {lines.map((d, i) => <div key={d.id} className="flex items-center justify-between gap-3 px-2 py-1 text-sm">
                <span className="whitespace-nowrap">{i + 1}. {GROUPS.flatMap(g => g.items).find(x => x[0] === d.kind)?.[1] ?? d.text ?? d.kind}</span>
                <button disabled={locked || d.locked} onClick={() => remove(d.id)} aria-label={`Xoá hình ${i + 1}`} className="text-rose-400 disabled:opacity-40"><X size={14} /></button>
              </div>)}
              </div>}
            </div>
          </div>

          <div ref={area} className="relative min-w-0 flex-1">
            <div className="pointer-events-none absolute left-3 top-2 z-10 space-y-0.5 text-sm text-slate-200">
              <p className="flex flex-wrap items-center gap-x-2 text-base">
                <span>{company?.name || symbol}{company?.board && ` - ${company.board}`} · {hourly ? frame : `1${frame}`}</span>
                {shown && <span className="text-sm tabular-nums" style={{ color: change >= 0 ? '#089981' : '#f23645' }}>
                  O{price(shown.open)} H{price(shown.high)} L{price(shown.low)} C{price(shown.close)} {change >= 0 ? '+' : ''}{(change / (shown.close >= 1000 ? 1000 : 1)).toFixed(2)} ({before ? (change / before.close * 100).toFixed(2) : '0.00'}%)
                </span>}
              </p>
              <IndicatorLegend
                items={inds.filter(k => STUDIES[k]).map(k => {
                  const c = cfg[k] ?? {}, tune = TUNES[k];
                  const args = k === 'vol' ? [...(volSymbol ? [volSymbol, ...(volSrc.symbol === volSymbol && !volSrc.list.length ? ['(không có dữ liệu)'] : [])] : []), c.maLen ?? 20] : [...(tune?.params.map(([, v], i) => c.p?.[i] ?? v) ?? []), ...(tune?.source ? [c.src ?? 'close'] : []), ...(tune ? [c.offset ?? 0] : [])];
                  const fmt = (v: number) => (k === 'vol' ? short(Math.round(v), c.precision) : c.precision != null ? (!STUDIES[k].pane && Math.abs(v) >= 1000 ? v / 1000 : v).toFixed(c.precision) : STUDIES[k].pane ? (Math.abs(v) >= 1e4 ? short(Math.round(v)) : v.toFixed(2)) : price(v));
                  return {
                    id: k,
                    name: tune?.short ?? STUDIES[k].name,
                    args: args.join(' '),
                    value: c.statusValues !== false && !c.hidden && shownIn(c, frame) && <span className="flex gap-2 tabular-nums">
                      {k === 'vol' && shown && <span style={{ color: change >= 0 ? '#089981' : '#f23645' }}>{short(volBars[at]?.volume ?? 0, c.precision)}</span>}
                      {computed[k]?.map(l => {
                        const v = l.v[at - (c.offset ?? 0)];
                        return !l.off && v != null && Number.isFinite(v) && <span key={l.i} style={{ color: c.lines?.[l.i]?.color ?? l.color }}>{fmt(v)}</span>;
                      })}
                    </span>,
                  };
                })}
                config={cfg}
                onConfig={(id, c) => setCfg(x => ({ ...x, [id]: c }))}
                onRemove={id => set({ inds: inds.filter(x => x !== id) })}
                onSettings={id => { setMenu(''); setTool('cursor'); setTuning(id); }}
                onClear={() => set({ inds: [] })}
              />
              {compare && <p className="text-xs text-slate-300">so với {compare.symbol}</p>}
            </div>
            {watermark && <p className="pointer-events-none absolute inset-0 z-[1] grid place-content-center text-7xl font-black text-slate-100/5">{symbol}</p>}
            {!own.length && <p className="absolute inset-0 grid place-content-center text-sm text-slate-400">{ready && bars.error ? `Không tải được biểu đồ ${symbol}.` : 'Đang tải biểu đồ...'}</p>}
            <div ref={box} className={`pan-chart absolute inset-0 ${look === 'dot' ? 'dot-cursor' : ''}`} />
            {!!own.length && <DrawingLayer key={symbol} api={api} tool={tool === 'cursor' ? look : tool} drawings={lines} emoji={emoji} magnet={magnet} locked={locked} hidden={hidden}
              onAdd={d => { write([...lines, d]); setRedo([]); }} onRemove={remove} onWrite={write} onDone={() => { if (!keep) setTool('cursor'); }} />}
            {!!own.length && <EventLayer ticker={symbol} links={links} key={`${symbol}-events`} api={api} events={marked} />}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 border-t-4 border-[var(--chart-line)] px-2 py-1.5 [&_button]:text-sm">
          {RANGES.map(([label, n]) => <button key={label} onClick={() => { set({ frame: 'D' }); setRange(n); api.current?.chart.priceScale('right').applyOptions({ autoScale: true }); }} className={btn(frame === 'D' && range === n)}>{label}</button>)}
          {ready && !hourly && bars.source && bars.source !== feed && <span role="status" className="ml-auto text-xs text-amber-400">{feed === 'vietcap' ? 'Vietcap' : 'Yahoo'} không tải được, đang dùng {bars.source === 'vietcap' ? 'Vietcap' : 'Yahoo'}</span>}
          <span className="ml-auto text-xs tabular-nums text-slate-400">{now} (UTC+7)</span>
          <button onClick={() => { setPercent(v => !v); setLog(false); }} className={btn(percent || !!compare)}>%</button>
          <button onClick={() => { setLog(v => !v); setPercent(false); }} className={btn(log && !compare)}>log</button>
          <button onClick={() => api.current?.chart.priceScale('right').applyOptions({ autoScale: true })} className={`${btn()} !text-blue-500`}>tự động</button>
        </div>
      </section>

      {search !== null && <SymbolSearch initial={search} suggestions={wl.activeWatchlist?.tickers ?? []}
        onPick={t => { open(t); setSearch(null); }} onClose={() => setSearch(null)} />}

      {tuning && inds.includes(tuning) && <IndicatorSettings key={tuning} id={tuning} config={cfg[tuning] ?? {}}
        onChange={c => setCfg(x => ({ ...x, [tuning]: c }))} onClose={() => setTuning('')} />}

      {picking && <IndicatorDialog active={inds} onClose={() => setPicking(false)} onClear={() => set({ inds: [] })}
        onToggle={id => set({ inds: inds.includes(id) ? inds.filter(x => x !== id) : [...inds, id] })} />}

      <SidePanel symbol={symbol} data={data} wl={wl} onOpen={swap} onInfo={setCorp} onFundamental={onFundamental} />
    </div>
  );
}
