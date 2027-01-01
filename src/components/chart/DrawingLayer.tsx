"use client";

import { useEffect, useRef, useState } from 'react';
import type { IChartApi, ISeriesApi, Logical } from 'lightweight-charts';
import type { Bar } from './indicators';
import { getTheme } from '@/lib/theme';
import { MORE_NEED, MoreShape, TYPED, isMore, type MoreKind } from './moreShapes';
import { FIB_NEED, FibShape, isFib, type FibKind } from './fibGann';
import DrawingToolbar from './DrawingToolbar';

export type Point = { time: number; price: number };
export type Kind = 'trend' | 'ray' | 'extended' | 'hline' | 'vline' | 'channel' | 'rect' | FibKind | 'xabcd' | 'long' | 'short' | 'brush' | 'text' | 'emoji' | 'measure' | 'zoom' | MoreKind;
export type Tool = Kind | 'cursor' | 'dot' | 'pointer' | 'eraser';
/** Ba kiểu con trỏ (đường chéo, dấu chấm, mũi tên): không vẽ, chỉ chọn và kéo hình. */
export const isCursor = (t: Tool): t is 'cursor' | 'dot' | 'pointer' => t === 'cursor' || t === 'dot' || t === 'pointer';
export type Drawing = { id: number; kind: Kind; pts: Point[]; text?: string; color?: string; width?: 1 | 2 | 3 | 4; dash?: number; locked?: boolean };
export type Api = { chart: IChartApi; main: ISeriesApi<'Candlestick'> | ISeriesApi<'Bar'> | ISeriesApi<'Line'> | ISeriesApi<'Area'> | ISeriesApi<'Baseline'>; list: Bar[] };

const NEED: Partial<Record<Kind, number>> = { hline: 1, vline: 1, text: 1, emoji: 1, channel: 3, xabcd: 5, ...FIB_NEED, ...MORE_NEED };
const fmt = (v: number) => (Math.abs(v) >= 1000 ? v / 1000 : v).toLocaleString('vi-VN', { maximumFractionDigits: 2 });

/** Vị trí (có phần lẻ) của một mốc thời gian trong dãy nến. */
function indexOf(list: Bar[], time: number) {
  let i = list.length - 1;
  while (i > 0 && list[i].time > time) i--;
  const step = (list[i + 1]?.time ?? list[i].time + 86400) - list[i].time;
  return i + (time - list[i].time) / step;
}
function timeAt(list: Bar[], index: number) {
  const i = Math.max(0, Math.min(list.length - 1, Math.floor(index)));
  const step = (list[i + 1]?.time ?? list[i].time + 86400) - list[i].time;
  return list[i].time + (index - i) * step;
}

interface Props {
  api: React.RefObject<Api | null>;
  tool: Tool;
  drawings: Drawing[];
  emoji: string;
  magnet: boolean;
  locked: boolean;
  hidden: boolean;
  onAdd: (d: Drawing) => void;
  onRemove: (id: number) => void;
  onWrite: (list: Drawing[]) => void;
  onDone: () => void;
}

