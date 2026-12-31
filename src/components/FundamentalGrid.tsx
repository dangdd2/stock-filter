'use client';
import { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';

export type Period = { year: number; quarter: number };
export type Line = {
  key: string; name: string; values: (number | null)[];
  depth?: number; strong?: boolean; folded?: boolean; section?: boolean;
  unit?: string; average?: number | null; digits?: number; suffix?: string;
};

export function Picker({ label, value, options, onChange }: { label: string; value: string; options: string[]; onChange: (v: string) => void }) {
  return (
    <select aria-label={label} value={value} onChange={e => onChange(e.target.value)} className="rounded border border-[#33374a] bg-[#262a3b] px-2 py-1 text-sm">
      {options.map(o => <option key={o}>{o}</option>)}
    </select>
  );
}

const show = (v: number | null, digits: number, suffix = '') =>
  v == null ? '—' : `${v.toLocaleString('en-US', { maximumFractionDigits: digits })}${suffix}`;

/** Bảng nhiều kỳ: cột tên và tiêu đề đứng yên, dòng cha thu gọn được, rê chuột làm nổi cùng quý các năm. */
export function Grid({ periods, lines, extras = false }: { periods: Period[]; lines: Line[]; extras?: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<number | null>(null);
  const [toggled, setToggled] = useState<Set<string>>(new Set());
  const marked = hover ?? periods.at(-1)?.quarter;

  // mở bảng ở kỳ mới nhất
  useEffect(() => { if (box.current) box.current.scrollLeft = box.current.scrollWidth; }, [periods.length]);

  const flip = (key: string) => setToggled(s => { const next = new Set(s); if (!next.delete(key)) next.add(key); return next; });
  const parent = lines.map((l, i) => (lines[i + 1]?.depth ?? 0) > (l.depth ?? 0));
  const visible: number[] = [];
  let hiddenBelow = Infinity;
  lines.forEach((l, i) => {
    const depth = l.depth ?? 0;
    if (depth > hiddenBelow) return;
    hiddenBelow = parent[i] && !!l.folded !== toggled.has(l.key) ? depth : Infinity;
    visible.push(i);
  });

  const head = 'sticky top-0 z-10 border-r border-[#1a1b29] bg-[#262a3b] p-2 font-bold whitespace-nowrap';
  const tint = (p: Period) => (p.quarter && p.quarter === marked ? 'bg-[#352c5e]' : '');

  return (
    <div ref={box} className="max-h-[72vh] overflow-auto border border-[#33374a]" onMouseLeave={() => setHover(null)}>
      <table className="w-full border-separate border-spacing-0 text-sm tabular-nums">
        <thead>
          <tr>
            <th className={`${head} left-0 z-20 text-center`}>Thông tin</th>
            {extras && <><th className={head}>Đơn vị</th><th className={head}>TB 5 năm</th></>}
            {periods.map(p => <th key={`${p.year}-${p.quarter}`} className={`${head} text-right`}>{p.quarter ? `Q${p.quarter} ` : ''}{p.year}</th>)}
          </tr>
        </thead>
        <tbody>
          {visible.map(i => {
            const l = lines[i];
            const open = !!l.folded === toggled.has(l.key);
            const bg = 'bg-[#1a1b29] group-even:bg-[#1f2132] group-hover:bg-[#38295c]';
            return (
                <tr key={l.key} className="group">
                  <th scope="row" className={`sticky left-0 min-w-72 max-w-md px-2 py-1.5 text-left ${bg} ${l.section ? 'font-bold text-[#ff2b2b]' : l.strong || (parent[i] && !l.depth) ? 'font-bold' : 'font-medium'}`}>
                    <span className="flex items-center gap-1" style={{ paddingLeft: (l.depth ?? 0) * 16 }}>
                      {parent[i]
                        ? <button onClick={() => flip(l.key)} aria-expanded={open} aria-label={`${open ? 'Thu gọn' : 'Mở'} ${l.name}`}>{open ? <ChevronDown size={14} /> : <ChevronRight size={14} />}</button>
                        : <span className="w-3.5 shrink-0" />}
                      {l.name}
                    </span>
                  </th>
                  {extras && <><td className={`px-2 text-right whitespace-nowrap ${bg}`}>{l.unit}</td><td className={`px-2 text-right ${bg}`}>{l.section ? '' : show(l.average ?? null, l.digits ?? 1, l.suffix)}</td></>}
                  {periods.map((p, j) => (
                    <td key={j} onMouseEnter={() => setHover(p.quarter)} className={`px-3 text-right whitespace-nowrap group-hover:bg-[#38295c] ${tint(p) || 'group-even:bg-[#1f2132]'}`}>
                      {l.section ? '' : show(l.values[j], l.digits ?? 1, l.suffix)}
                    </td>
                  ))}
                </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
