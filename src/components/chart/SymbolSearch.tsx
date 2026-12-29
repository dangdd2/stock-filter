"use client";

import { useState } from 'react';
import { Search, X } from 'lucide-react';
import { useJson } from '@/components/dashboard/useJson';

const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase();
const LIMIT = 50;

interface Props { initial: string; suggestions: string[]; onPick: (ticker: string) => void; onClose: () => void }

export default function SymbolSearch({ initial, suggestions, onPick, onClose }: Props) {
  const [query, setQuery] = useState(initial);
  const [at, setAt] = useState(0);
  const { data, failed } = useJson<{ names: Record<string, string>; floors?: Record<string, string> }>('/api/company-names');
  const names = data?.names ?? {};
  const q = plain(query.trim());

  // mã khớp đầu xếp trước, sau đó tới tên công ty (gõ không dấu vẫn ra)
  const all = Object.keys(names).sort();
  const found = !q ? suggestions : [
    ...all.filter(c => c.toLowerCase().startsWith(q)),
    ...all.filter(c => !c.toLowerCase().startsWith(q) && plain(names[c]).includes(q)),
  ];
  // không tải được danh sách (hoặc mã chưa có trong đó) vẫn mở được mã gõ tay
  const typed = query.trim().toUpperCase();
  const rows = (found.length || !/^[A-Z0-9]{3,10}$/.test(typed) ? found : [typed]).slice(0, LIMIT);

  return (
    <div className="absolute inset-0 z-40 grid place-items-center bg-black/50 p-4" onPointerDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div role="dialog" aria-label="Tìm kiếm mã giao dịch" onKeyDown={e => { if (e.key === 'Escape') onClose(); }}
        className="flex h-full max-h-[800px] w-full max-w-4xl flex-col rounded-lg border border-slate-700 bg-[var(--chart-dialog)] shadow-2xl">
        <div className="flex items-center justify-between px-6 py-5">
          <h2 className="text-xl font-bold">Tìm kiếm Mã giao dịch</h2>
          <button onClick={onClose} aria-label="Đóng"><X size={24} /></button>
        </div>
        <label className="flex items-center gap-3 border-y border-slate-700 px-6 py-3">
          <Search size={20} className="text-slate-400" />
          <input autoFocus value={query} aria-label="Mã hoặc tên công ty" placeholder="Nhập mã hoặc tên công ty"
            onChange={e => { setQuery(e.target.value); setAt(0); }}
            onKeyDown={e => {
              if (e.key === 'ArrowDown') { e.preventDefault(); setAt(i => Math.min(i + 1, rows.length - 1)); }
              if (e.key === 'ArrowUp') { e.preventDefault(); setAt(i => Math.max(i - 1, 0)); }
              if (e.key === 'Enter' && rows[at]) onPick(rows[at]);
            }}
            className="w-full bg-transparent uppercase outline-none placeholder:normal-case placeholder:text-slate-500" />
        </label>
        <p className="flex gap-4 px-6 py-3 text-xs uppercase text-slate-500"><span className="w-16">Mã</span><span>Mô tả</span></p>
        <ul className="min-h-0 flex-1 overflow-y-auto">
          {rows.map((c, i) => (
            <li key={c} ref={i === at ? el => el?.scrollIntoView({ block: 'nearest' }) : undefined}>
              <button onClick={() => onPick(c)} onMouseMove={() => setAt(i)} className={`flex w-full items-center gap-4 px-6 py-3 text-left ${i === at ? 'bg-slate-700/60' : ''}`}>
                <b className="w-16 shrink-0 text-blue-500">{c}</b>
                <span className="min-w-0 flex-1 truncate uppercase">{names[c]}</span>
                {data?.floors?.[c] && <><span className="text-xs text-slate-500">stock</span><span className="w-14">{data.floors[c]}</span></>}
              </button>
            </li>
          ))}
          {!rows.length && <li className="px-6 py-6 text-center text-sm text-slate-400">{!data && !failed ? 'Đang tải danh sách mã...' : q ? 'Không tìm thấy mã.' : 'Nhập mã để tìm.'}</li>}
        </ul>
        {failed && <p role="status" className="px-6 py-2 text-xs text-amber-400">Không tải được danh sách công ty, gõ đúng mã rồi Enter.</p>}
        <p className="rounded-b-lg bg-slate-700/40 px-6 py-3 text-center text-sm text-slate-400">Chỉ cần bắt đầu nhập khi đang ở trên biểu đồ để mở hộp tìm kiếm này</p>
      </div>
    </div>
  );
}
