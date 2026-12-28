"use client";

import { useState } from 'react';
import { useJson } from '@/components/dashboard/useJson';
import type { AiNews } from '@/app/api/ai-news/route';

interface Props { tickers: string[]; mine: string[]; onTickerClick: (t: string) => void }

export default function AiNewsPanel({ tickers, mine, onTickerClick }: Props) {
  const { data, failed } = useJson<{ items: AiNews[] }>('/api/ai-news');
  const [onlyMine, setOnlyMine] = useState(false);
  const [q, setQ] = useState('');
  const known = new Set(tickers), own = new Set(mine);
  const items = (data?.items ?? [])
    .map(a => ({ ...a, tags: [...new Set(`${a.title} ${a.text}`.match(/\b[A-Z][A-Z0-9]{2}\b/g) ?? [])].filter(t => known.has(t)).slice(0, 5) }))
    .filter(a => (!onlyMine || a.tags.some(t => own.has(t))) && `${a.title} ${a.text} ${a.tags.join(' ')}`.toLowerCase().includes(q.trim().toLowerCase()));

  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        <select value={onlyMine ? 'mine' : 'all'} onChange={e => setOnlyMine(e.target.value === 'mine')} aria-label="Phạm vi tin" className="rounded-lg border border-slate-700 bg-slate-800 px-2 py-1.5 text-xs">
          <option value="all">Tất cả tin</option><option value="mine">Dành cho bạn</option>
        </select>
        <input value={q} onChange={e => setQ(e.target.value)} placeholder="Tìm tin" aria-label="Tìm tin" className="flex-1 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs" />
      </div>
      {!data && <p role="status" className="text-sm text-slate-400">{failed ? 'Không tải được tin.' : 'Đang tải và tóm tắt tin...'}</p>}
      {data && !items.length && <p className="text-sm text-slate-400">Không có tin nào khớp.</p>}
      <div className="max-h-[620px] overflow-y-auto xl:max-h-none xl:overflow-visible">
        {items.map(a => (
          <article key={a.id} className="border-t border-slate-700 py-3">
            <p className="text-xs text-slate-400"><b className="text-violet-300">{new Date(a.publishedAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}</b> {a.relativeTime}, {a.sourceName}{a.ai && ', AI tóm tắt'}</p>
            <a href={a.url} target="_blank" rel="noreferrer" className="block text-sm font-semibold hover:underline">{a.title}</a>
            {a.text && <p className="mt-1 text-sm text-slate-300">{a.text}</p>}
            {a.tags.map(t => <button key={t} onClick={() => onTickerClick(t)} className="mr-1 mt-1 rounded bg-slate-700 px-2 py-0.5 text-xs font-bold text-violet-300">{t}</button>)}
          </article>
        ))}
      </div>
    </div>
  );
}
