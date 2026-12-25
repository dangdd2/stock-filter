'use client';

import { useCallback, useEffect, useState } from 'react';
import { Bot, Clock, Search, X } from 'lucide-react';
import AiChatPanel from '@/components/AiChatPanel';
import type { NewsArticle } from '@/app/api/market-news/route';

const CATEGORY: Record<NewsArticle['category'], string> = {
  market: 'Thị trường', stock: 'Cổ phiếu', macro: 'Kinh tế vĩ mô', world: 'Thế giới',
};
const clock = (iso: string) => new Date(iso).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });

function NewsFeed() {
  const [articles, setArticles] = useState<NewsArticle[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState('');

  const load = useCallback(() => {
    fetch('/api/market-news')
      .then(r => (r.ok ? r.json() : Promise.reject()))
      .then((d: { articles: NewsArticle[] }) => { setArticles(d.articles); setFailed(false); })
      .catch(() => setFailed(true));
  }, []);

  // Chỉ chạy khi tab đang mở (component bị gỡ khi đóng), làm mới mỗi 5 phút
  useEffect(() => {
    load();
    const id = setInterval(load, 5 * 60_000);
    return () => clearInterval(id);
  }, [load]);

  const q = query.trim().toLowerCase();
  const shown = (articles ?? []).filter(a => !q || a.title.toLowerCase().includes(q));

  return (
    <div className="flex h-full flex-col">
      <label className="mx-3 mb-2 flex items-center gap-2 rounded-xl bg-slate-800 px-3 py-2">
        <Search size={14} className="text-slate-500" />
        <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Tìm kiếm tin"
          className="w-full bg-transparent text-sm text-slate-200 outline-none placeholder:text-slate-500" />
      </label>
      <div className="flex-1 space-y-2 overflow-y-auto px-3 pb-3">
        {!articles ? (
          <p className="py-10 text-center text-sm text-slate-500">
            {failed ? <button onClick={load} className="underline">Không tải được tin. Thử lại</button> : 'Đang tải tin…'}
          </p>
        ) : shown.length === 0 ? <p className="py-10 text-center text-sm text-slate-500">Không có tin phù hợp.</p>
        : shown.map(a => (
          <a key={a.id} href={a.url} target="_blank" rel="noopener noreferrer"
            className="block rounded-xl border border-slate-700 p-3 hover:border-violet-500/60">
            <p className="flex items-center gap-1.5 text-xs text-slate-500">
              <Clock size={12} className="text-violet-400" />
              <span className="font-bold text-violet-300">{clock(a.publishedAt)}</span>
              {a.relativeTime} · {a.sourceName}
            </p>
            <span className="mt-2 inline-block rounded bg-violet-500/15 px-2 py-0.5 text-[11px] text-violet-300">{CATEGORY[a.category]}</span>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-200">{a.title}</p>
          </a>
        ))}
      </div>
    </div>
  );
}

interface Props { watchlistTickers: string[]; activeTicker?: string }

export default function ChatbotWidget(props: Props) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<'news' | 'chat'>('chat');
  // Giữ khung chat sống sau lần mở đầu để không mất hội thoại khi đóng / đổi tab
  const [chatMounted, setChatMounted] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  return (
    <>
      <div role="dialog" aria-label="Stock AI" hidden={!open}
        className="fixed bottom-24 right-4 z-40 h-[min(720px,calc(100dvh-7rem))] w-[420px] max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl">
        <div className="flex h-full flex-col">
          <div className="flex items-center justify-between px-4 py-3">
            <p className="font-bold text-slate-100">Stock AI</p>
            <button onClick={() => setOpen(false)} aria-label="Đóng" className="rounded-full bg-rose-500 p-1 text-white"><X size={14}/></button>
          </div>
          <div role="tablist" className="mx-3 mb-2 grid grid-cols-2 gap-1 rounded-xl border border-slate-700 p-1">
            {([['news', 'Bài viết'], ['chat', 'Chatbot']] as const).map(([id, label]) => (
              <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)}
                className={`rounded-lg py-1.5 text-sm ${tab === id ? 'bg-slate-700 font-semibold text-slate-100' : 'text-slate-400'}`}>
                {label}
              </button>
            ))}
          </div>
          <div className="min-h-0 flex-1">
            {open && tab === 'news' && <NewsFeed />}
            {chatMounted && <div className="h-full" hidden={tab !== 'chat'}><AiChatPanel {...props} /></div>}
          </div>
        </div>
      </div>

      <button onClick={() => { setOpen(v => !v); setChatMounted(true); }} aria-label="Mở chatbot Stock AI" aria-expanded={open}
        className="group fixed bottom-4 right-4 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br from-blue-500 to-violet-600 text-white shadow-xl transition-transform hover:scale-105">
        <Bot size={26} />
        {!open && (
          <span className="pointer-events-none absolute right-16 hidden whitespace-nowrap rounded-full border border-slate-700 bg-slate-800 px-4 py-2 text-xs text-slate-300 group-hover:block">
            Bạn cần Stock AI hỗ trợ gì không?
          </span>
        )}
      </button>
    </>
  );
}
