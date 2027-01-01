"use client";

import { useEffect, useState } from 'react';
import { ArrowDownAZ, ArrowDownWideNarrow, GripVertical, MoreVertical, Plus, Settings2 } from 'lucide-react';
import { getSector } from '@/lib/sectors';
import { tone } from '@/lib/treemap';
import type { UseWatchlistsReturn } from '@/hooks/useWatchlists';
import { MASTER_ID, type StockIndicatorResult } from '@/types';

type News = { id: string; date: string; time: string; title: string; url: string };
const NEWS_TICKERS = 15;
const SORTS = {
  manual: { label: 'Thứ tự tự sắp (kéo thả)', Icon: GripVertical, next: 'name' },
  name: { label: 'Đang xếp theo tên', Icon: ArrowDownAZ, next: 'change' },
  change: { label: 'Đang xếp theo % thay đổi', Icon: ArrowDownWideNarrow, next: 'manual' },
} as const;
const px = (v: number) => (v >= 1000 ? v / 1000 : v).toFixed(2);

function RelatedNews({ tickers }: { tickers: string[] }) {
  const key = tickers.slice(0, NEWS_TICKERS).join(',');
  const [state, setState] = useState<{ key: string; list: News[] }>({ key: '-', list: [] });
  useEffect(() => {
    let alive = true;
    Promise.all(key.split(',').filter(Boolean).map(t => fetch(`/api/events/${t}`)
      .then(r => (r.ok ? r.json() : {}))
      .then((j: Record<string, News[]>) => Object.values(j).flat().slice(0, 30).map(n => ({ ...n, title: n.title.startsWith(t) ? n.title : `${t}: ${n.title}` })))
      .catch(() => [] as News[])))
      .then(all => { if (alive) setState({ key, list: all.flat().sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time)).slice(0, 40) }); });
    return () => { alive = false; };
  }, [key]);

  if (state.key !== key) return <p className="py-6 text-center text-sm text-slate-400">Đang tải...</p>;
  return <>
    {tickers.length > NEWS_TICKERS && <p className="pt-2 text-xs text-slate-500">Tin của {NEWS_TICKERS} mã đầu danh sách.</p>}
    {!state.list.length && <p className="py-6 text-center text-sm text-slate-400">Không có bài viết.</p>}
    {state.list.map((n, i) => (
      <a key={`${n.id}-${i}`} href={n.url} target="_blank" rel="noreferrer" className="block border-b border-slate-700 py-2 text-sm text-violet-300 hover:underline">
        {n.title}<span className="block text-xs text-slate-400">{n.date.split('-').reverse().join('/')} {n.time}</span>
      </a>
    ))}
  </>;
}

interface Props { wl: UseWatchlistsReturn; data: StockIndicatorResult[]; symbol: string; onOpen: (t: string) => void }

