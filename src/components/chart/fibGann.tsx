// 15 công cụ Fibonacci và Gann: tên, icon, số điểm cần bấm và cách vẽ (tính theo pixel)
import type { LucideProps } from 'lucide-react';

const icon = (d: string) => function FibIcon({ size = 17, ...p }: LucideProps) {
  return <svg {...p} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>;
};

export const FIB_TOOLS = [
  ['fib', 'Fibonacci thoái lui', icon('M3 5h18M3 10h18M3 15h18M3 20h18')],
  ['fibext', 'Fibonacci Mở rộng Dựa trên Xu hướng', icon('M3 20h18M3 15h18M3 11l8-7 4 4 6-3')],
  ['fibchannel', 'Kênh Fibonacci', icon('M3 11 21 3M3 16l18-8M3 21l18-8')],
  ['fibtime', 'Fibonacci vùng thời gian', icon('M4 4v16M8 4v16M13 4v16M20 4v16')],
  ['fibfan', 'Fibonacci kháng cự dạng quạt', icon('M4 3v17h17M4 20 20 4M4 20 20 11M4 20 11 4')],
  ['fibtrendtime', 'Fibonacci vùng Thời gian Dựa trên Xu hướng', icon('M3 5l4 14 4-4M11 4v16M16 4v16M20 4v16')],
  ['fibcircles', 'Các vòng Fibonacci', icon('M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10M12 11a1 1 0 1 0 0 2 1 1 0 0 0 0-2')],
  ['fibspiral', 'Fibonacci hình xoắn ốc', icon('M12 12a2 2 0 0 1 4 0 4 4 0 0 1-8 0 6 6 0 0 1 12 0 8 8 0 0 1-16 0')],
  ['fibarcs', 'Fibonacci kháng cự dạng cung', icon('M3 9a9 9 0 0 0 18 0M7 9a5 5 0 0 0 10 0M11 9a1 1 0 0 0 2 0')],
  ['fibwedge', 'Fibonacci hình cái nêm', icon('M4 3v17h17M4 6a14 14 0 0 1 14 14M4 11a9 9 0 0 1 9 9')],
  ['pitchfan', 'Mô hình Pitchfork dạng quạt', icon('M3 21 21 3M3 21 21 11M3 21 13 3M13 4l8 8')],
  ['gannbox', 'Mô hình Hộp Gann', icon('M3 3h18v18H3zM9 3v18M15 3v18M3 9h18M3 15h18')],
  ['gannfixed', 'Khu vực Gann cố định', icon('M3 3h18v18H3zM3 21 21 3M3 21 21 12M3 21 12 3M3 12a9 9 0 0 1 9 9')],
  ['gannsquare', 'Mô hình Gann vuông', icon('M3 3h18v18H3zM3 3l18 18M3 21 21 3M12 3v18M3 12h18')],
  ['gannfan', 'Quạt Gann', icon('M3 21 21 3M3 21 21 13M3 21 11 3M3 21h18M3 21V3')],
] as const;

export type FibKind = (typeof FIB_TOOLS)[number][0];
export const FIB_NEED: Partial<Record<FibKind, number>> = { fibext: 3, fibchannel: 3, fibtrendtime: 3, fibwedge: 3, pitchfan: 3 };
export const isFib = (k: string): k is FibKind => FIB_TOOLS.some(t => t[0] === k);

const LEVELS = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1];
const EXT = [...LEVELS, 1.618, 2.618];
const BOX = [0, 0.25, 0.382, 0.5, 0.618, 0.75, 1];
const COLORS = ['#94a3b8', '#f43f5e', '#f59e0b', '#10b981', '#14b8a6', '#38bdf8', '#818cf8', '#3b82f6', '#e879f9', '#f472b6'];
type XY = [number, number];

interface Args { kind: FibKind; xy: XY[]; prices: number[]; width: number; height: number; fmt: (v: number) => string }

