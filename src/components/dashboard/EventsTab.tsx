'use client';

import { useEffect, useRef, useState } from 'react';
import { ExternalLink, X } from 'lucide-react';
import EventModal from '@/components/EventModal';
import type { CompanyEvent } from '@/lib/companyEvents';
import { NOTICE_LABELS, type NoticeKind } from '@/lib/stockNotices';

type Stock = { ticker: string; kind: NoticeKind; event: CompanyEvent };
type Macro = {
  id: string; title: string; country: string; currency?: string; date: string; importance: number;
  actual?: number | null; forecast?: number | null; previous?: number | null;
  unit?: string; scale?: string; comment?: string; source?: string; source_url?: string;
};

const select = 'rounded-lg border border-slate-700 bg-slate-800 px-2 py-1 text-xs';
const th = 'sticky top-0 bg-slate-700 px-2 py-2';
const td = 'px-2 py-2.5 align-middle';
const row = 'cursor-pointer border-b border-slate-700/60 hover:bg-slate-700/50';
const STARS: Partial<Record<NoticeKind, number>> = { dividend: 3, agm: 3, egm: 3, rights: 2, status: 2, insider: 2 };
const vnDay = (d: Date) => d.toLocaleDateString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' });
const time = (d: string) => new Date(d).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' });
const val = (e: Macro, v?: number | null) => (v === null || v === undefined ? '--' : `${v}${e.scale ?? ''}${e.unit === '%' ? '%' : ''}`);
const Stars = ({ n }: { n: number }) => <span className="whitespace-nowrap text-amber-400" aria-label={`${n} sao`}>{'★'.repeat(n)}</span>;

function useItems<T>(url: string) {
  const [state, setState] = useState<{ items?: T[]; error?: string }>({});
  useEffect(() => {
    fetch(url).then(async r => {
      const j = await r.json();
      if (!r.ok) throw new Error(j.error ?? `HTTP ${r.status}`);
      setState({ items: j.items });
    }).catch(e => setState({ error: e.message }));
  }, [url]);
  return state;
}

const Status = ({ error, items }: { error?: string; items?: unknown[] }) => (
  <p className="p-4 text-center text-sm text-slate-400">{error ?? (!items ? 'Đang tải sự kiện…' : 'Không có sự kiện nào khớp bộ lọc.')}</p>
);

function MacroModal({ event: e, onClose }: { event: Macro; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); }, []);
  return (
    <dialog ref={ref} onClose={onClose} onClick={ev => { if (ev.target === ev.currentTarget) onClose(); }}
      className="m-auto w-[min(640px,96vw)] rounded-xl border border-slate-600 bg-slate-800 p-0 text-slate-100 backdrop:bg-black/70">
      <div className="space-y-3 p-5 text-sm">
        <div className="flex items-start gap-3">
          <p className="flex-1 font-bold">{e.title}</p>
          <button onClick={onClose} aria-label="Đóng"><X size={18} /></button>
        </div>
        <p className="text-xs text-slate-400">{e.currency ?? e.country}, {time(e.date)}</p>
        <p>Thực tế <b>{val(e, e.actual)}</b>, dự báo <b>{val(e, e.forecast)}</b>, trước đó <b>{val(e, e.previous)}</b></p>
        {e.comment && <p className="leading-relaxed text-slate-300">{e.comment}</p>}
        {e.source_url && (
          <a href={e.source_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-violet-300 hover:underline">
            <ExternalLink size={14} /> Xem tại {e.source ?? 'nguồn công bố'}
          </a>
        )}
      </div>
    </dialog>
  );
}

