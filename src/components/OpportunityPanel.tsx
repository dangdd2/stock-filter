"use client";

import { useEffect, useMemo, useState } from 'react';
import { BADGE, findOpportunities, SETUPS, SETUP_INFO, STATUSES, type Opportunity, type SetupType, type Status } from '@/lib/opportunities';
import { getSector } from '@/lib/sectors';
import SetupDetail from '@/components/SetupDetail';
import SetupIcon from '@/components/SetupIcon';
import MarketBar from '@/components/MarketBar';
import AiTradePanel from '@/components/AiTradePanel';
import type { StockIndicatorResult } from '@/types';

const KEY = 'opportunity-follow';
const k = (v: number) => (v / 1000).toFixed(2);
const sign = (v: number) => `${v > 0 ? '+' : ''}${v.toFixed(1)}%`;
// ô số trên thẻ trạng thái: nền đặc, chữ trắng (dùng style để theme sáng không đổi màu)
const COUNT_BG: Record<Status | 'all', string> = { all: '#5b616e', forming: '#3a6394', near: '#54431f', fired: '#11602f', retest: '#73668f', ran: '#935f5f' };
const Count = ({ n, on }: { n: number; on: boolean }) => (
  <span className={`min-w-7 px-1.5 py-0.5 rounded-md text-center text-xs font-bold tabular-nums ${on ? 'bg-violet-500/30' : 'bg-slate-700/70'}`}>{n}</span>
);
type Group = 'struct' | 'wyk' | 'pattern';
const GROUPS: Record<Group, { label: string; types: SetupType[] }> = {
  struct: { label: 'Cấu trúc', types: ['choch', 'hl', 'bos'] },
  wyk: { label: 'Wyckoff', types: ['wyckoff'] },
  pattern: { label: 'Mẫu hình', types: ['double', 'triple', 'triangle', 'round', 'wedge'] },
};
const TIP = 'pointer-events-none invisible absolute z-40 w-80 max-w-[80vw] whitespace-normal rounded-lg border border-slate-700 bg-slate-800 p-3 text-left text-xs font-normal leading-relaxed text-slate-200 shadow-xl';

const chip = (on: boolean) => `px-3 py-1.5 rounded-lg border text-xs font-semibold ${on ? 'border-violet-500 bg-violet-500/15 text-violet-300' : 'border-slate-700 text-slate-300 hover:bg-slate-800'}`;

