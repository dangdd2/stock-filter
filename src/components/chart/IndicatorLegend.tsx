"use client";

import { useState } from 'react';
import { ChevronDown, ChevronUp, Eye, EyeOff, MoreHorizontal, Settings, Trash2 } from 'lucide-react';

export type IndConfig = { p?: number[]; color?: string; hidden?: boolean };
export interface LegendItem { id: string; name: string; params: [string, number][]; value?: React.ReactNode }

interface Props {
  items: LegendItem[];
  config: Record<string, IndConfig>;
  onConfig: (id: string, c: IndConfig) => void;
  onRemove: (id: string) => void;
  onClear: () => void;
}

const btn = 'grid h-6 w-7 place-items-center rounded hover:bg-slate-700';

/** Danh sách chỉ báo trên biểu đồ: rê vào từng dòng để ẩn, chỉnh, gỡ. */
export default function IndicatorLegend({ items, config, onConfig, onRemove, onClear }: Props) {
  const [open, setOpen] = useState<{ id: string; panel: 'settings' | 'more' } | null>(null);
  const [folded, setFolded] = useState(false);
  const toggle = (id: string, panel: 'settings' | 'more') => setOpen(o => (o?.id === id && o.panel === panel ? null : { id, panel }));

  return (
    <div className="pointer-events-auto flex w-max max-w-full flex-col items-start gap-0.5 text-sm" onKeyDown={e => { if (e.key === 'Escape') setOpen(null); }}>
      {!folded && items.map(({ id, name, params, value }) => {
        const c = config[id] ?? {}, active = open?.id === id;
        const values = params.map(([, v], i) => c.p?.[i] ?? v);
        const full = `${name} ${values.join(' ')}`.trim();
        return (
          <div key={id} className="relative">
            <div className={`group flex items-center gap-2 rounded-md border px-1.5 hover:border-slate-500 hover:bg-[#171b26] ${active ? 'border-slate-500 bg-[#171b26]' : 'border-transparent'}`}>
              <span className={c.hidden ? 'text-slate-500' : 'text-slate-200'}>{name} <span className="text-slate-400">{values.join(' ')}</span></span>
              {value}
              <span className={`items-center group-focus-within:flex group-hover:flex [@media(hover:none)]:flex ${active ? 'flex' : 'hidden'}`}>
                <button className={btn} onClick={() => onConfig(id, { ...c, hidden: !c.hidden })} title={c.hidden ? 'Hiện' : 'Ẩn'} aria-label={`${c.hidden ? 'Hiện' : 'Ẩn'} ${full}`}>{c.hidden ? <EyeOff size={16} /> : <Eye size={16} />}</button>
                {id !== 'vol' && <button className={btn} onClick={() => toggle(id, 'settings')} title="Cài đặt" aria-label={`Cài đặt ${full}`}><Settings size={16} /></button>}
                <button className={btn} onClick={() => onRemove(id)} title="Gỡ" aria-label={`Gỡ ${full}`}><Trash2 size={16} /></button>
                <button className={btn} onClick={() => toggle(id, 'more')} title="Thêm" aria-label={`Thêm tuỳ chọn ${full}`}><MoreHorizontal size={16} /></button>
              </span>
            </div>
            {active && (
              <div className="absolute left-0 top-full z-30 mt-1 min-w-48 rounded-lg border border-slate-600 bg-slate-800 p-2 shadow-2xl">
                {open.panel === 'settings' ? <>
                  {params.map(([label], i) => (
                    <label key={label} className="flex items-center justify-between gap-4 py-1">{label}
                      <input type="number" min={1} max={500} step={label.startsWith('Độ') ? 0.1 : 1} defaultValue={values[i]}
                        onChange={e => {
                          const n = Number(e.target.value);
                          const v = label.startsWith('Độ') ? n : Math.round(n);
                          if (v > 0 && v <= 500) onConfig(id, { ...c, p: values.map((x, k) => (k === i ? v : x)) });
                        }}
                        className="w-20 rounded bg-slate-900 px-2 py-1" />
                    </label>
                  ))}
                  <label className="flex items-center justify-between gap-4 py-1">Màu đường
                    <input type="color" value={c.color ?? '#38bdf8'} onChange={e => onConfig(id, { ...c, color: e.target.value })} className="h-7 w-20 bg-transparent" />
                  </label>
                </> : <>
                  <button className="block w-full rounded px-2 py-1 text-left hover:bg-slate-700" onClick={() => { onConfig(id, {}); setOpen(null); }}>Khôi phục mặc định</button>
                  <button className="block w-full rounded px-2 py-1 text-left hover:bg-slate-700" onClick={() => { onClear(); setOpen(null); }}>Gỡ tất cả chỉ báo</button>
                </>}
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