function World() {
  const { items, error } = useItems<Macro>('/api/calendar');
  const [stars, setStars] = useState(1);
  const [country, setCountry] = useState('');
  const [today, setToday] = useState(false);
  const [open, setOpen] = useState<Macro | null>(null);
  // importance của TradingView: -1, 0, 1 → 1 đến 3 sao
  const rows = items?.filter(e => e.importance + 2 >= stars && (!country || e.country === country)
    && (!today || vnDay(new Date(e.date)) === vnDay(new Date()))).sort((a, b) => a.date.localeCompare(b.date));
  return <>
    <div className="flex flex-wrap justify-end gap-2">
      <select aria-label="Mức quan trọng" className={select} value={stars} onChange={e => setStars(Number(e.target.value))}>
        <option value={1}>Tất cả sao</option><option value={2}>Từ 2 sao</option><option value={3}>3 sao</option>
      </select>
      <select aria-label="Quốc gia" className={select} value={country} onChange={e => setCountry(e.target.value)}>
        <option value="">Các quốc gia</option><option value="US">Mỹ</option><option value="VN">Việt Nam</option><option value="CN">Trung Quốc</option><option value="EU">Châu Âu</option><option value="JP">Nhật Bản</option>
      </select>
      <select aria-label="Thời gian" className={select} value={today ? '1' : ''} onChange={e => setToday(!!e.target.value)}>
        <option value="">7 ngày tới</option><option value="1">Hôm nay</option>
      </select>
    </div>
    {rows?.length ? (
      <table className="w-full text-center text-xs">
        <thead><tr>{['Ngày', 'Tiền tệ', 'Quan trọng', 'Sự kiện', 'Thực tế', 'Dự báo', 'Trước đó'].map(h => <th key={h} className={th}>{h}</th>)}</tr></thead>
        <tbody>{rows.map(e => (
          <tr key={e.id} className={row} onClick={() => setOpen(e)}>
            <td className={td}>{time(e.date)}</td><td className={`${td} font-bold`}>{e.currency ?? e.country}</td>
            <td className={td}><Stars n={e.importance + 2} /></td>
            <td className={`${td} text-left`}><button className="text-left">{e.title}</button></td>
            <td className={`${td} font-bold`}>{val(e, e.actual)}</td><td className={td}>{val(e, e.forecast)}</td><td className={td}>{val(e, e.previous)}</td>
          </tr>
        ))}</tbody>
      </table>
    ) : <Status error={error} items={items} />}
    {open && <MacroModal event={open} onClose={() => setOpen(null)} />}
  </>;
}

function Stocks() {
  const { items, error } = useItems<Stock>('/api/events/market');
  const [kind, setKind] = useState('');
  const [open, setOpen] = useState<Stock | null>(null);
  const rows = items?.filter(s => !kind || s.kind === kind);
  return <>
    <div className="flex justify-end">
      <select aria-label="Loại sự kiện" className={select} value={kind} onChange={e => setKind(e.target.value)}>
        <option value="">Tất cả</option>
        {Object.entries(NOTICE_LABELS).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
      </select>
    </div>
    {rows?.length ? (
      <table className="w-full text-center text-xs">
        <thead><tr>{['Ngày', 'Mã', 'Quan trọng', 'Sự kiện'].map(h => <th key={h} className={th}>{h}</th>)}</tr></thead>
        <tbody>{rows.map(s => (
          <tr key={`${s.ticker}-${s.event.id}`} className={row} onClick={() => setOpen(s)}>
            <td className={`${td} whitespace-nowrap`}>{s.event.date.split('-').reverse().join('-')}</td>
            <td className={`${td} font-bold text-violet-400`}>{s.ticker}</td>
            <td className={td}><Stars n={STARS[s.kind] ?? 1} /></td>
            <td className={`${td} text-left`}><button className="text-left">{s.event.title}</button></td>
          </tr>
        ))}</tbody>
      </table>
    ) : <Status error={error} items={items} />}
    {open && <EventModal event={open.event} ticker={open.ticker} onClose={() => setOpen(null)} />}
  </>;
}

export default function EventsTab() {
  const [world, setWorld] = useState(false);
  return (
    <div className="space-y-2">
      <div className="flex gap-1 rounded-xl border border-slate-700 p-1">
        {([['Quốc tế', true], ['Cổ phiếu', false]] as const).map(([label, v]) => (
          <button key={label} aria-pressed={world === v} onClick={() => setWorld(v)}
            className={`flex-1 rounded-lg py-1.5 text-sm font-semibold ${world === v ? 'bg-slate-700' : 'text-slate-400'}`}>{label}</button>
        ))}
      </div>
      {world ? <World /> : <Stocks />}
    </div>
  );
}
