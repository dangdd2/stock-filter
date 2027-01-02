'use client';

import { useState } from 'react';
import { Search } from 'lucide-react';
import { useJson } from '@/components/dashboard/useJson';

const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase();
type Quotes = Record<string, { price: number; ref: number }>;

/** Giá và thay đổi của các mã đang gợi ý. */
function Quote({ q }: { q?: { price: number; ref: number } }) {
  if (!q || !(q.price || q.ref)) return null;
  const price = q.price || q.ref, change = price - q.ref;
  const color = change > 0 ? 'text-emerald-500' : change < 0 ? 'text-rose-500' : 'text-amber-500';
  return (
    <span className={`shrink-0 text-right tabular-nums ${color}`}>
      <b className="block text-sm">{(price / 1000).toFixed(2)}</b>
      <span className="text-xs">{(change / 1000).toFixed(2)} / {q.ref ? (change / q.ref * 100).toFixed(2) : '0.00'}%</span>
    </span>
  );
}

export default function TickerSearch({ onSearch, placeholder = 'Tìm mã chứng khoán', align = 'right' }: { onSearch: (ticker: string) => void; placeholder?: string; align?: 'left' | 'right' }) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState(0);
  const { data } = useJson<{ names: Record<string, string>; floors?: Record<string, string> }>('/api/company-names');
  const names = data?.names ?? {};
  const q = plain(query.trim()), typed = query.trim().toUpperCase();

  const all = q ? Object.keys(names).sort() : [];
  const found = [
    ...all.filter(c => c.toLowerCase().startsWith(q)),
    ...all.filter(c => !c.toLowerCase().startsWith(q) && plain(names[c]).includes(q)),
  ].slice(0, 8);
  // không tải được danh sách vẫn mở được mã gõ tay
  const rows = found.length || !/^[A-Z0-9]{3}$/.test(typed) ? found : [typed];
  const quotes = useJson<Quotes>(`/api/quotes?symbols=${rows.join(',')}`).data;

  const pick = (t: string) => { onSearch(t); setQuery(''); setOpen(false); };

  return (
    <div role="search" className="relative w-full max-w-sm" onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}>
      <input value={query} aria-label="Tìm mã chứng khoán" placeholder={placeholder} spellCheck={false} autoComplete="off"
        onChange={e => { setQuery(e.target.value); setOpen(true); setAt(0); }} onFocus={() => setOpen(true)}
        onKeyDown={e => {
          if (e.key === 'ArrowDown') { e.preventDefault(); setAt(i => Math.min(i + 1, rows.length - 1)); }
          if (e.key === 'ArrowUp') { e.preventDefault(); setAt(i => Math.max(i - 1, 0)); }
          if (e.key === 'Enter' && rows[at]) pick(rows[at]);
          if (e.key === 'Escape') setOpen(false);
        }}
        className="w-full rounded-md border border-[color:var(--nav-line)] bg-[var(--nav-input)] py-2 pl-4 pr-10 text-sm text-[color:var(--nav-fg)] placeholder:text-[color:var(--nav-muted)] focus:border-[#a729f5] focus:outline-none" />
      <Search size={18} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[color:var(--nav-fg)]" />
      {open && q && (
        <ul className={`absolute ${align === 'left' ? 'left-0' : 'right-0'} top-full z-50 mt-1 max-h-[70vh] w-full min-w-72 overflow-y-auto rounded-lg border border-[color:var(--nav-line)] bg-[var(--nav-bg)] p-1 shadow-2xl`}>
          {rows.map((c, i) => (
            <li key={c}>
              <button type="button" onClick={() => pick(c)} onMouseMove={() => setAt(i)}
                className={`flex w-full items-center gap-3 rounded-md px-3 py-2 text-left text-[color:var(--nav-fg)] ${i === at ? 'bg-[var(--nav-input)]' : ''}`}>
                <span className="min-w-0 flex-1">
                  <b className="text-sm">{c}</b> <span className="text-xs text-[color:var(--nav-muted)]">{data?.floors?.[c]}</span>
                  <span className="block text-xs text-[color:var(--nav-muted)]">{names[c]}</span>
                </span>
                <Quote q={quotes?.[c]} />
              </button>
            </li>
          ))}
          {!rows.length && <li className="px-3 py-2 text-xs text-[color:var(--nav-muted)]">{data ? 'Không tìm thấy mã.' : 'Đang tải danh sách mã…'}</li>}
        </ul>
      )}
    </div>
  );
}
