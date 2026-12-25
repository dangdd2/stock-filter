"use client";

import { useEffect, useMemo, useState } from 'react';
import { findOpportunities, SETUPS, SETUP_INFO, STATUSES, type Opportunity, type SetupType, type Status } from '@/lib/opportunities';
import { getSector } from '@/lib/sectors';
import SetupDetail from '@/components/SetupDetail';
import SetupIcon from '@/components/SetupIcon';
import MarketBar from '@/components/MarketBar';
import AiTradePanel from '@/components/AiTradePanel';
import type { StockIndicatorResult } from '@/types';

const KEY = 'opportunity-follow';
const k = (v: number) => (v / 1000).toFixed(2);
const sign = (v: number) => `${v > 0 ? '+' : ''}${v.toFixed(1)}%`;
const BADGE: Record<Status, string> = {
  forming: 'bg-blue-500/15 text-blue-400', near: 'bg-amber-500/15 text-amber-400', fired: 'bg-emerald-500/15 text-emerald-400',
  retest: 'bg-violet-500/15 text-violet-400', ran: 'bg-rose-500/15 text-rose-400',
};
// ô số trên thẻ trạng thái: nền đặc, chữ trắng (dùng style để theme sáng không đổi màu)
const COUNT_BG: Record<Status | 'all', string> = { all: '#5b616e', forming: '#3a6394', near: '#54431f', fired: '#11602f', retest: '#73668f', ran: '#935f5f' };
const Count = ({ n, on }: { n: number; on: boolean }) => (
  <span className={`min-w-7 px-1.5 py-0.5 rounded-md text-center text-xs font-bold tabular-nums ${on ? 'bg-violet-500/30' : 'bg-slate-700/70'}`}>{n}</span>
);
const chip = (on: boolean) => `px-3 py-1.5 rounded-lg border text-xs font-semibold ${on ? 'border-violet-500 bg-violet-500/15 text-violet-300' : 'border-slate-700 text-slate-300 hover:bg-slate-800'}`;