export function FibShape({ kind, xy, prices, width, height, fmt }: Args) {
  const [a, b = a, c] = xy;
  const color = (i: number) => COLORS[i % COLORS.length];
  const line = (p: number[], q: number[], i: number, key: React.Key = i) => <line key={key} x1={p[0]} y1={p[1]} x2={q[0]} y2={q[1]} stroke={color(i)} strokeWidth={1.3} />;
  const text = (x: number, y: number, t: string | number, i: number) => <text x={x} y={y} fill={color(i)} fontSize={11} fontWeight="bold">{t}</text>;
  const path = (d: string, i: number, key: React.Key = i) => <path key={key} d={d} stroke={color(i)} strokeWidth={1.3} fill="none" />;
  const lerp = (p: number[], q: number[], k: number): XY => [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k];
  const reach = Math.hypot(width, height) * 2;
  const ray = (from: number[], through: number[], i: number, key: React.Key = i) => line(from, lerp(from, through, reach / (Math.hypot(through[0] - from[0], through[1] - from[1]) || 1)), i, key);
  const dx = b[0] - a[0], dy = b[1] - a[1], r = Math.hypot(dx, dy);
  const vertical = (x: number, label: string | number, i: number) => <g key={i}>{line([x, 0], [x, height], i)}{text(x + 3, height - 6, label, i)}</g>;

  // công cụ 3 điểm khi mới bấm 2 điểm: chỉ hiện đoạn dẫn
  if (FIB_NEED[kind] && !c) return line(a, b, 0);
  const guide = <polyline points={xy.join(' ')} fill="none" stroke="#94a3b8" strokeDasharray="4 4" />;

  switch (kind) {
    case 'fib': return <>{LEVELS.map((k, i) => {
      const y = b[1] - dy * k, right = Math.max(a[0], b[0]);
      return <g key={k}>{line([Math.min(a[0], b[0]), y], [right, y], i)}{text(right + 4, y + 4, `${k} (${fmt(prices[1] + (prices[0] - prices[1]) * k)})`, i)}</g>;
    })}</>;
    case 'fibext': return <>{guide}{EXT.map((k, i) => {
      const y = c![1] + dy * k, x = c![0] + Math.max(80, Math.abs(dx));
      return <g key={k}>{line([c![0], y], [x, y], i)}{text(x + 4, y + 4, `${k} (${fmt(prices[2] + (prices[1] - prices[0]) * k)})`, i)}</g>;
    })}</>;
    case 'fibchannel': {
      const off = c![1] - (a[1] + (dy / (dx || 1)) * (c![0] - a[0]));
      return <>{EXT.map((k, i) => <g key={k}>{line([a[0], a[1] + off * k], [b[0], b[1] + off * k], i)}{text(b[0] + 4, b[1] + off * k + 4, k, i)}</g>)}</>;
    }
    case 'fibtime': return <>{[0, 1, 2, 3, 5, 8, 13, 21, 34, 55].map((k, i) => vertical(a[0] + dx * k, k, i))}</>;
    case 'fibtrendtime': return <>{guide}{[0, 0.382, 0.618, 1, 1.382, 1.618, 2, 2.618].map((k, i) => vertical(c![0] + dx * k, k, i))}</>;
    case 'fibfan': return <>{LEVELS.map((k, i) => {
      const p = [b[0], b[1] - dy * k];
      return <g key={k}>{ray(a, p, i)}{text(p[0] + 4, p[1], k, i)}</g>;
    })}</>;
    case 'fibcircles': return <>{EXT.slice(1).map((k, i) => <g key={k}><circle cx={a[0]} cy={a[1]} r={r * k} stroke={color(i)} fill="none" />{text(a[0] - 8, a[1] - r * k - 2, k, i)}</g>)}</>;
    case 'fibarcs': {
      // nửa đường tròn tâm ở điểm thứ hai, quay về phía điểm đầu
      const up = a[1] < b[1];
      return <>{guide}{[0.236, 0.382, 0.5, 0.618, 0.786, 1].map((k, i) => <g key={k}>{path(`M${b[0] - r * k} ${b[1]}A${r * k} ${r * k} 0 0 ${up ? 1 : 0} ${b[0] + r * k} ${b[1]}`, i)}{text(b[0] - 8, b[1] + (up ? -1 : 1) * r * k, k, i)}</g>)}</>;
    }
    case 'fibspiral': {
      const start = Math.atan2(dy, dx), phi = 1.618034;
      const points: string[] = [];
      for (let t = -4 * Math.PI; t <= 4 * Math.PI; t += Math.PI / 36) {
        const radius = r * phi ** (t / (Math.PI / 2));
        if (radius > reach) break;
        points.push(`${a[0] + radius * Math.cos(start + t)},${a[1] + radius * Math.sin(start + t)}`);
      }
      return <>{guide}<polyline points={points.join(' ')} fill="none" stroke={color(5)} strokeWidth={1.5} /></>;
    }
    case 'fibwedge': {
      const from = Math.atan2(dy, dx), to = Math.atan2(c![1] - a[1], c![0] - a[0]);
      const sweep = Math.atan2(Math.sin(to - from), Math.cos(to - from));
      const at = (angle: number, radius: number) => [a[0] + radius * Math.cos(angle), a[1] + radius * Math.sin(angle)];
      return <>{line(a, at(from, r), 0, 'from')}{line(a, at(from + sweep, r), 0, 'to')}{LEVELS.slice(1).map((k, i) => <g key={k}>
        {path(`M${at(from, r * k)}A${r * k} ${r * k} 0 0 ${sweep > 0 ? 1 : 0} ${at(from + sweep, r * k)}`, i + 1)}{text(at(from, r * k)[0], at(from, r * k)[1] - 3, k, i + 1)}</g>)}</>;
    }
    case 'pitchfan': return <>{line(b, c!, 0, 'base')}{[0, 0.25, 0.382, 0.5, 0.618, 0.75, 1].map((k, i) => ray(a, lerp(b, c!, k), i))}</>;
    case 'gannfan': return <>{([[1, 8], [1, 4], [1, 3], [1, 2], [1, 1], [2, 1], [3, 1], [4, 1], [8, 1]] as const).map(([p, t], i) => {
      // đường 1x1 đi qua điểm thứ hai; p đơn vị giá trên t đơn vị thời gian
      const q = [a[0] + dx, a[1] + dy * (p / t)];
      return <g key={i}>{ray(a, q, i)}{text(q[0] + 4, q[1], `${p}x${t}`, i)}</g>;
    })}</>;
    case 'gannbox': return <>{BOX.map((k, i) => <g key={k}>
      {line([a[0] + dx * k, a[1]], [a[0] + dx * k, b[1]], i, 'v')}{line([a[0], a[1] + dy * k], [b[0], a[1] + dy * k], i, 'h')}
      {text(a[0] + dx * k - 8, Math.min(a[1], b[1]) - 4, k, i)}{text(Math.max(a[0], b[0]) + 4, a[1] + dy * k + 4, k, i)}
    </g>)}</>;
    case 'gannfixed': case 'gannsquare': {
      // "cố định" giữ hình vuông theo pixel; "vuông" theo đúng khung hai điểm đã bấm
      const side = Math.max(Math.abs(dx), Math.abs(dy));
      const w = kind === 'gannfixed' ? side * (Math.sign(dx) || 1) : dx, h = kind === 'gannfixed' ? side * (Math.sign(dy) || -1) : dy;
      const at = (x: number, y: number) => [a[0] + w * x, a[1] + h * y];
      return <>
        {[0, 0.2, 0.4, 0.6, 0.8, 1].map(k => <g key={k} opacity={0.5}>{line(at(k, 0), at(k, 1), 0, 'v')}{line(at(0, k), at(1, k), 0, 'h')}</g>)}
        {[[1, 0.25], [1, 0.5], [1, 1], [0.5, 1], [0.25, 1]].map(([x, y], i) => line(at(0, 0), at(x, y), i + 1, `fan${i}`))}
        {[0.2, 0.4, 0.6, 0.8, 1].map((k, i) => path(`M${at(k, 0)}A${Math.abs(w * k)} ${Math.abs(h * k)} 0 0 ${w * h > 0 ? 1 : 0} ${at(0, k)}`, i + 3, `arc${k}`))}
      </>;
    }
  }
}
