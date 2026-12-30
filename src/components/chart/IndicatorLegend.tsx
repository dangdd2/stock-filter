"use client";

import { useState } from 'react';
import { ChevronDown, ChevronUp, Eye, EyeOff, MoreHorizontal, Settings, Trash2 } from 'lucide-react';

import type { Source } from './indicators';
import type { Smooth } from './compute';

export type LineConfig = { off?: boolean; color?: string; width?: 1 | 2 | 3 | 4; style?: number; plot?: 'line' | 'step' | 'dots' };
export type IndConfig = { p?: number[]; src?: Source; offset?: number; levels?: number[]; lines?: Record<number, LineConfig>; hidden?: boolean;
  maLen?: number; smooth?: Smooth; smoothLen?: number; smoothed?: boolean; prevClose?: boolean;
  precision?: number; axisLabel?: boolean; statusValues?: boolean; noFrames?: string[];
  minPeriod?: Record<string, number>; maxPeriod?: Record<string, number>;
  symbol?: string; volOff?: boolean; volPlot?: 'columns' | 'line' | 'step' | 'area'; opacity?: number };
export interface LegendItem { id: string; name: string; args: string; value?: React.ReactNode }

interface Props {
  items: LegendItem[];
  config: Record<string, IndConfig>;
  onConfig: (id: string, c: IndConfig) => void;
  onRemove: (id: string) => void;
  onSettings: (id: string) => void;
  onClear: () => void;
}

const btn = 'grid h-6 w-7 place-items-center rounded hover:bg-slate-700';

/** Danh sách chỉ báo trên biểu đồ: rê vào từng dòng để ẩn, chỉnh, gỡ. */
export default function IndicatorLegend({ items, config, onConfig, onRemove, onSettings, onClear }: Props) {
  const [open, setOpen] = useState<string | null>(null);
  const [folded, setFolded] = useState(false);

  return (
    <div className="pointer-events-auto flex w-max max-w-full flex-col items-start gap-0.5 text-sm" onKeyDown={e => { if (e.key === 'Escape') setOpen(null); }}>
      {!folded && items.map(({ id, name, args, value }) => {
        const c = config[id] ?? {}, active = open === id;
        const full = `${name} ${args}`.trim();
        return (
          <div key={id} className="relative">
            <div className={`group flex items-center gap-2 rounded-md border px-1.5 hover:border-slate-500 hover:bg-[var(--chart-bg)] ${active ? 'border-slate-500 bg-[var(--chart-bg)]' : 'border-transparent'}`}>
              <span className={c.hidden ? 'text-slate-500' : 'text-slate-200'}>{name} <span className="text-slate-400">{args}</span></span>
              {value}
              <span className={`items-center group-focus-within:flex group-hover:flex [@media(hover:none)]:flex ${active ? 'flex' : 'hidden'}`}>
                <button className={btn} onClick={() => onConfig(id, { ...c, hidden: !c.hidden })} title={c.hidden ? 'Hiện' : 'Ẩn'} aria-label={`${c.hidden ? 'Hiện' : 'Ẩn'} ${full}`}>{c.hidden ? <EyeOff size={16} /> : <Eye size={16} />}</button>
                {<button className={btn} onClick={() => { setOpen(null); onSettings(id); }} title="Cài đặt" aria-label={`Cài đặt ${full}`}><Settings size={16} /></button>}
                <button className={btn} onClick={() => onRemove(id)} title="Gỡ" aria-label={`Gỡ ${full}`}><Trash2 size={16} /></button>
                <button className={btn} onClick={() => setOpen(o => (o === id ? null : id))} title="Thêm" aria-label={`Thêm tuỳ chọn ${full}`}><MoreHorizontal size={16} /></button>
              </span>
            </div>
            {active && (
              <div className="absolute left-0 top-full z-30 mt-1 min-w-48 rounded-lg border border-slate-600 bg-slate-800 p-2 shadow-2xl">
                <button className="block w-full rounded px-2 py-1 text-left hover:bg-slate-700" onClick={() => { onConfig(id, {}); setOpen(null); }}>Khôi phục mặc định</button>
                <button className="block w-full rounded px-2 py-1 text-left hover:bg-slate-700" onClick={() => { onClear(); setOpen(null); }}>Gỡ tất cả chỉ báo</button>
              </div>
            )}
          </div>
        );
      })}
      {items.length > 0 && (
        <button onClick={() => { setFolded(f => !f); setOpen(null); }} aria-label={folded ? 'Hiện danh sách chỉ báo' : 'Thu gọn danh sách chỉ báo'} aria-expanded={!folded}
          className="flex h-6 items-center gap-1 rounded border border-slate-600 px-2 text-xs text-slate-300 hover:bg-slate-700">
          {folded ? <><ChevronDown size={14} />{items.length}</> : <ChevronUp size={14} />}
        </button>
      )}
    </div>
  );
}
