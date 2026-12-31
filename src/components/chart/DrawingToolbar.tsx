"use client";

import { useRef, useState } from 'react';
import { Copy, GripVertical, Lock, LockOpen, MoreHorizontal, Pencil, Settings, Trash2 } from 'lucide-react';
import ColorPicker from './ColorPicker';
import { TYPED } from './moreShapes';
import type { Drawing } from './DrawingLayer';

export const DEFAULT_COLOR = '#e879f9';
const DASHES = [['Liền', undefined], ['Chấm', '2 3'], ['Gạch', '7 4']] as const;

interface Props {
  drawing: Drawing;
  onChange: (d: Drawing) => void;
  onRemove: () => void;
  onClone: () => void;
  onOrder: (front: boolean) => void;
}

const btn = 'grid h-9 min-w-9 place-items-center rounded-md px-1 hover:bg-slate-700 disabled:opacity-40';
const panel = 'absolute top-full mt-1 rounded-lg border border-slate-700 bg-[var(--chart-dialog)] p-1 shadow-2xl';
const field = 'w-full rounded border border-slate-600 bg-slate-900 px-2 py-1';

const Dash = ({ width = 2, dash }: { width?: number; dash?: string }) => (
  <svg width="28" height="8" aria-hidden><line x1="0" x2="28" y1="4" y2="4" stroke="currentColor" strokeWidth={width} strokeDasharray={dash} /></svg>
);

/** Thanh cài đặt nổi của hình đang chọn: kéo bằng tay nắm để dời chỗ. */
export default function DrawingToolbar({ drawing: d, onChange, onRemove, onClone, onOrder }: Props) {
  const [menu, setMenu] = useState<'' | 'width' | 'style' | 'set' | 'more'>('');
  const [shift, setShift] = useState({ x: 0, y: 0 });
  const from = useRef<{ x: number; y: number } | null>(null);
  const toggle = (m: typeof menu) => setMenu(v => (v === m ? '' : m));
  const emoji = d.kind === 'emoji';
  const color = d.color ?? DEFAULT_COLOR, width = d.width ?? 2, dash = d.dash ?? 0;
  const tool = (label: string, onClick: () => void, children: React.ReactNode, disabled = false) => (
    <button type="button" title={label} aria-label={label} onClick={onClick} disabled={disabled} className={btn}>{children}</button>
  );

  return (
    <div data-draw role="toolbar" aria-label="Cài đặt hình vẽ" style={{ transform: `translate(calc(-50% + ${shift.x}px), ${shift.y}px)` }}
      onKeyDown={e => { if (e.key === 'Escape' && menu) { e.stopPropagation(); setMenu(''); } }}
      className="absolute left-1/2 top-2 z-20 flex items-center gap-0.5 whitespace-nowrap rounded-lg border border-slate-700 bg-[var(--chart-dialog)] px-1 py-0.5 text-sm text-slate-200 shadow-xl">
      <span title="Kéo để dời thanh" className="cursor-move touch-none px-0.5 text-slate-500"
        onPointerDown={e => { from.current = { x: e.clientX - shift.x, y: e.clientY - shift.y }; e.currentTarget.setPointerCapture(e.pointerId); }}
        onPointerMove={e => { if (from.current) setShift({ x: e.clientX - from.current.x, y: e.clientY - from.current.y }); }}
        onPointerUp={() => { from.current = null; }}><GripVertical size={16} /></span>

      {!emoji && <>
        <ColorPicker label="công cụ đường kẻ" color={color} onColor={c => onChange({ ...d, color: c })}
          trigger={<span className="grid place-items-center gap-0.5"><Pencil size={16} /><span className="h-1 w-6 rounded" style={{ background: color }} /></span>} />
        <div className="relative">
          {tool('Độ dày', () => toggle('width'), <span className="flex items-center gap-1.5"><Dash width={width} />{width}px</span>)}
          {menu === 'width' && <div className={`${panel} left-0`}>{([1, 2, 3, 4] as const).map(w => (
            <button key={w} type="button" aria-pressed={width === w} onClick={() => { onChange({ ...d, width: w }); setMenu(''); }} className={`flex w-full items-center gap-2 rounded px-3 py-1.5 ${width === w ? 'bg-[#4a5af7] text-white' : 'hover:bg-slate-700'}`}><Dash width={w} />{w}px</button>
          ))}</div>}
        </div>
        <div className="relative">
          {tool('Kiểu nét', () => toggle('style'), <Dash dash={DASHES[dash][1]} />)}
          {menu === 'style' && <div className={`${panel} left-0`}>{DASHES.map(([label, array], k) => (
            <button key={label} type="button" aria-pressed={dash === k} onClick={() => { onChange({ ...d, dash: k }); setMenu(''); }} className={`flex w-full items-center gap-2 rounded px-3 py-1.5 ${dash === k ? 'bg-[#4a5af7] text-white' : 'hover:bg-slate-700'}`}><Dash dash={array} />{label}</button>
          ))}</div>}
        </div>
      </>}

      <div className="relative">
        {tool('Cài đặt', () => toggle('set'), <Settings size={18} />)}
        {menu === 'set' && <div className={`${panel} left-1/2 w-56 -translate-x-1/2 space-y-2 !p-3`}>
          {(TYPED.includes(d.kind) || d.kind === 'emoji') && <label className="block">Nội dung
            <input value={d.text ?? ''} onChange={e => onChange({ ...d, text: e.target.value })} className={field} />
          </label>}
          {/* toạ độ các điểm; nét vẽ tay có quá nhiều điểm nên bỏ qua */}
          {d.pts.length <= 5 ? d.pts.map((p, i) => <label key={`${d.id}-${i}-${p.price}`} className="block">Giá điểm {i + 1}
            <input type="number" step="any" disabled={d.locked} defaultValue={+p.price.toFixed(2)} className={`${field} disabled:opacity-40`}
              onBlur={e => { const v = Number(e.target.value); if (v > 0 && v !== +p.price.toFixed(2)) onChange({ ...d, pts: d.pts.map((x, k) => (k === i ? { ...x, price: v } : x)) }); }}
              onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
          </label>) : <p className="text-slate-400">Kéo hình để dời vị trí.</p>}
          <button type="button" onClick={() => { onChange({ ...d, color: undefined, width: undefined, dash: undefined }); setMenu(''); }} className="w-full rounded border border-slate-600 py-1 hover:bg-slate-700">Khôi phục kiểu gốc</button>
        </div>}
      </div>
      {tool(d.locked ? 'Mở khoá' : 'Khoá', () => onChange({ ...d, locked: !d.locked }), d.locked ? <Lock size={18} className="text-[#6d7bff]" /> : <LockOpen size={18} />)}
      {tool('Xoá', onRemove, <Trash2 size={18} />, d.locked)}
      <div className="relative">
        {tool('Thêm', () => toggle('more'), <MoreHorizontal size={18} />)}
        {menu === 'more' && <div className={`${panel} right-0`}>
          {([['Nhân bản', onClone], ['Đưa lên trên cùng', () => onOrder(true)], ['Đưa xuống dưới cùng', () => onOrder(false)]] as const).map(([label, run]) => (
            <button key={label} type="button" onClick={() => { run(); setMenu(''); }} className="flex w-full items-center gap-2 rounded px-3 py-1.5 hover:bg-slate-700">{label === 'Nhân bản' && <Copy size={14} />}{label}</button>
          ))}
        </div>}
      </div>
    </div>
  );
}