function SetupsView({ data, onTickerClick }: { data: StockIndicatorResult[]; onTickerClick: (t: string) => void }) {
  const [query, setQuery] = useState('');
  const [sector, setSector] = useState('');
  const [setup, setSetup] = useState<SetupType | null>(null);
  const [status, setStatus] = useState<Status | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [follow, setFollow] = useState<string[]>([]);

  // eslint-disable-next-line react-hooks/set-state-in-effect -- đọc localStorage sau khi mount
  useEffect(() => { try { setFollow(JSON.parse(localStorage.getItem(KEY) ?? '[]')); } catch {} }, []);
  const toggle = (t: string) => {
    const next = follow.includes(t) ? follow.filter(x => x !== t) : [...follow, t];
    setFollow(next);
    try { localStorage.setItem(KEY, JSON.stringify(next)); } catch {}
  };

  const all = useMemo(() => findOpportunities(data), [data]);
  const sectors = [...new Set(all.map(o => getSector(o.ticker)))].sort((a, b) => a.localeCompare(b, 'vi'));
  const base = all.filter(o => o.ticker.includes(query.trim().toUpperCase()) && (!sector || getSector(o.ticker) === sector));
  const bySetup = base.filter(o => !setup || o.type === setup);
  const rows = bySetup.filter(o => !status || o.status === status).sort((a, b) => b.gainPct - a.gainPct);
  const id = (o: Opportunity) => o.ticker + o.type;
  const cur = rows.find(o => id(o) === selected) ?? rows[0];
  const followBtn = (t: string) => (
    <button onClick={e => { e.stopPropagation(); toggle(t); }} className={chip(follow.includes(t))}>{follow.includes(t) ? '● Đang theo dõi' : 'Theo dõi'}</button>
  );

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Tìm mã..." className="bg-slate-800 border border-slate-700 rounded-lg px-3 py-1.5 text-xs w-40" />
        <select value={sector} onChange={e => setSector(e.target.value)} aria-label="Lọc theo ngành" className="bg-slate-800 border border-slate-700 rounded-lg px-2 py-1.5 text-xs">
          <option value="">Tất cả ngành</option>
          {sectors.map(s => <option key={s}>{s}</option>)}
        </select>
        <button onClick={() => setSetup(null)} className={`${chip(!setup)} flex items-center gap-2`}>Tất cả thiết lập <Count n={base.length} on={!setup} /></button>
        {(Object.keys(SETUPS) as SetupType[]).map((t, i) => (
          <span key={t} className="relative group">
            <button onClick={() => setSetup(t)} aria-describedby={`tip-${t}`} className={`${chip(setup === t)} flex items-center gap-1.5`}><SetupIcon type={t} />{SETUPS[t]}<Count n={base.filter(o => o.type === t).length} on={setup === t} /></button>
            <span id={`tip-${t}`} role="tooltip" className={`invisible group-hover:visible group-focus-within:visible absolute top-full mt-1 z-30 w-80 max-w-[80vw] rounded-lg border border-slate-700 bg-slate-800 p-3 text-xs leading-relaxed text-slate-200 shadow-xl ${i < 4 ? 'left-0' : 'right-0'}`}>{SETUP_INFO[t]}</span>
          </span>
        ))}
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-2">
        {([null, ...Object.keys(STATUSES)] as (Status | null)[]).map(s => {
          const list = bySetup.filter(o => !s || o.status === s);
          const fresh = list.filter(o => o.isNew).length;
          return (
            <button key={s ?? 'all'} onClick={() => setStatus(s)} className={`flex items-center justify-between gap-2 text-left rounded-xl border px-4 py-3 ${status === s ? 'border-2 border-slate-400 bg-slate-700/60' : 'border-slate-700'} ${list.length ? '' : 'opacity-45'}`}>
              <span><span className="block text-sm font-bold">{s ? STATUSES[s] : 'Tất cả trạng thái'}</span>
                <span className="text-xs text-slate-500">{fresh ? `${fresh} mã mới` : 'không có mã mới'}</span></span>
              <span className="min-w-11 rounded-lg px-2.5 py-1 text-center text-2xl font-extrabold leading-8 tabular-nums" style={{ background: COUNT_BG[s ?? 'all'], color: list.length ? '#fff' : '#cbb58a' }}>{list.length}</span>
            </button>
          );
        })}
      </div>

      <div className="grid xl:grid-cols-[1fr_420px] gap-3 items-start">
        <div className="space-y-3 min-w-0">
        <div className="overflow-x-auto rounded-xl border border-slate-700">
          <table className="w-full text-sm whitespace-nowrap">
            <thead className="text-xs text-slate-400"><tr>
              {['Mã CK', 'Thiết lập', 'Trạng thái', 'Giá hiện tại', 'Điểm kích hoạt', 'Lỗ/Lãi tiềm năng', 'Tỷ lệ R:R', 'Lợi nhuận còn lại', 'Theo dõi'].map(t => <th key={t} className="px-3 py-2 text-left">{t}</th>)}
            </tr></thead>
            <tbody>
              {rows.map(o => (
                <tr key={id(o)} onClick={() => setSelected(id(o))} className={`border-t border-slate-800 cursor-pointer ${cur && id(cur) === id(o) ? 'bg-slate-800' : 'hover:bg-slate-800/50'}`}>
                  <td className="px-3 py-2 font-bold">{o.ticker}<span className="block text-xs font-normal text-slate-500">{getSector(o.ticker)}</span></td>
                  <td className="px-3"><span className="flex items-center gap-2 font-medium"><SetupIcon type={o.type} />{SETUPS[o.type]}</span></td>
                  <td className="px-3"><span className={`text-xs px-2 py-1 rounded ${BADGE[o.status]}`}>{STATUSES[o.status]}</span></td>
                  <td className="px-3">{k(o.item.price)}<span className={`block text-xs ${(o.item.changePct ?? 0) < 0 ? 'text-rose-400' : 'text-emerald-400'}`}>{sign(o.item.changePct ?? 0)}</span></td>
                  <td className="px-3 text-amber-400 font-semibold">{k(o.entry)}</td>
                  <td className="px-3"><span className="text-rose-400">{sign(o.lossPct)}</span> / <span className="text-emerald-400">{sign(o.gainPct)}</span></td>
                  <td className="px-3">1 : {o.rr.toFixed(1)}</td>
                  <td className="px-3 text-emerald-400">{sign(o.remainPct)}</td>
                  <td className="px-3">{followBtn(o.ticker)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!rows.length && <p className="p-6 text-center text-sm text-slate-500">{data.length ? 'Không có mã nào khớp. Thử bỏ bớt bộ lọc.' : 'Đang chờ dữ liệu cả rổ...'}</p>}
        </div>
        <div className="rounded-xl border border-slate-700 p-3 text-xs text-slate-400 space-y-2">
          <h3 className="font-bold text-sm text-slate-200">Chú thích trên biểu đồ</h3>
          <dl className="grid sm:grid-cols-2 gap-x-6 gap-y-1">
            {[['HH', 'Higher High: đỉnh cao hơn đỉnh trước'], ['HL', 'Higher Low: đáy cao hơn đáy trước'],
              ['LH', 'Lower High: đỉnh thấp hơn đỉnh trước'], ['LL', 'Lower Low: đáy thấp hơn đáy trước'],
              ['CHoCH', 'Change of Character: dấu hiệu đầu tiên đảo chiều'], ['BOS', 'Break of Structure: phá đỉnh, tiếp diễn xu hướng'],
              ['OB', 'Order Block: vùng mua'], ['FVG', 'Fair Value Gap: khoảng trống giá chưa lấp'],
              ['SMC', 'Smart Money Concepts: phân tích cấu trúc đỉnh đáy để đọc dấu vết dòng tiền lớn']].map(([term, text]) => (
              <div key={term} className="flex gap-2"><dt className="w-12 shrink-0 font-bold text-slate-200">{term}</dt><dd>{text}</dd></div>
            ))}
          </dl>
          <p>HH + HL là xu hướng tăng, LH + LL là xu hướng giảm.</p>
        </div>
        </div>

        {cur && (
          <aside className="rounded-xl border border-slate-700 p-3 space-y-3 xl:sticky xl:top-3 xl:max-h-[calc(100vh-1.5rem)] xl:overflow-y-auto">
            <div className="flex items-center justify-between">
              <button onClick={() => onTickerClick(cur.ticker)} className="text-lg font-bold hover:underline">{cur.ticker} ↗ <span className="text-sm font-normal text-slate-400">{getSector(cur.ticker)}</span></button>
              {followBtn(cur.ticker)}
            </div>
            <SetupDetail o={cur} />
          </aside>
        )}
      </div>
    </div>
  );
}

export default function OpportunityPanel(props: { data: StockIndicatorResult[]; onTickerClick: (t: string) => void }) {
  const [view, setView] = useState<'setup' | 'ai'>('setup');
  return (
    <div className="space-y-3">
      <MarketBar data={props.data}>
        <div className="inline-flex gap-1 rounded-xl border border-slate-700 bg-slate-800 p-1">
          {([['setup', 'Thiết lập'], ['ai', 'AI Mua/Bán']] as const).map(([id, label]) => (
            <button key={id} aria-pressed={view === id} onClick={() => setView(id)}
              className={`rounded-lg border px-3 py-1 text-sm font-semibold ${view === id ? 'border-violet-500 text-violet-300' : 'border-transparent text-slate-400 hover:text-slate-200'}`}>{label}</button>
          ))}
        </div>
      </MarketBar>
      {view === 'setup' ? <SetupsView {...props} /> : <AiTradePanel {...props} />}
    </div>
  );
}
