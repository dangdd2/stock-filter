import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, ArrowUpRight, ChartBar, Circle, Flag, Highlighter, MessageSquare, Minus, Plus, Ruler, Spline, Square, StickyNote, Tag, Triangle, TrendingUp, Waypoints } from 'lucide-react';
import type { Bar } from './indicators';

export const LINE_TOOLS = [['info', 'Đường thông tin', TrendingUp], ['angle', 'Góc xu hướng', TrendingUp], ['hray', 'Tia nằm ngang', Minus], ['cross', 'Đường giao nhau', Plus], ['regression', 'Xu hướng hồi quy', TrendingUp], ['flattop', 'Mặt phẳng đỉnh/đáy (3 điểm)', Minus], ['disjoint', 'Kênh không kết nối (4 điểm)', Spline], ['pitchfork', 'Pitchfork (3 điểm)', Waypoints], ['schiff', 'Schiff Pitchfork', Waypoints], ['modschiff', 'Schiff Pitchfork biến đổi', Waypoints], ['inside', 'Pitchfork mặt trong', Waypoints]] as const;
export const MEASURE_TOOLS = [['forecast', 'Dự đoán', ArrowUpRight], ['avwap', 'Anchored VWAP', Spline], ['profile', 'KL theo giá (khoảng cố định)', ChartBar], ['prange', 'Khoảng giá', Ruler], ['drange', 'Phạm vi ngày', Ruler], ['pdrange', 'Phạm vi ngày và giá', Ruler]] as const;
export const SHAPE_TOOLS = [['highlight', 'Bút đánh dấu', Highlighter], ['arrowmark', 'Mũi tên đánh dấu', ArrowUpRight], ['arrow', 'Mũi tên', ArrowUpRight], ['aup', 'Mũi tên chỉ lên', ArrowUp], ['adown', 'Mũi tên chỉ xuống', ArrowDown], ['aleft', 'Mũi tên sang trái', ArrowLeft], ['aright', 'Mũi tên sang phải', ArrowRight], ['rrect', 'Chữ nhật xoay (3 điểm)', Square], ['path', 'Đường dẫn (bấm đúp để xong)', Waypoints], ['circle', 'Vòng tròn', Circle], ['ellipse', 'Hình elip', Circle], ['polyline', 'Polyline (bấm đúp để xong)', Waypoints], ['triangle', 'Tam giác (3 điểm)', Triangle], ['arc', 'Vòng cung (3 điểm)', Spline], ['curve', 'Đường cong (3 điểm)', Spline], ['dcurve', 'Đường cong đôi (4 điểm)', Spline]] as const;
export const TEXT_TOOLS = [['note', 'Ghi chú', StickyNote], ['callout', 'Chú thích', MessageSquare], ['comment', 'Bình luận', MessageSquare], ['pricelabel', 'Nhãn giá', Tag], ['pricenote', 'Ghi chú giá', Tag], ['signpost', 'Biển chỉ dẫn', Flag], ['flag', 'Cờ đánh dấu', Flag]] as const;

export type MoreKind = (typeof LINE_TOOLS | typeof MEASURE_TOOLS | typeof SHAPE_TOOLS | typeof TEXT_TOOLS)[number][0];
const ALL: readonly string[] = [...LINE_TOOLS, ...MEASURE_TOOLS, ...SHAPE_TOOLS, ...TEXT_TOOLS].map(t => t[0]);
export const isMore = (k: string): k is MoreKind => ALL.includes(k);
export const TYPED = ['text', 'note', 'callout', 'comment', 'signpost'];
export const MORE_NEED = { hray: 1, cross: 1, flattop: 3, disjoint: 4, pitchfork: 3, schiff: 3, modschiff: 3, inside: 3, avwap: 1, rrect: 3, path: 99, polyline: 99, triangle: 3, arc: 3, curve: 3, dcurve: 4, aup: 1, adown: 1, aleft: 1, aright: 1, note: 1, callout: 1, comment: 1, pricelabel: 1, pricenote: 1, signpost: 1, flag: 1 };

type XY = [number, number];
interface Props { kind: MoreKind; xy: XY[]; prices: number[]; idx: number[]; bars: Bar[]; toXY: (i: number, price: number) => XY; width: number; height: number; fmt: (v: number) => string; ink: string; text?: string }