function SetupsView({ data, onTickerClick }: { data: StockIndicatorResult[]; onTickerClick: (t: string) => void }) {
  const [query, setQuery] = useState('');
  const [sector, setSector] = useState('');
  const [setup, setSetup] = useState<SetupType | Group | null>(null);
  const [open, setOpen] = useState<Group | null>(null);
  const [mine, setMine] = useState(false);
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
  const matched = all.filter(o => o.ticker.includes(query.trim().toUpperCase()) && (!sector || getSector(o.ticker) === sector));
  const followed = matched.filter(o => follow.includes(o.ticker));
  const base = mine ? followed : matched;
  const inFilter = (t: SetupType, f: SetupType | Group) => f in GROUPS ? GROUPS[f as Group].types.includes(t) : t === f;
  const countOf = (f: SetupType | Group) => base.filter(o => inFilter(o.type, f)).length;
  const bySetup = base.filter(o => !setup || inFilter(o.type, setup));
  const rows = bySetup.filter(o => !status || o.status === status).sort((a, b) => b.gainPct - a.gainPct);
  const id = (o: Opportunity) => o.ticker + o.type;
  const cur = rows.find(o => id(o) === selected) ?? rows[0];
  const followBtn = (t: string) => (
    <button onClick={e => { e.stopPropagation(); toggle(t); }} className={chip(follow.includes(t))}>{follow.includes(t) ? '● Đang theo dõi' : 'Theo dõi'}</button>
  );

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Tìm mã..." className="bg-slate-800 border border-slate-700 rounded-lg px-3 py-1.5 text-xs w-48" />
        <div className="inline-flex gap-1 rounded-lg border border-slate-700 p-0.5">
          {([[false, 'Tất cả', matched.length], [true, 'Dành cho bạn', followed.length]] as const).map(([v, label, n]) => (
            <button key={label} aria-pressed={mine === v} onClick={() => setMine(v)} title={v ? 'Các mã bạn đang theo dõi' : undefined}
              className={`flex items-center gap-2 rounded-md px-3 py-1 text-xs font-semibold ${mine === v ? 'bg-violet-500/15 text-violet-300' : 'text-slate-400 hover:text-slate-200'}`}>{label}<span className="tabular-nums opacity-70">{n}</span></button>
          ))}
        </div>
        <select value={sector} onChange={e => setSector(e.target.value)} aria-label="Lọc theo ngành" className="bg-slate-800 border border-slate-700 rounded-lg px-2 py-1.5 text-xs">
          <option value="">Tất cả ngành</option>
          {sectors.map(s => <option key={s}>{s}</option>)}
        </select>
      </div>

      <div className="flex flex-wrap items-center gap-2" onKeyDown={e => { if (e.key === 'Escape') setOpen(null); }}>
        <button onClick={() => setSetup(null)} className={`${chip(!setup)} flex items-center gap-2`}>Tất cả chiến lược <Count n={base.length} on={!setup} /></button>
        {(['base', 'ai'] as const).map(t => (
          <span key={t} className="relative group">
            <button onClick={() => setSetup(t)} aria-describedby={`tip-${t}`} className={`${chip(setup === t)} flex items-center gap-1.5`}><SetupIcon type={t} />{SETUPS[t]}<Count n={countOf(t)} on={setup === t} /></button>
            <span id={`tip-${t}`} role="tooltip" className={`${TIP} left-0 top-full mt-1 group-hover:visible group-focus-within:visible`}>{SETUP_INFO[t]}</span>
          </span>
        ))}
        {(Object.keys(GROUPS) as Group[]).map(g => {
          const { label, types } = GROUPS[g];
          const picked = types.find(t => t === setup); // đang lọc một mẫu cụ thể trong nhóm
          const on = setup === g || !!picked;
          return (
            <span key={g} className="relative inline-flex">
              <button onClick={() => { setSetup(g); setOpen(null); }} className={`${chip(on)} flex items-center gap-1.5 rounded-r-none`}>
                <SetupIcon type={types[0]} />{picked && types.length > 1 ? SETUPS[picked] : label}<Count n={countOf(picked ?? g)} on={on} />
              </button>
              <button onClick={() => setOpen(open === g ? null : g)} aria-expanded={open === g} aria-label={`Chọn trong nhóm ${label}`} className={`${chip(on || open === g)} -ml-px rounded-l-none px-2`}>
                <svg viewBox="0 0 12 12" aria-hidden="true" className={`w-3 h-3 ${open === g ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M2.5 4.5 6 8l3.5-3.5" /></svg>
              </button>
              {open === g && <>
                <span className="fixed inset-0 z-20" onClick={() => setOpen(null)} />
                <span className="absolute left-0 top-full z-30 mt-1 flex min-w-60 flex-col gap-0.5 rounded-xl border border-slate-700 bg-slate-800 p-1.5 shadow-xl">
                  {types.map(t => (
                    <span key={t} className="relative group">
                      <button onClick={() => { setSetup(t); setOpen(null); }} aria-describedby={`tip-${t}`} className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-semibold ${setup === t ? 'bg-violet-500/15 text-violet-300' : 'text-slate-200 hover:bg-slate-700/60'}`}>
                        <SetupIcon type={t} /><span className="mr-auto">{SETUPS[t]}</span><Count n={countOf(t)} on={setup === t} />
                      </button>
                      <span id={`tip-${t}`} role="tooltip" className={`${TIP} left-full top-0 ml-3 hidden sm:block group-hover:visible group-focus-within:visible`}>{SETUP_INFO[t]}</span>
                    </span>
                  ))}
                </span>
              </>}
            </span>
          );
        })}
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
              {['Mã CK', 'Chiến lược', 'Trạng thái', 'Giá hiện tại', 'Điểm kích hoạt', 'Lỗ/Lãi tiềm năng', 'Tỷ lệ R:R', 'Lợi nhuận còn lại', 'Theo dõi'].map(t => <th key={t} className="px-3 py-2 text-left">{t}</th>)}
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
            <div className="flex items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2 min-w-0">
                <button onClick={() => onTickerClick(cur.ticker)} title="Mở chi tiết mã" className="text-xl font-extrabold hover:underline">{cur.ticker} ↗</button>
                {cur.isNew && <span className="rounded bg-violet-500/20 px-1.5 py-0.5 text-xs font-bold text-violet-300">Mới</span>}
                <span className="text-sm text-slate-400">{getSector(cur.ticker)}</span>
              </div>
              {followBtn(cur.ticker)}
            </div>
            {all.some(o => o.ticker === cur.ticker && o.type !== cur.type) && (
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                Chiến lược khác của mã:
                {all.filter(o => o.ticker === cur.ticker && o.type !== cur.type).map(o => (
                  // bỏ lọc chiến lược/trạng thái để dòng được chọn chắc chắn hiện trong bảng
                  <button key={o.type} onClick={() => { setSetup(null); setStatus(null); setSelected(id(o)); }} className={`${chip(false)} flex items-center gap-1.5`}><SetupIcon type={o.type} />{SETUPS[o.type]}</button>
                ))}
              </div>
            )}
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
