"use client";

import { useEffect, useRef, useState } from 'react';
import { Plus } from 'lucide-react';

const PALETTE = [
  'ffffff d1d4dc b2b5be 9598a1 787b86 5d606b 434651 2a2e39 131722 000000',
  'f23645 ff9800 ffeb3b 4caf50 089981 00bcd4 2962ff 673ab7 9c27b0 e91e63',
  'fccbcd ffe0b2 fff9c4 c8e6c9 ace5dc b2ebf2 bbd9fb d1c4e9 e1bee7 f8bbd0',
  'faa1a4 ffcc80 fff59d a5d6a7 70ccbd 80deea 90bff9 b39ddb ce93d8 f48fb1',
  'f77c80 ffb74d fff176 81c784 42bda8 4dd0e1 5b9cf6 9575cd ba68c8 f06292',
  'f7525f ffa726 ffee58 66bb6a 22ab94 26c6da 3179f5 7e57c2 ab47bc ec407a',
  'b22833 f57c00 fbc02d 388e3c 056656 0097a7 1848cc 512da8 7b1fa2 c2185b',
  '801922 e65100 f57f17 1b5e20 00332a 006064 0c3299 311b92 4a148c 880e4f',
].map(row => row.split(' ').map(c => `#${c}`));
const DASH = [undefined, '2 3', '7 4'];
const STYLES = ['Liền', 'Chấm', 'Gạch'];

interface Props {
  label: string;
  color: string; // #rrggbb, kèm 2 ký tự độ mờ nếu dưới 100%
  onColor: (c: string) => void;
  width?: number;
  onWidth?: (w: 1 | 2 | 3 | 4) => void;
  style?: number;
  onStyle?: (s: number) => void;
  opacity?: boolean;
  disabled?: boolean;
  trigger?: React.ReactNode; // nội dung nút thay cho ô màu mặc định
}

/** Nút ô màu + nét vẽ, bấm mở bảng chọn màu, độ mờ, độ dày và kiểu nét. */
export default function ColorPicker({ label, color, onColor, width = 1, onWidth, style = 0, onStyle, opacity = true, disabled, trigger }: Props) {
  const [at, setAt] = useState<{ left: number; top: number } | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const base = color.slice(0, 7);
  const alpha = color.length === 9 ? Math.round(parseInt(color.slice(7), 16) / 2.55) : 100;
  const paint = (c: string, a: number) => onColor(a >= 100 ? c : c + Math.round(a * 2.55).toString(16).padStart(2, '0'));

  useEffect(() => {
    if (!at) return;
    const outside = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setAt(null); };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [at]);

  const line = (w: number, dash?: string, stroke = 'currentColor') => (
    <svg width="40" height="8" aria-hidden><line x1="0" x2="40" y1="4" y2="4" stroke={stroke} strokeWidth={w} strokeDasharray={dash} /></svg>
  );
  const choice = (on: boolean) => `grid h-9 flex-1 place-items-center border border-slate-600 first:rounded-l-md last:rounded-r-md ${on ? 'bg-[#4a5af7] text-white' : 'hover:bg-slate-700'}`;

  return (
    <div ref={root} onKeyDown={e => { if (e.key === 'Escape' && at) { e.stopPropagation(); setAt(null); } }}>
      <button type="button" disabled={disabled} aria-label={`Màu ${label}`} aria-expanded={!!at}
        onClick={e => {
          const r = e.currentTarget.getBoundingClientRect();
          // bảng rộng 288px, cao tối đa 460px: giữ nằm trong màn hình
          const host = e.currentTarget.closest('[role=toolbar]')?.getBoundingClientRect();
          setAt(at ? null : { left: Math.max(8, Math.min(r.left, window.innerWidth - 296)) - (host?.left ?? 0), top: Math.max(8, Math.min(r.bottom + 6, window.innerHeight - 468)) - (host?.top ?? 0) });
        }}
        className={`flex items-center gap-2 rounded-md border disabled:opacity-40 ${trigger ? 'h-9 px-1.5 hover:bg-slate-700' : 'p-1.5'} ${at ? 'border-[#4a5af7]' : trigger ? 'border-transparent' : 'border-slate-600'}`}>
        {trigger ?? <>
          <span className="h-6 w-6 rounded" style={{ background: color }} />
          {onWidth && line(width, DASH[style], color)}
        </>}
      </button>
      {at && <div role="group" aria-label={`Bảng màu ${label}`} style={at} className="fixed z-50 max-h-[460px] w-72 overflow-y-auto rounded-lg border border-slate-700 bg-[var(--chart-dialog)] p-3 shadow-2xl">
        {PALETTE.map((row, i) => (
          <div key={i} className={`grid grid-cols-10 gap-1 ${i === 2 ? 'mt-2.5' : 'mt-1'}`}>
            {row.map(c => <button key={c} type="button" aria-label={c} aria-pressed={c === base.toLowerCase()} onClick={() => paint(c, alpha)}
              className={`aspect-square rounded ${c === base.toLowerCase() ? 'ring-2 ring-slate-300 ring-offset-1 ring-offset-[var(--chart-dialog)]' : ''}`} style={{ background: c }} />)}
          </div>
        ))}
        <label className="relative mt-3 inline-grid h-7 w-7 place-items-center border-t border-slate-700" title="Màu khác">
          <Plus size={20} />
          <input type="color" aria-label="Màu khác" value={base} onChange={e => paint(e.target.value, alpha)} className="absolute inset-0 cursor-pointer opacity-0" />
        </label>
        {opacity && <>
          <p className="mb-1 mt-2 text-xs text-slate-400">Độ mờ</p>
          <div className="flex items-center gap-2">
            <input type="range" aria-label="Độ mờ" min={0} max={100} value={alpha} onChange={e => paint(base, Number(e.target.value))} className="min-w-0 flex-1" style={{ accentColor: base }} />
            <span className="w-14 rounded border border-slate-600 py-1 text-center text-xs tabular-nums">{alpha}%</span>
          </div>
        </>}
        {onWidth && <>
          <p className="mb-1 mt-2 text-xs text-slate-400">Độ dày</p>
          <div className="flex">{([1, 2, 3, 4] as const).map(w => <button key={w} type="button" aria-label={`${w}px`} aria-pressed={width === w} onClick={() => onWidth(w)} className={choice(width === w)}>{line(w)}</button>)}</div>
        </>}
        {onStyle && <>
          <p className="mb-1 mt-2 text-xs text-slate-400">Kiểu nét</p>
          <div className="flex">{STYLES.map((s, k) => <button key={s} type="button" aria-label={s} aria-pressed={style === k} onClick={() => onStyle(k)} className={choice(style === k)}>{line(2, DASH[k])}</button>)}</div>
        </>}
      </div>}
    </div>
  );
}