export function MoreShape({ kind, xy, prices, idx, bars, toXY, width, height, fmt, ink, text }: Props) {
  const color = '#e879f9', fill = '#a855f722', st = { stroke: color, strokeWidth: 2, fill: 'none' };
  const [a, b = a, c = b, d = c] = xy;
  const L = (p: XY, q: XY, extra = {}) => <line x1={p[0]} y1={p[1]} x2={q[0]} y2={q[1]} {...st} {...extra} />;
  const T = (x: number, y: number, t: string, f = ink) => <text x={x} y={y} fill={f} fontSize="12" fontWeight="bold">{t}</text>;
  const P = (p: XY[], f = fill) => <polygon points={p.join(' ')} {...st} fill={f} />;
  const D = (s: string, extra = {}) => <path d={s} {...st} {...extra} />;
  const add = (p: XY, q: XY, k = 1): XY => [p[0] + q[0] * k, p[1] + q[1] * k];
  const vec = (p: XY, q: XY): XY => [q[0] - p[0], q[1] - p[1]];
  const mid = (p: XY, q: XY): XY => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
  const head = (p: XY, q: XY, size = 10) => { const t = Math.atan2(q[1] - p[1], q[0] - p[0]); const at = (o: number): XY => [q[0] - size * Math.cos(t + o), q[1] - size * Math.sin(t + o)]; return <polygon points={[q, at(0.45), at(-0.45)].join(' ')} fill={color} />; };
  const badge = (p: XY, t: string) => <><rect x={p[0]} y={p[1] - 22} width={t.length * 7 + 14} height={22} rx={4} fill="#4a5bf5" />{T(p[0] + 7, p[1] - 7, t, '#fff')}</>;
  const change = () => `${fmt(prices[1] - prices[0])} (${fmt((prices[1] / prices[0] - 1) * 100)}%)`;
  const lo = Math.max(0, Math.round(Math.min(...idx))), hi = Math.min(bars.length - 1, Math.round(Math.max(...idx)));
  const bar = Math.round((idx[1] ?? idx[0]) - idx[0]);

  switch (kind) {
    case 'info': return <>{L(a, b)}{badge(b, `${change()}, ${bar} nến`)}</>;
    case 'angle': return <>{L(a, b)}{L(a, [a[0] + 50, a[1]], { strokeDasharray: '4 3' })}{T(a[0] + 54, a[1] - 4, `${Math.round(Math.atan2(a[1] - b[1], b[0] - a[0]) * 180 / Math.PI)}°`)}</>;
    case 'hray': return <>{L(a, [width, a[1]])}{T(width - 60, a[1] - 4, fmt(prices[0]))}</>;
    case 'cross': return <>{L([0, a[1]], [width, a[1]])}{L([a[0], 0], [a[0], height])}</>;
    case 'regression': {
      const w = bars.slice(lo, hi + 1), n = w.length;
      if (n < 3) return L(a, b);
      const mx = (n - 1) / 2, my = w.reduce((s, x) => s + x.close, 0) / n;
      const k = w.reduce((s, x, i) => s + (i - mx) * (x.close - my), 0) / w.reduce((s, _, i) => s + (i - mx) ** 2, 0);
      const sd = Math.sqrt(w.reduce((s, x, i) => s + (x.close - my - k * (i - mx)) ** 2, 0) / n);
      const at = (m: number) => [toXY(lo, my - k * mx + m * sd), toXY(hi, my + k * mx + m * sd)];
      return <>{P([...at(2), ...at(-2).reverse()])}{L(...(at(0) as [XY, XY]), { strokeDasharray: '5 4' })}</>;
    }
    case 'flattop': return xy.length < 3 ? L(a, b) : P([a, b, [b[0], c[1]], [a[0], c[1]]]);
    case 'disjoint': return <>{L(a, b)}{xy.length > 3 && L(c, d)}</>;
    case 'pitchfork': case 'schiff': case 'modschiff': case 'inside': {
      if (xy.length < 3) return L(a, b);
      const m = mid(b, c);
      const from: XY = kind === 'schiff' ? [a[0], (a[1] + b[1]) / 2] : kind === 'modschiff' ? mid(a, b) : kind === 'inside' ? mid(b, m) : a;
      const dir = vec(from, m), k = (width * 2) / Math.max(1, Math.abs(dir[0]));
      return <>{L(a, b)}{L(b, c)}{[from, b, c].map((p, i) => <g key={i}>{L(p, add(p, dir, k))}</g>)}</>;
    }
    case 'forecast': return <>{L(a, b, { strokeDasharray: '6 4' })}{head(a, b)}{badge(b, `${fmt(prices[1])} · ${change()}`)}</>;
    case 'avwap': {
      // VWAP cộng dồn từ nến neo
      const pts = bars.slice(lo).reduce<{ pv: number; vol: number; p: XY[] }>((o, x, i) => { o.pv += (x.high + x.low + x.close) / 3 * x.volume; o.vol += x.volume; o.p.push(toXY(lo + i, o.vol ? o.pv / o.vol : x.close)); return o; }, { pv: 0, vol: 0, p: [] }).p;
      return <polyline points={pts.join(' ')} {...st} />;
    }
    case 'profile': {
      const w = bars.slice(lo, hi + 1);
      if (!w.length) return L(a, b);
      const min = Math.min(...w.map(x => x.low)), step = (Math.max(...w.map(x => x.high)) - min) / 24 || 1;
      const vols = Array<number>(24).fill(0);
      for (const x of w) vols[Math.min(23, Math.floor(((x.high + x.low + x.close) / 3 - min) / step))] += x.volume;
      const top = Math.max(...vols, 1), x0 = Math.min(a[0], b[0]), span = Math.abs(b[0] - a[0]);
      return <>{vols.map((v, i) => { const y1 = toXY(lo, min + step * (i + 1))[1], y2 = toXY(lo, min + step * i)[1]; return <rect key={i} x={x0} y={y1} width={span * v / top} height={Math.max(1, y2 - y1 - 1)} fill={v === top ? '#f59e0b99' : '#38bdf866'} />; })}</>;
    }
    case 'prange': case 'drange': case 'pdrange': {
      const label = [kind !== 'drange' && change(), kind !== 'prange' && `${bar} nến, ${Math.round((bars[hi].time - bars[lo].time) / 86400)} ngày`].filter(Boolean).join(' · ');
      return <><rect x={Math.min(a[0], b[0])} y={Math.min(a[1], b[1])} width={Math.abs(b[0] - a[0])} height={Math.abs(b[1] - a[1])} fill="#4a5bf533" />
        {kind !== 'drange' && <>{L([mid(a, b)[0], a[1]], [mid(a, b)[0], b[1]])}{head(a, [a[0], b[1]])}</>}{kind !== 'prange' && <>{L([a[0], mid(a, b)[1]], [b[0], mid(a, b)[1]])}{head(a, [b[0], a[1]])}</>}
        {badge([Math.min(a[0], b[0]), Math.min(a[1], b[1]) - 4], label)}</>;
    }
    case 'highlight': return <polyline points={xy.join(' ')} fill="none" stroke="#fde047" strokeOpacity="0.4" strokeWidth="16" strokeLinecap="round" strokeLinejoin="round" />;
    case 'arrow': return <>{L(a, b)}{head(a, b)}</>;
    case 'arrowmark': return <>{L(a, b, { strokeWidth: 7 })}{head(a, b, 24)}</>;
    case 'aup': case 'adown': case 'aleft': case 'aright': {
      const deg = { aup: 0, aright: 90, adown: 180, aleft: 270 }[kind];
      return <path transform={`translate(${a}) rotate(${deg})`} d="M0 0 L10 12 H4 V26 H-4 V12 H-10 Z" fill={kind === 'adown' ? '#f23645' : '#089981'} />;
    }
    case 'rrect': { if (xy.length < 3) return L(a, b); const [dx, dy] = vec(a, b), n: XY = [-dy, dx], k = ((c[0] - a[0]) * n[0] + (c[1] - a[1]) * n[1]) / (dx * dx + dy * dy || 1); return P([a, b, add(b, n, k), add(a, n, k)]); }
    case 'path': return <><polyline points={xy.join(' ')} {...st} />{xy.length > 1 && head(xy[xy.length - 2], xy[xy.length - 1])}</>;
    case 'polyline': return P(xy);
    case 'circle': return <circle cx={a[0]} cy={a[1]} r={Math.hypot(...vec(a, b))} {...st} fill={fill} />;
    case 'ellipse': return <ellipse cx={mid(a, b)[0]} cy={mid(a, b)[1]} rx={Math.abs(b[0] - a[0]) / 2} ry={Math.abs(b[1] - a[1]) / 2} {...st} fill={fill} />;
    case 'triangle': return P(xy);
    case 'arc': return xy.length < 3 ? L(a, b) : D(`M${a} Q${add(mid(a, b), vec(mid(a, b), c), 2)} ${b} Z`, { fill });
    case 'curve': return xy.length < 3 ? L(a, b) : D(`M${a} Q${add(mid(a, b), vec(mid(a, b), c), 2)} ${b}`);
    case 'dcurve': return xy.length < 4 ? <polyline points={xy.join(' ')} {...st} /> : D(`M${a} C${c} ${d} ${b}`);
    case 'note': return <><circle cx={a[0]} cy={a[1]} r="6" fill={color} />{T(a[0] + 10, a[1] + 4, text ?? '')}</>;
    case 'callout': return <>{L(a, add(a, [30, -30]))}{badge(add(a, [30, -30]), text ?? '…')}</>;
    case 'comment': return badge(a, text ?? '…');
    case 'pricelabel': return badge(a, fmt(prices[0]));
    case 'pricenote': return <>{L(a, add(a, [30, -30]))}{badge(add(a, [30, -30]), fmt(prices[0]))}</>;
    case 'signpost': return <>{L(a, add(a, [0, -36]))}{badge(add(a, [-10, -36]), text ?? '…')}</>;
    case 'flag': return <>{L(a, add(a, [0, -26]))}{P([add(a, [0, -26]), add(a, [18, -20]), add(a, [0, -14])], color)}</>;
  }
}
