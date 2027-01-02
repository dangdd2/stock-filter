"use client";

import { useEffect, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { TOPIC_LABELS, type TopicChoice } from '@/lib/newsTopics';

export default function TopicDropdown({ value, onChange }: { value: TopicChoice; onChange: (v: TopicChoice) => void }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [open]);

  return (
    // chặn Esc lan ra ngoài để không thu nhỏ khung Dashboard
    <div ref={box} className="relative shrink-0" onKeyDown={e => { if (open && e.key === 'Escape') { e.stopPropagation(); setOpen(false); } }}>
      <button type="button" aria-expanded={open} aria-label="Chuyên mục tin" onClick={() => setOpen(o => !o)}
        className="flex h-full items-center gap-1 rounded-lg bg-violet-500/15 px-2.5 py-1.5 text-xs font-bold text-violet-300">
        {TOPIC_LABELS[value]}<ChevronDown size={14} className={open ? 'rotate-180' : ''} />
      </button>
      {open && (
        <ul className="absolute left-0 top-full z-20 mt-1 w-52 rounded-xl border border-slate-700 bg-slate-900 p-1 shadow-xl">
          {(Object.keys(TOPIC_LABELS) as TopicChoice[]).map(key => (
            <li key={key}>
              <button type="button" aria-current={key === value} onClick={() => { onChange(key); setOpen(false); }}
                className={`w-full rounded-md px-3 py-1.5 text-left text-xs hover:bg-slate-700 ${key === value ? 'font-bold text-violet-300' : ''}`}>
                {TOPIC_LABELS[key]}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