export default function WatchlistTab({ wl, data, symbol, onOpen }: Props) {
  const [view, setView] = useState<'list' | 'news'>('list');
  const [sort, setSort] = useState<keyof typeof SORTS>('manual');
  const [drag, setDrag] = useState<number | null>(null);
  const [over, setOver] = useState<number | null>(null);
  const [adding, setAdding] = useState(false);
  const [text, setText] = useState('');
  const [menu, setMenu] = useState<string | null>(null);

  const [names, setNames] = useState<Record<string, string>>({});
  useEffect(() => {
    fetch('/api/company-names').then(r => (r.ok ? r.json() : Promise.reject()))
      .then((j: { names?: Record<string, string> }) => setNames(j.names ?? {}))
      .catch(() => { /* không có tên thì hiện ngành */ });
  }, []);
  const key = (wl.activeWatchlist?.tickers ?? []).join(',');
  const [board, setBoard] = useState<Record<string, { price: number; ref: number }>>({});
  // Giá từ bảng giá: một lệnh gọi cho cả danh sách, không phải chờ tính chỉ báo từng mã
  useEffect(() => {
    let alive = true;
    if (key) fetch(`/api/quotes?symbols=${key}`).then(r => (r.ok ? r.json() : {})).then(j => { if (alive) setBoard(j); }).catch(() => { /* giữ giá đang có */ });
    return () => { alive = false; };
  }, [key, data]);
  const editable = wl.activeWatchlistId !== MASTER_ID;
  type Quote = Pick<StockIndicatorResult, 'price' | 'change' | 'changePct'>;
  const quotes = new Map<string, Quote>(data.map(d => [d.ticker, d]));
  for (const [t, { price, ref }] of Object.entries(board)) {
    if (quotes.get(t)?.price || !(price || ref)) continue;
    const change = price && ref ? price - ref : 0; // chưa khớp lệnh thì hiện giá tham chiếu
    quotes.set(t, { price: price || ref, change, changePct: ref ? (change / ref) * 100 : 0 });
  }
  const saved = wl.activeWatchlist?.tickers ?? [];
  const tickers = sort === 'manual' ? saved : [...saved].sort((a, b) =>
    sort === 'change' ? (quotes.get(b)?.changePct ?? -Infinity) - (quotes.get(a)?.changePct ?? -Infinity) : a.localeCompare(b));
  const { label: sortLabel, Icon: SortIcon, next: nextSort } = SORTS[sort];
  const endDrag = () => { setDrag(null); setOver(null); };
  // Thả khi đang xếp theo tên / %: lấy thứ tự đang thấy làm thứ tự mới rồi chuyển về tự sắp
  const drop = (to: number) => {
    if (drag !== null && drag !== to) { wl.reorderTickers(drag, to, tickers); setSort('manual'); }
    endDrag();
  };
  const count = [1, 0, -1].map(s => tickers.filter(t => { const q = quotes.get(t), p = q?.price ? q.changePct : null; return p != null && Math.sign(p) === s; }).length);
  const colors = ['#10b981', '#f59e0b', '#f43f5e'];

  // Thêm cả vào All Tickers để mã mới có dữ liệu giá
  const add = (e: React.FormEvent) => {
    e.preventDefault();
    const list = text.toUpperCase().split(/[\s,]+/).filter(t => /^[A-Z0-9]{3,10}$/.test(t));
    if (!list.length) return;
    wl.setWatchlists(prev => prev.map(w => (w.id === wl.activeWatchlistId || w.id === MASTER_ID
      ? { ...w, tickers: [...new Set([...w.tickers, ...list])] } : w)));
    setText(''); setAdding(false);
  };
  const icon = 'rounded-lg bg-slate-700 p-2 text-slate-200 hover:bg-slate-600';

  return (
    <div className="flex h-full flex-col gap-2">
      <div className="flex gap-1">
        <select value={wl.activeWatchlistId} onChange={e => { wl.setActiveWatchlistId(e.target.value); setMenu(null); }} aria-label="Chọn watchlist"
          className="min-w-0 flex-1 rounded-lg bg-slate-700 px-2 py-2 text-sm">
          {wl.watchlists.map(w => <option key={w.id} value={w.id}>{w.name}</option>)}
        </select>
        <button onClick={wl.openManageModal} aria-label="Quản lý watchlist" className={icon}><Settings2 size={16} /></button>
        <button onClick={wl.createWatchlist} className="flex items-center gap-1 rounded-lg bg-emerald-600 px-3 text-sm font-bold text-white hover:bg-emerald-500"><Plus size={14} />Tạo mới</button>
      </div>
      <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-900/60 p-1">
        {([['list', 'Danh sách'], ['news', 'Bài viết liên quan']] as const).map(([id, l]) => (
          <button key={id} onClick={() => setView(id)} className={`rounded-md py-1.5 text-xs font-bold ${view === id ? 'bg-slate-700 text-violet-300' : 'text-slate-400'}`}>{l}</button>
        ))}
      </div>

      {view === 'news' ? <div className="min-h-0 flex-1 overflow-y-auto pb-16"><RelatedNews tickers={tickers} /></div> : <>
        <div className="flex items-end gap-2">
          <div className="min-w-0 flex-1">
            <p className="text-sm">Tổng <b>{tickers.length}</b> mã ({count.map((c, i) => <b key={i} style={{ color: colors[i] }}>{i ? ' / ' : ''}{c}</b>)})</p>
            <div className="mt-1 flex h-2 overflow-hidden rounded-full bg-slate-700">
              {count.map((c, i) => <span key={i} style={{ flexGrow: c, background: colors[i] }} />)}
            </div>
          </div>
          <button onClick={() => setAdding(v => !v)} disabled={!editable} title={editable ? 'Thêm mã' : 'All Tickers được gộp tự động'} aria-label="Thêm mã vào watchlist" className={`${icon} disabled:opacity-40`}><Plus size={16} /></button>
          <button onClick={() => setSort(nextSort)} title={sortLabel} aria-label="Đổi cách xếp" className={icon}>
            <SortIcon size={16} />
          </button>
        </div>
        {adding && editable && <form onSubmit={add} className="flex gap-1">
          <input autoFocus value={text} onChange={e => setText(e.target.value)} placeholder="VD: FPT, HPG" aria-label="Mã cần thêm" className="min-w-0 flex-1 rounded-lg bg-slate-900 px-2 py-1.5 text-sm uppercase" />
          <button className="rounded-lg bg-violet-600 px-3 text-sm font-bold text-white">Thêm</button>
        </form>}
        <ul className="min-h-0 flex-1 space-y-1 overflow-y-auto pb-16">
          {tickers.map((t, i) => {
            const d = quotes.get(t);
            return (
              <li key={t} draggable
                onDragStart={e => { e.dataTransfer.setData('text/plain', t); e.dataTransfer.effectAllowed = 'move'; setDrag(i); }}
                onDragOver={e => { if (drag !== null) { e.preventDefault(); setOver(i); } }}
                onDrop={e => { e.preventDefault(); drop(i); }} onDragEnd={endDrag}
                className={`flex cursor-grab items-center rounded-lg border ${drag === i ? 'opacity-40 ' : ''}${over === i && drag !== null && drag !== i ? (drag < i ? 'border-b-2 !border-b-violet-400 ' : 'border-t-2 !border-t-violet-400 ') : ''}${t === symbol ? 'border-violet-500 bg-violet-500/15' : 'border-transparent bg-slate-900/40 hover:bg-slate-700/60'}`}>
                <button onClick={() => onOpen(t)} className="flex min-w-0 flex-1 items-center justify-between gap-2 px-2 py-1 text-left">
                  <span className="min-w-0"><b className="text-xs text-violet-300">{t}</b><span title={names[t]} className="line-clamp-1 text-[10px] text-slate-400">{names[t] || getSector(t)}</span></span>
                  <span className="shrink-0 text-right tabular-nums" style={{ color: tone(d?.changePct ?? 0) }}>
                    <b className="text-xs">{d?.price ? px(d.price) : '—'}</b>
                    <span className="block text-[10px]">{d?.price && d.changePct != null ? `${d.price && d.change != null ? (d.price >= 1000 ? d.change / 1000 : d.change).toFixed(2) : ''} (${d.changePct.toFixed(2)}%)` : ''}</span>
                  </span>
                </button>
                {editable && (menu === t
                  ? <button onClick={() => { wl.removeTicker(t); setMenu(null); }} onBlur={() => setMenu(null)} autoFocus className="mr-1 rounded bg-rose-600 px-2 py-1 text-xs font-bold text-white">Xoá</button>
                  : <button onClick={() => setMenu(t)} aria-label={`Tuỳ chọn ${t}`} className="px-1.5 text-slate-400"><MoreVertical size={14} /></button>)}
              </li>
            );
          })}
          {!tickers.length && <li className="py-6 text-center text-sm text-slate-400">Danh sách trống. Bấm + để thêm mã.</li>}
        </ul>
      </>}
    </div>
  );
}
