'use client';

import { useEffect, useState } from 'react';
import { BarChart3, FileText, Newspaper, Search } from 'lucide-react';
import { diverseLatest, type CompanyEvent, type CompanyEvents, type EventKind } from '@/lib/companyEvents';
import EventModal from './EventModal';

const TABS: { id: EventKind; label: string; icon: typeof FileText }[] = [
  { id: 'report',     label: 'Báo cáo phân tích',  icon: BarChart3 },
  { id: 'document',   label: 'Bản cáo bạch & BCTN', icon: FileText },
  { id: 'resolution', label: 'Nghị quyết',         icon: FileText },
  { id: 'governance', label: 'Báo cáo quản trị',   icon: FileText },
  { id: 'article',    label: 'Bài viết',           icon: Newspaper },
];

const vnDate = (d: string) => d.split('-').reverse().join('/');

interface Column { head: string; className: string; cell: (e: CompanyEvent, ticker: string) => React.ReactNode }
const title = (head: string): Column => ({ head, className: 'font-medium text-slate-100 group-hover:text-violet-300', cell: e => e.title });
const COLUMNS: Record<EventKind, Column[]> = {
  report: [
    { head: 'Ngày',  className: 'w-32 text-slate-400', cell: e => vnDate(e.date) },
    { head: 'Nguồn', className: 'w-40 font-bold',      cell: e => e.source },
    title('Tên báo cáo'),
  ],
  document: [
    title('Tên tài liệu / Văn kiện'),
    { head: 'Loại', className: 'w-40 text-slate-400', cell: e => <span className="rounded bg-slate-700/60 px-2 py-0.5">{e.docType}</span> },
    { head: 'Năm',  className: 'w-28 text-slate-400', cell: e => `Năm ${e.date.slice(0, 4)}` },
  ],
  resolution: [title('Nội dung nghị quyết'), { head: 'Ngày công bố', className: 'w-36 text-slate-400', cell: e => vnDate(e.date) }],
  governance: [title('Tên báo cáo quản trị'), { head: 'Ngày công bố', className: 'w-36 text-slate-400', cell: e => vnDate(e.date) }],
  article: [
    { head: 'Mã',   className: 'w-20 font-bold text-violet-400', cell: (_, ticker) => ticker },
    { head: 'Ngày', className: 'w-40 text-slate-400',            cell: e => `${vnDate(e.date)} ${e.time}` },
    title('Bài viết'),
  ],
};

type Loaded = { ticker: string; data?: CompanyEvents; error?: string };