export default function DrawingLayer({ api, tool, drawings, emoji, magnet, locked, hidden, onAdd, onRemove, onWrite, onDone }: Props) {
  const [draft, setDraft] = useState<{ tool: Tool; pts: Point[] }>({ tool: 'cursor', pts: [] });
  const [mouse, setMouse] = useState<Point | null>(null);
  const [typing, setTyping] = useState<Point | null>(null);
  const [view, setView] = useState({ key: '', height: 0, width: 0 });
  const brushing = useRef(false);
  const free = tool === 'brush' || tool === 'highlight';
  const multiPoint = tool === 'path' || tool === 'polyline';
  const ref = useRef<SVGSVGElement>(null);
  const pts = draft.tool === tool ? draft.pts : [];
  const [sel, setSel] = useState(0); // id hình đang chọn
  const drag = useRef<{ id: number; point: number | null; start: Point; pts: Point[] } | null>(null);
  const selected = isCursor(tool) && !hidden ? drawings.find(d => d.id === sel) : undefined;
  const newId = () => drawings.reduce((m, d) => Math.max(m, d.id), 0) + 1;
  const change = (next: Drawing) => onWrite(drawings.map(d => (d.id === next.id ? next : d)));
  const remove = (d: Drawing) => { if (!locked && !d.locked) { onRemove(d.id); setSel(0); } };

  // bấm ra ngoài hoặc Esc thì bỏ chọn, phím Delete xoá hình đang chọn
  useEffect(() => {
    if (!selected) return;
    const outside = (e: PointerEvent) => { if (!(e.target as Element).closest('[data-draw]')) setSel(0); };
    const key = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input, textarea, select, [role=dialog]')) return;
      if (e.key === 'Escape') setSel(0);
      if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); remove(selected); }
    };
    document.addEventListener('pointerdown', outside, true);
    window.addEventListener('keydown', key);
    return () => { document.removeEventListener('pointerdown', outside, true); window.removeEventListener('keydown', key); };
  });

  /** Bắt đầu kéo cả hình (point = null) hoặc một điểm của hình. */
  const grab = (e: React.PointerEvent, d: Drawing, point: number | null) => {
    if (!isCursor(tool) || e.button !== 0) return;
    setSel(d.id);
    const start = fromEvent(e);
    if (!start || locked || d.locked) return;
    drag.current = { id: d.id, point, start, pts: d.pts };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const dragTo = (p: Point) => {
    const g = drag.current, list = api.current?.list, d = drawings.find(x => x.id === g?.id);
    if (!g || !list || !d) return;
    const step = indexOf(list, p.time) - indexOf(list, g.start.time), rise = p.price - g.start.price;
    change({ ...d, pts: g.point === null
      ? g.pts.map(v => ({ time: timeAt(list, indexOf(list, v.time) + step), price: v.price + rise }))
      : g.pts.map((v, i) => (i === g.point ? p : v)) });
  };

  // Vẽ lại khi người dùng kéo, thu phóng hoặc đổi thang giá
  useEffect(() => {
    let frame = 0;
    const watch = () => {
      const a = api.current;
      if (a) {
        const r = a.chart.timeScale().getVisibleLogicalRange();
        const height = a.chart.panes()[0].getHeight(), width = a.chart.timeScale().width();
        const last = a.list[a.list.length - 1].close;
        const key = [r?.from, r?.to, a.main.priceToCoordinate(last), a.main.priceToCoordinate(last * 1.1), height, width].join();
        setView(v => (v.key === key ? v : { key, height, width }));
      }
      frame = requestAnimationFrame(watch);
    };
    watch();
    return () => cancelAnimationFrame(frame);
  }, [api]);

  // Toạ độ phụ thuộc vào thang đo hiện tại của biểu đồ (đọc từ ref, cập nhật qua `view`)
  const toXY = (p: Point): [number, number] => {
    const a = api.current!;
    const i = indexOf(a.list, p.time), lo = Math.floor(i);
    const at = (n: number) => a.chart.timeScale().logicalToCoordinate(n as Logical) ?? 0;
    return [at(lo) + (at(lo + 1) - at(lo)) * (i - lo), a.main.priceToCoordinate(p.price) ?? 0];
  };
  const fromEvent = (e: React.PointerEvent): Point | null => {
    const a = api.current, box = ref.current?.getBoundingClientRect();
    if (!a || !box) return null;
    const logical = a.chart.timeScale().coordinateToLogical(e.clientX - box.left);
    let price = a.main.coordinateToPrice(e.clientY - box.top);
    if (logical == null || price == null) return null;
    let index: number = logical;
    if (magnet) {
      index = Math.max(0, Math.min(a.list.length - 1, Math.round(logical)));
      const b = a.list[index], target: number = price;
      price = [b.open, b.high, b.low, b.close].reduce((best, v) => (Math.abs(v - target) < Math.abs(best - target) ? v : best)) as typeof price;
    }
    return { time: timeAt(a.list, index), price };
  };

  const finish = (kind: Kind, list: Point[], text?: string) => {
    if (kind === 'zoom') {
      const a = api.current!;
      const [from, to] = list.map(p => indexOf(a.list, p.time)).sort((x, y) => x - y);
      if (to - from > 1) a.chart.timeScale().setVisibleLogicalRange({ from, to });
    } else { const id = newId(); onAdd({ id, kind, pts: list, text }); setSel(id); }
    setDraft({ tool, pts: [] });
    onDone();
  };

  const down = (e: React.PointerEvent) => {
    const p = fromEvent(e);
    if (!p || isCursor(tool) || tool === 'eraser') return;
    if (TYPED.includes(tool)) { e.preventDefault(); setTyping(p); return; } // chặn để ô nhập không mất focus ngay
    if (free) { brushing.current = true; e.currentTarget.setPointerCapture(e.pointerId); setDraft({ tool, pts: [p] }); return; }
    // thước đo: bấm lần thứ ba để xoá và đo lại
    if (tool === 'measure' && pts.length === 2) { setDraft({ tool, pts: [p] }); return; }
    const next = [...pts, p];
    if (tool !== 'measure' && next.length === (NEED[tool] ?? 2)) finish(tool, next, tool === 'emoji' ? emoji : undefined);
    else setDraft({ tool, pts: next });
  };
  const move = (e: React.PointerEvent) => {
    const p = fromEvent(e);
    setMouse(p);
    if (p) dragTo(p);
    if (p && brushing.current) setDraft(d => ({ tool: d.tool, pts: [...d.pts, p] }));
  };
  const up = () => {
    drag.current = null;
    if (!brushing.current) return;
    brushing.current = false;
    if (pts.length > 1) finish(tool as Kind, pts);
  };

  const shape = (d: Drawing) => {
    const xy = d.pts.map(toXY), [a, b = a, c] = xy, [p, q = p] = d.pts;
    const W = view.width, H = view.height, line = { stroke: '#e879f9', strokeWidth: 2, fill: 'none' };
    const seg = (x1: number, y1: number, x2: number, y2: number, extra: React.SVGProps<SVGLineElement> = {}) => <line x1={x1} y1={y1} x2={x2} y2={y2} {...line} {...extra} />;
    const label = (x: number, y: number, t: string, fill = '#f5d0fe', size = 11) => <text x={x} y={y} fill={fill} fontSize={size} fontWeight="bold">{t}</text>;
    const reach = (from: number[], to: number[], k: number) => [from[0] + (to[0] - from[0]) * k, from[1] + (to[1] - from[1]) * k];
    const far = (W * 2) / Math.max(1, Math.abs(b[0] - a[0]));
    if (isFib(d.kind)) return <FibShape kind={d.kind} xy={xy} prices={d.pts.map(v => v.price)} width={W} height={H} fmt={fmt} />;
    const ink = getTheme() === 'light' ? '#131722' : '#f8fafc';
    if (isMore(d.kind)) {
      const list = api.current!.list;
      return <MoreShape kind={d.kind} xy={xy} prices={d.pts.map(v => v.price)} idx={d.pts.map(v => indexOf(list, v.time))} bars={list}
        toXY={(i, price) => toXY({ time: timeAt(list, i), price })} width={W} height={H} fmt={fmt} ink={ink} text={d.text} />;
    }
    switch (d.kind) {
      case 'hline': return <>{seg(0, a[1], W, a[1])}{label(W - 60, a[1] - 4, fmt(p.price))}</>;
      case 'vline': return seg(a[0], 0, a[0], H);
      case 'trend': return seg(a[0], a[1], b[0], b[1]);
      case 'ray': { const e = reach(a, b, far); return seg(a[0], a[1], e[0], e[1]); }
      case 'extended': { const s = reach(a, b, -far), e = reach(a, b, far); return seg(s[0], s[1], e[0], e[1]); }
      case 'channel': {
        if (!c) return seg(a[0], a[1], b[0], b[1]);
        const slope = (b[1] - a[1]) / (b[0] - a[0] || 1), off = c[1] - (a[1] + slope * (c[0] - a[0]));
        return <><polygon points={`${a} ${b} ${b[0]},${b[1] + off} ${a[0]},${a[1] + off}`} fill="#a855f722" />{seg(a[0], a[1], b[0], b[1])}{seg(a[0], a[1] + off, b[0], b[1] + off)}</>;
      }
      case 'rect': return <rect x={Math.min(a[0], b[0])} y={Math.min(a[1], b[1])} width={Math.abs(b[0] - a[0])} height={Math.abs(b[1] - a[1])} stroke="#e879f9" strokeWidth="2" fill="#a855f722" />;
      case 'xabcd': return <><polyline points={xy.join(' ')} {...line} />{xy.map((v, i) => <g key={i}>{label(v[0] - 4, v[1] - 6, 'XABCD'[i])}</g>)}</>;
      case 'brush': return <polyline points={xy.join(' ')} {...line} strokeLinejoin="round" strokeLinecap="round" />;
      case 'text': return label(a[0], a[1], d.text ?? '', ink, 14);
      case 'emoji': return <text x={a[0]} y={a[1]} fontSize="24" textAnchor="middle" dominantBaseline="middle">{d.text}</text>;
      case 'long': case 'short': {
        // điểm 1 là giá vào, điểm 2 là mục tiêu; cắt lỗ bằng nửa khoảng cách (R:R = 2)
        const target = d.kind === 'long' ? Math.abs(q.price - p.price) : -Math.abs(q.price - p.price);
        const y = (v: number) => toXY({ time: p.time, price: v })[1];
        const x = Math.min(a[0], b[0]), w = Math.max(60, Math.abs(b[0] - a[0]));
        const box = (v: number, fill: string) => <rect x={x} y={Math.min(a[1], y(v))} width={w} height={Math.abs(y(v) - a[1])} fill={fill} />;
        return <>{box(p.price + target, '#10b98140')}{box(p.price - target / 2, '#f43f5e40')}{seg(x, a[1], x + w, a[1], { stroke: ink, strokeWidth: 1 })}
          {label(x + 4, y(p.price + target) + 12, `Mục tiêu ${fmt(p.price + target)}`)}{label(x + 4, a[1] - 4, `Vào ${fmt(p.price)}`)}{label(x + 4, y(p.price - target / 2) - 4, `Cắt lỗ ${fmt(p.price - target / 2)}`)}</>;
      }
      default: { // thước đo và khung zoom
        const list = api.current!.list, up = q.price >= p.price;
        const bars = Math.round(indexOf(list, q.time) - indexOf(list, p.time));
        return <><rect x={Math.min(a[0], b[0])} y={Math.min(a[1], b[1])} width={Math.abs(b[0] - a[0])} height={Math.abs(b[1] - a[1])} fill={up ? '#10b98133' : '#f43f5e33'} />
          {d.kind === 'measure' && label(Math.min(a[0], b[0]), Math.min(a[1], b[1]) - 6, `${up ? '+' : ''}${fmt(q.price - p.price)} (${fmt((q.price / p.price - 1) * 100)}%), ${bars} nến`, ink, 12)}</>;
      }
    }
  };

  const active = !isCursor(tool) && tool !== 'eraser';
  const preview = active && pts.length && mouse && !free && !(tool === 'measure' && pts.length === 2) ? [...pts, mouse] : pts;
  const ready = view.key !== '';

  return (
    <>
      <svg ref={ref} width={view.width} height={view.height} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
        onDoubleClick={() => { if (multiPoint && pts.length > 2) finish(tool as Kind, pts.slice(0, -1)); }}
        className="drawing-layer absolute left-0 top-0 z-[5] overflow-hidden" style={{ pointerEvents: active ? 'all' : 'none', cursor: 'crosshair', touchAction: 'none' }}>
        {ready && !hidden && drawings.map(d => (
          <g key={d.id} data-draw onClick={() => { if (tool === 'eraser' && !locked && !d.locked) onRemove(d.id); }}>
            {/* kiểu người dùng chọn được áp bằng CSS (globals.css) lên mọi nét của hình */}
            <g data-kind={d.kind} data-color={d.color ? '' : undefined} data-width={d.width ? '' : undefined} data-dash={d.dash != null ? '' : undefined}
              style={{ '--dc': d.color, '--dw': `${(d.width ?? 2) * (d.kind === 'highlight' ? 8 : d.kind === 'arrowmark' ? 3.5 : 1)}px`, '--dd': [undefined, '2 4', '8 5'][d.dash ?? 0] ?? 'none' } as React.CSSProperties}>{shape(d)}</g>
            {/* bản trong suốt, nét to để dễ bấm trúng */}
            {(isCursor(tool) || tool === 'eraser') && <g data-ui className={tool === 'eraser' ? 'draw-hit draw-erase' : 'draw-hit'} onPointerDown={e => grab(e, d, null)}>{shape(d)}</g>}
          </g>
        ))}
        {ready && selected && selected.pts.map((p, i) => {
          // nét vẽ tay chỉ hiện hai đầu
          if (selected.pts.length > 12 && i !== 0 && i !== selected.pts.length - 1) return null;
          const [x, y] = toXY(p);
          return <circle key={i} data-ui data-draw cx={x} cy={y} r="6" fill="var(--chart-bg)" stroke="#4a5af7" strokeWidth="2"
            onPointerDown={e => grab(e, selected, selected.pts.length > 12 ? null : i)} style={{ pointerEvents: 'all', cursor: selected.locked || locked ? 'default' : 'pointer' }} />;
        })}
        {ready && active && preview.length > 1 && <g opacity="0.8">{shape({ id: 0, kind: tool, pts: preview })}</g>}
      </svg>
      {selected && <DrawingToolbar key={selected.id} drawing={selected} onChange={change} onRemove={() => remove(selected)}
        onClone={() => { const id = newId(); onAdd({ ...selected, id, locked: false, pts: selected.pts.map(v => ({ ...v, price: v.price * 1.02 })) }); setSel(id); }}
        onOrder={front => { const rest = drawings.filter(x => x.id !== selected.id); onWrite(front ? [...rest, selected] : [selected, ...rest]); }} />}
      {typing && <input autoFocus aria-label="Nội dung chữ" placeholder="Gõ rồi Enter" className="absolute left-2 top-10 z-20 rounded bg-slate-800 px-2 py-1 text-sm"
        onBlur={() => setTyping(null)}
        onKeyDown={e => {
          if (e.key === 'Escape') setTyping(null);
          if (e.key === 'Enter' && e.currentTarget.value.trim()) { finish(tool as Kind, [typing], e.currentTarget.value.trim()); setTyping(null); }
        }} />}
    </>
  );
}
