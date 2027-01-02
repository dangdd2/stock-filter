"use client";

import { useState } from 'react';
import { useJson } from '@/components/dashboard/useJson';
import type { AiNews } from '@/app/api/ai-news/route';
import TopicDropdown from '@/components/dashboard/TopicDropdown';
import { TOPIC_LABELS, type TopicChoice } from '@/lib/newsTopics';
import type { StockNotice } from '@/lib/stockNotices';

interface Props { tickers: string[]; mine: string[]; onTickerClick: (t: string) => void }

export default function AiNewsPanel({ tickers, mine, onTickerClick }: Props) {
  const [topic, setTopic] = useState<TopicChoice>('all');
  const [noticeUrl, setNoticeUrl] = useState('');
  const [q, setQ] = useState('');
  const url = topic === 'cbtt' ? noticeUrl : `/api/ai-news?cat=${topic === 'mine' ? 'all' : topic}`;
  const { data, failed } = useJson<{ items: (AiNews | StockNotice)[] }>(url);

  const pick = (next: TopicChoice) => {
    // chốt danh sách mã lúc chọn, để giá cập nhật không làm tải lại tin
    if (next === 'cbtt') setNoticeUrl(`/api/events?tickers=${(mine.length ? mine : tickers).slice(0, 60).join(',')}`);
    setTopic(next);
  };

  const known = new Set(tickers), own = new Set(mine);
  const all = (data?.items ?? []).map(a => {
    if ('ticker' in a && 'kind' in a) {
      const at = new Date(`${a.date}T${a.time || '00:00'}+07:00`);
      return { id: a.id, title: a.title, url: a.url, text: a.summary.join(' '), tags: [a.ticker], label: TOPIC_LABELS.cbtt,
        clock: a.time.slice(0, 5), meta: at.toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' }) };
    }
    const tags = [...new Set(`${a.title} ${a.text}`.match(/\b[A-Z][A-Z0-9]{2}\b/g) ?? [])].filter(t => known.has(t)).slice(0, 5);
    return { id: a.id, title: a.title, url: a.url, text: a.text, tags, label: TOPIC_LABELS[a.topic],
      clock: new Date(a.publishedAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
      meta: `${a.relativeTime}, ${a.sourceName}${a.ai ? ', AI tóm tắt' : ''}` };
  });
  const items = all.filter(a => (topic !== 'mine' || a.tags.some(t => own.has(t)))
    && `${a.title} ${a.text} ${a.tags.join(' ')}`.toLowerCase().includes(q.trim().toLowerCase()));

  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        <TopicDropdown value={topic} onChange={pick} />
        <input value={q} onChange={e => setQ(e.target.value)} placeholder="Tìm tin" aria-label="Tìm tin" className="min-w-0 flex-1 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs" />
      </div>
      {!data && <p role="status" className="text-sm text-slate-400">{failed ? 'Không tải được tin.' : 'Đang tải và tóm tắt tin...'}</p>}
      {data && !items.length && <p className="text-sm text-slate-400">Không có tin nào khớp.</p>}
      <div className="max-h-[620px] overflow-y-auto">
        {items.map(a => (
          <article key={a.id} className="border-t border-slate-700 py-3">
            <p className="flex flex-wrap items-center gap-1.5 text-xs text-slate-400">
              <b className="text-violet-300">{a.clock}</b> {a.meta}
              <span className="rounded bg-violet-500/15 px-1.5 py-0.5 font-semibold text-violet-300">{a.label}</span>
            </p>
            <a href={a.url} target="_blank" rel="noreferrer" className="block text-sm font-semibold hover:underline">{a.title}</a>
            {a.text && <p className="mt-1 text-sm text-slate-300">{a.text}</p>}
            {a.tags.map(t => <button key={t} onClick={() => onTickerClick(t)} className="mr-1 mt-1 rounded bg-slate-700 px-2 py-0.5 text-xs font-bold text-violet-300">{t}</button>)}
          </article>
        ))}
      </div>
    </div>
  );
}
