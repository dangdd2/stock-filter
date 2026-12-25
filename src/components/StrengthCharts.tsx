import { useState } from 'react';
import { statusOf, STATUS_COLOR, type RrgPoint, type Status, type Strength } from '@/lib/rrg';

export interface Line { name: string; color: string; rrg: RrgPoint[]; rs: Strength['rs'] }

const W = 700, H = 620, L = 40, R = 12, T = 12, B = 40;
const num = (n: number) => n.toLocaleString('vi-VN', { maximumFractionDigits: 2 });
const date = (day: string) => day.split('-').reverse().join('-');
const Empty = () => <p className="text-sm text-slate-400 py-10 text-center">Tích chọn mã hoặc ngành ở bảng bên trái để vẽ. Mã mới niêm yết có thể chưa đủ lịch sử.</p>;

export function RrgChart({ lines }: { lines: Line[] }) {
  const [hover, setHover] = useState<{ name: string; p: RrgPoint } | null>(null);
  const drawn = lines.filter(l => l.rrg.length);
  if (!drawn.length) return <Empty />;

  // Trục đối xứng quanh 100 để bốn góc phần tư bằng nhau
  const span = Math.ceil(Math.max(4, ...drawn.flatMap(l => l.rrg.flatMap(p => [Math.abs(p.x - 100), Math.abs(p.y - 100)]))) * 1.1);
  const px = (v: number) => L + ((v - 100 + span) / (2 * span)) * (W - L - R);
  const py = (v: number) => T + ((100 + span - v) / (2 * span)) * (H - T - B);
  const ticks = Array.from({ length: 9 }, (_, i) => 100 - span + (i * span) / 4);
  const mx = px(100), my = py(100);
  const quads: [Status, number, number, 'start' | 'end'][] = [
    ['Phục hồi', L, T, 'start'], ['Dẫn dắt', mx, T, 'end'], ['Đội sổ', L, my, 'start'], ['Suy yếu', mx, my, 'end'],
  ];

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Biểu đồ luân chuyển tương đối RRG" onMouseLeave={() => setHover(null)}>
      {quads.map(([status, x, y, anchor]) => {
        const w = x === L ? mx - L : W - R - mx, h = y === T ? my - T : H - B - my;
        const tx = anchor === 'start' ? x + 8 : x + w - 8, ty = y === T ? y + 8 : y + h - 32;
        return (
          <g key={status}>
            <rect x={x} y={y} width={w} height={h} fill={STATUS_COLOR[status]} opacity="0.12" />
            <rect x={anchor === 'start' ? tx : tx - 86} y={ty} width="86" height="24" rx="3" fill={STATUS_COLOR[status]} />
            <text x={anchor === 'start' ? tx + 43 : tx - 43} y={ty + 16} textAnchor="middle" fontSize="12" fontWeight="700" fill="#fff">{status}</text>
          </g>
        );
      })}
      {ticks.map(v => (
        <g key={v} fontSize="11" fill="currentColor">
          <line x1={px(v)} x2={px(v)} y1={T} y2={H - B} stroke="currentColor" opacity="0.12" />
          <line x1={L} x2={W - R} y1={py(v)} y2={py(v)} stroke="currentColor" opacity="0.12" />
          <text x={px(v)} y={H - B + 16} textAnchor="middle">{num(v)}</text>
          <text x={L - 6} y={py(v) + 4} textAnchor="end">{num(v)}</text>
        </g>
      ))}
      <path d={`M${mx} ${T}V${H - B}M${L} ${my}H${W - R}`} stroke="currentColor" strokeWidth="1.5" strokeDasharray="6 4" />
      <text x={(L + W - R) / 2} y={H - 6} textAnchor="middle" fontSize="12" fill="currentColor">Sức mạnh →  (trục dọc: Đà)</text>
      {drawn.map(l => {
        const end = l.rrg[l.rrg.length - 1], prev = l.rrg[l.rrg.length - 2] ?? end;
        const angle = (Math.atan2(py(end.y) - py(prev.y), px(end.x) - px(prev.x)) * 180) / Math.PI;
        return (
          <g key={l.name} fill={l.color}>
            <polyline points={l.rrg.map(p => `${px(p.x)},${py(p.y)}`).join(' ')} fill="none" stroke={l.color} strokeWidth="1.8" />
            {l.rrg.slice(0, -1).map(p => (
              <circle key={p.day} cx={px(p.x)} cy={py(p.y)} r="3" onMouseEnter={() => setHover({ name: l.name, p })} />
            ))}
            <path d="M7 0L-5 -6L-5 6Z" transform={`translate(${px(end.x)} ${py(end.y)}) rotate(${angle})`} onMouseEnter={() => setHover({ name: l.name, p: end })} />
            <text x={px(end.x)} y={py(end.y) - 10} textAnchor="middle" fontSize="13" fontWeight="700">{l.name}</text>
          </g>
        );
      })}
      {hover && (() => {
        const status = statusOf(hover.p);
        const x = Math.min(px(hover.p.x) + 12, W - 182), y = Math.min(py(hover.p.y) + 8, H - 110);
        return (
          <g transform={`translate(${x} ${y})`} fontSize="12" fill="#0f172a" pointerEvents="none">
            <rect width="172" height="82" rx="6" fill="#fff" />
            <text x="10" y="18" fontWeight="700">{hover.name} · <tspan fill={STATUS_COLOR[status]}>{status}</tspan></text>
            <text x="10" y="37">Ngày: {date(hover.p.day)}</text>
            <text x="10" y="55">Đà: {num(hover.p.y)}</text>
            <text x="10" y="73">Sức mạnh: {num(hover.p.x)}</text>
          </g>
        );
      })()}
    </svg>
  );
}

