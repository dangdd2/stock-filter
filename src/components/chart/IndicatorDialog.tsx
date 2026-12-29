"use client";

import { useState } from 'react';
import { Check, Search, X } from 'lucide-react';
import { STUDIES } from './indicators';

/** Bỏ dấu để gõ "bien dong" vẫn ra "Biến động". */
const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase();
const SORTED = Object.entries(STUDIES).sort((a, b) => a[1].name.localeCompare(b[1].name, 'vi'));

interface Props { active: string[]; onToggle: (id: string) => void; onClear: () => void; onClose: () => void }

export default function IndicatorDialog({ active, onToggle, onClear, onClose }: Props) {
  const [query, setQuery] = useState('');
  const found = SORTED.filter(([id, s]) => plain(`${s.name} ${id}`).includes(plain(query.trim())));
  return (
    <div className="absolute inset-0 z-40 grid place-items-center bg-black/40 p-4" onPointerDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div role="dialog" aria-label="Các chỉ báo" onKeyDown={e => { if (e.key === 'Escape') onClose(); }}
        className="flex h-full max-h-[720px] w-full max-w-md flex-col rounded-lg border border-slate-700 bg-[var(--chart-dialog)] shadow-2xl">
        <div className="flex items-center justify-between px-5 py-4">
          <h2 className="text-xl font-bold">Các chỉ báo</h2>
          <button onClick={onClose} aria-label="Đóng"><X size={22} /></button>
        </div>
        <label className="flex items-center gap-3 border-y border-slate-700 px-5 py-3">
          <Search size={18} className="text-slate-400" />
          <input autoFocus value={query} onChange={e => setQuery(e.target.value)} placeholder="Tìm kiếm" aria-label="Tìm chỉ báo"
            onKeyDown={e => { if (e.key === 'Enter' && query.trim() && found[0]) onToggle(found[0][0]); }}
            className="w-full bg-transparent outline-none placeholder:text-slate-500" />
        </label>
        <p className="flex justify-between px-5 py-2 text-xs uppercase text-slate-500">
          <span>Tên script ({found.length})</span>
          {!!active.length && <button onClick={onClear} className="font-bold uppercase text-rose-400">Gỡ tất cả ({active.length})</button>}
        </p>
        <ul className="min-h-0 flex-1 overflow-y-auto pb-2">
          {found.map(([id, s]) => {
            const on = active.includes(id);
            return (
              <li key={id}>
                <button onClick={() => onToggle(id)} aria-pressed={on} className={`flex w-full items-center justify-between gap-3 px-5 py-2 text-left hover:bg-slate-700 ${on ? 'text-violet-300' : ''}`}>
                  <span>{s.name}</span>{on && <Check size={16} className="shrink-0" />}
                </button>
              </li>
            );
          })}
          {!found.length && <li className="px-5 py-6 text-center text-sm text-slate-400">Không tìm thấy chỉ báo.</li>}
        </ul>
      </div>
    </div>
  );
}