export default function CompanyEventsPanel() {
  const [input, setInput]   = useState('VIC');
  const [ticker, setTicker] = useState('VIC');
  const [tab, setTab]       = useState<EventKind>('report');
  const [preset, setPreset] = useState<string>('latest');   // 'latest' | năm | 'all'
  const [from, setFrom]     = useState('');
  const [to, setTo]         = useState('');
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [retry, setRetry]   = useState(0);
  const [tip, setTip]       = useState<{ e: CompanyEvent; x: number; y: number; above: boolean } | null>(null);

  const [open, setOpen]     = useState<CompanyEvent | null>(null);

  useEffect(() => {
    const ctrl = new AbortController();
    fetch(`/api/events/${ticker}`, { signal: ctrl.signal })
      .then(async res => {
        const json = await res.json();
        if (!res.ok) throw new Error(json.error ?? 'Lỗi tải dữ liệu');
        setLoaded({ ticker, data: json });
      })
      .catch((e: Error) => { if (!ctrl.signal.aborted) setLoaded({ ticker, error: e.message }); });
    return () => ctrl.abort();
  }, [ticker, retry]);

  // Tooltip neo theo màn hình nên phải ẩn khi cuộn
  useEffect(() => {
    const hide = () => setTip(null);
    window.addEventListener('scroll', hide, true);
    return () => window.removeEventListener('scroll', hide, true);
  }, []);

  const current = loaded?.ticker === ticker ? loaded : null;
  const year = new Date().getFullYear();

  const filter = (list: CompanyEvent[], kind: EventKind) => {
    if (from || to) return list.filter(e => (!from || e.date >= from) && (!to || e.date <= to));
    if (preset === 'latest') return kind === 'report' ? diverseLatest(list) : list.slice(0, 5);
    if (preset === 'all') return list;
    return list.filter(e => e.date.startsWith(preset));
  };
  const rows = filter(current?.data?.[tab] ?? [], tab);

  const showTip = (e: CompanyEvent, el: HTMLElement) => {
    const r = el.getBoundingClientRect();
    const above = r.bottom > window.innerHeight * 0.55;
    const x = Math.max(8, Math.min(r.left + 200, window.innerWidth - 690));
    setTip({ e, x, y: above ? window.innerHeight - r.top + 6 : r.bottom + 6, above });
  };

  const presets = [['latest', 'Mới nhất'], [String(year), `Năm ${year}`], [String(year - 1), `Năm ${year - 1}`], ['all', 'Tất cả']];
  const dateInput = 'bg-transparent text-xs text-slate-200 outline-none [color-scheme:dark]';

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-4 rounded-xl border border-slate-700 bg-slate-800 px-4 py-3">
        <form className="relative" onSubmit={ev => { ev.preventDefault(); const t = input.trim(); if (t.length === 3) { setTip(null); setTicker(t); setRetry(n => n + 1); } }}>
          <input value={input} onChange={ev => setInput(ev.target.value.toUpperCase())} maxLength={3} aria-label="Mã cổ phiếu"
            className="w-32 rounded-lg border border-slate-700 bg-slate-900 py-1.5 pl-3 pr-9 text-sm uppercase outline-none focus:border-violet-500" />
          <button type="submit" aria-label="Tìm" className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-300"><Search size={16}/></button>
        </form>
        <div>
          <p className="text-base font-bold">{ticker}</p>
          <p className="text-xs text-slate-400">Thông tin và sự kiện</p>
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 rounded-lg border border-slate-700 px-3 py-1.5">
            <input type="date" aria-label="Từ ngày" value={from} max={to || undefined} onChange={ev => setFrom(ev.target.value)} className={dateInput} />
            <span className="text-slate-500">–</span>
            <input type="date" aria-label="Đến ngày" value={to} min={from || undefined} onChange={ev => setTo(ev.target.value)} className={dateInput} />
          </div>
          <div className="flex gap-1">
            {presets.map(([id, label]) => (
              <button key={id} onClick={() => { setPreset(id); setFrom(''); setTo(''); }}
                className={`rounded-md px-3 py-1.5 text-xs ${!from && !to && preset === id ? 'bg-violet-500/20 font-semibold text-violet-300' : 'text-slate-400 hover:bg-slate-700'}`}>
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div role="tablist" className="flex overflow-x-auto rounded-xl border border-slate-700 bg-slate-800 px-2">
        {TABS.map(({ id, label, icon: Icon }) => (
          <button key={id} role="tab" aria-selected={tab === id} onClick={() => { setTab(id); setTip(null); }}
            className={`flex items-center gap-2 whitespace-nowrap border-b-2 px-4 py-3 text-sm ${tab === id ? 'border-violet-500 text-violet-300' : 'border-transparent text-slate-400 hover:text-slate-200'}`}>
            <Icon size={15}/> {label}
            {current?.data && <span className="rounded bg-slate-700/60 px-1.5 text-xs font-semibold">{filter(current.data[id], id).length}</span>}
          </button>
        ))}
      </div>

      <div className="min-h-[55vh] overflow-x-auto rounded-xl border border-slate-700 bg-slate-800 p-3">
        {!current ? <p className="py-16 text-center text-sm text-slate-400">Đang tải {ticker}…</p>
        : current.error ? (
          <div className="py-16 text-center text-sm text-rose-400">
            <p>{current.error}</p>
            <button onClick={() => { setLoaded(null); setRetry(n => n + 1); }} className="mt-3 rounded-lg bg-slate-700 px-3 py-1.5 text-xs text-slate-200">Thử lại</button>
          </div>
        ) : rows.length === 0 ? <p className="py-16 text-center text-sm text-slate-400">Không có dữ liệu trong khoảng thời gian này.</p>
        : (
          <table className="w-full min-w-[640px] text-sm">
            <thead>
              <tr className="bg-gradient-to-b from-violet-900/50 to-slate-800 text-left text-xs text-slate-300">
                {COLUMNS[tab].map(c => <th key={c.head} className="px-4 py-3 font-semibold">{c.head}</th>)}
              </tr>
            </thead>
            <tbody>
              {rows.map(e => (
                <tr key={e.id} tabIndex={0}
                  className="group cursor-pointer select-none border-b border-slate-700/60 hover:bg-violet-500/15 focus:bg-violet-500/15 focus:outline-none"
                  title="Nhấp đúp để xem file" onDoubleClick={() => { setTip(null); setOpen(e); }}
                  onKeyDown={ev => { if (ev.key === 'Enter') { setTip(null); setOpen(e); } }}
                  onMouseEnter={ev => showTip(e, ev.currentTarget)} onMouseLeave={() => setTip(null)}
                  onFocus={ev => showTip(e, ev.currentTarget)} onBlur={() => setTip(null)}>
                  {COLUMNS[tab].map(c => <td key={c.head} className={`px-4 py-3.5 ${c.className}`}>{c.cell(e, ticker)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {open && <EventModal event={open} ticker={ticker} onClose={() => setOpen(null)} />}

      {tip && (
        <div role="tooltip" style={{ left: tip.x, ...(tip.above ? { bottom: tip.y } : { top: tip.y }) }}
          className="pointer-events-none fixed z-40 w-[680px] max-w-[calc(100vw-16px)] rounded-xl border border-slate-600 bg-slate-700 p-4 shadow-2xl">
          <p className="text-xs text-slate-400">
            <span className="mr-2 rounded bg-violet-500/25 px-2 py-0.5 font-bold text-violet-300">{ticker}</span>
            {tip.e.source} · {vnDate(tip.e.date)}
          </p>
          <p className="mt-2 text-sm font-bold text-slate-100">{tip.e.title}</p>
          {tip.e.summary.length > 0 && (
            <ul className="mt-2 list-disc space-y-1 pl-4 text-xs leading-relaxed text-slate-200">
              {tip.e.summary.map((line, i) => <li key={i}>{line}</li>)}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