export function RsChart({ lines }: { lines: Line[] }) {
  const [at, setAt] = useState<number | null>(null);
  const days = [...new Set(lines.flatMap(l => l.rs.map(p => p.day)))].sort();
  if (days.length < 2) return <Empty />;
  const x = (i: number) => L + (i / (days.length - 1)) * (W - L - 70);
  const y = (v: number) => T + (1 - v / 100) * (H - T - B);
  const order = new Map(days.map((d, i) => [d, i]));
  const day = at === null ? null : days[Math.min(at, days.length - 1)];

  return (
    <>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Biểu đồ sức mạnh tương đối RS"
        onMouseLeave={() => setAt(null)}
        onMouseMove={e => {
          const box = e.currentTarget.getBoundingClientRect();
          const i = Math.round(((((e.clientX - box.left) / box.width) * W - L) / (W - L - 70)) * (days.length - 1));
          setAt(Math.min(days.length - 1, Math.max(0, i)));
        }}>
        {[0, 20, 40, 60, 80, 100].map(v => (
          <g key={v}>
            <line x1={L} x2={W - 70} y1={y(v)} y2={y(v)} stroke="currentColor" opacity="0.15" />
            <text x={L - 6} y={y(v) + 4} textAnchor="end" fontSize="11" fill="currentColor">{v}</text>
          </g>
        ))}
        {[0, 0.25, 0.5, 0.75, 1].map(f => {
          const i = Math.round(f * (days.length - 1));
          return <text key={f} x={x(i)} y={H - B + 18} textAnchor="middle" fontSize="11" fill="currentColor">{date(days[i]).slice(0, 5)}</text>;
        })}
        {lines.filter(l => l.rs.length).map(l => {
          const end = l.rs[l.rs.length - 1];
          return (
            <g key={l.name}>
              <polyline points={l.rs.map(p => `${x(order.get(p.day)!)},${y(p.value)}`).join(' ')} fill="none" stroke={l.color} strokeWidth="1.5" />
              <text x={x(order.get(end.day)!) + 6} y={y(end.value) + 4} fontSize="12" fontWeight="700" fill={l.color}>{l.name}</text>
            </g>
          );
        })}
        {day && <line x1={x(order.get(day)!)} x2={x(order.get(day)!)} y1={T} y2={H - B} stroke="currentColor" strokeDasharray="4 4" />}
      </svg>
      <p className="text-xs min-h-4 flex flex-wrap gap-3">
        {day && <span>{date(day)}</span>}
        {day && lines.map(l => {
          const p = l.rs.find(r => r.day === day);
          return p && <span key={l.name} style={{ color: l.color }}>{l.name}: {num(p.value)}</span>;
        })}
      </p>
    </>
  );
}
