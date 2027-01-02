"use client";

import { useState } from 'react';
import { Download, Save, RotateCcw, Pencil, Trash2, Move, Copy, Maximize, Info } from 'lucide-react';
import css from './StockFilter.module.css';
import { MAIN, KEYS, SECTIONS, tabOf, type Main } from './stockFilterCatalog';
import StockFilterTable, { TABS, columnsOf, type Tab, type Names } from './StockFilterTable';
import { useJson } from '@/components/dashboard/useJson';
import { EXTRA, FIN_IDS, meta, value, relativeStrength, useFinancials } from './stockFilterMetrics';
import SidePanel from '@/components/chart/SidePanel';
import { type FieldKey } from '@/lib/screener';
import { getSector } from '@/lib/sectors';
import type { UseWatchlistsReturn } from '@/hooks/useWatchlists';
import type { StockIndicatorResult as Stock } from '@/types';

type Rule = { op: '>' | '<'; v: string };
type Filter = { q: string; list: string; sector: string; fields: string[]; rules: Partial<Record<string, Rule>> };

const EMPTY: Filter = { q: '', list: '', sector: '', fields: ['marketCapB', 'pe', 'eps', 'price', 'volume', 'avgVolume20dK', 'rsi'], rules: {} };
const preset = (rules: Filter['rules']): Filter => ({ ...EMPTY, rules, fields: Object.keys(rules) as string[] });
const gt = (v: number): Rule => ({ op: '>', v: String(v) });
const lt = (v: number): Rule => ({ op: '<', v: String(v) });
const PRESETS: [string, string, Filter][] = [
  ['Mặc định', 'Toàn bộ cổ phiếu, chưa đặt điều kiện.', EMPTY],
  ['Bậc thầy xu hướng', 'Tăng trong 1, 3, 6 tháng và cách đỉnh 6 tháng dưới 15%.', preset({ change1m: gt(0), change3m: gt(10), change6m: gt(15), distFromHigh: gt(-15) })],
  ['Nền phẳng + thắt chặt', 'Gần đỉnh, giá 1 tuần đi ngang, khối lượng cạn dần.', preset({ distFromHigh: gt(-10), change1w: lt(3), relVolume: lt(0.8) })],
  ['Đột biến khối lượng', 'Khối lượng trên 2 lần trung bình, giá tăng.', preset({ relVolume: gt(2), changePct: gt(1) })],
  ['Quá bán', 'RSI và MFI ở vùng thấp.', preset({ rsi: lt(35), mfi: lt(30) })],
];
const KEY = 'vn_stock_filters';
const load = (): Record<string, Filter> => { try { return JSON.parse(localStorage.getItem(KEY) ?? '{}'); } catch { return {}; } };
const box = css.box;
const btn = css.btn;

export default function StockFilter({ data, wl, onFundamental }: { data: Stock[]; wl: UseWatchlistsReturn; onFundamental: (t: string) => void }) {
  const [f, setF] = useState<Filter>(EMPTY);
  const { data: info } = useJson<Names>('/api/company-names');
  const [saved, setSaved] = useState(load);
  const [draft, setDraft] = useState<string[] | null>(null);
  const [main, setMain] = useState<Main>(MAIN[0]);
  const [drag, setDrag] = useState<string | null>(null);
  const [full, setFull] = useState(false);
  const [tab, setTab] = useState<Tab>(TABS[0]);
  const [floor, setFloor] = useState('');
  const [picked, setPicked] = useState('');

  const fields = [...(draft ?? []), ...f.fields];
  const { fin, loaded } = useFinancials(data.map(s => s.ticker), tab === 'Cơ bản' || tab === 'System' || fields.some(k => FIN_IDS.has(k)));
  const ctx = { fin, rs: relativeStrength(data) };
  const match = (x: Filter) => {
    const members = wl.watchlists.find(w => w.id === x.list)?.tickers;
    return data.filter(s => !s.error && s.price > 0
      && s.ticker.includes(x.q.trim().toUpperCase())
      && (!members || members.includes(s.ticker))
      && (!x.sector || getSector(s.ticker) === x.sector)
      && x.fields.every(k => {
        const r = x.rules[k];
        if (!r || r.v === '') return true;
        const v = value(s, k, ctx);
        return v != null && (r.op === '>' ? v > Number(r.v) : v < Number(r.v));
      }));
  };
  const rows = match(f).filter(x => !floor || info?.floors[x.ticker] === floor);
  const columns = columnsOf(tab, f.fields, info ?? null, ctx);
  const selected = picked || rows[0]?.ticker;
  const sectors = [...new Set(data.map(s => getSector(s.ticker)))].sort();
  const setRule = (k: string, r: Partial<Rule>) => setF({ ...f, rules: { ...f.rules, [k]: { op: '>', v: '', ...f.rules[k], ...r } } });
  const toggle = (k: string) => setDraft(d => d && (d.includes(k) ? d.filter(x => x !== k) : [...d, k]));
  const dropOn = (k: string) => setDraft(d => {
    if (!d || !drag) return d;
    const next = d.filter(x => x !== drag);
    next.splice(d.indexOf(k), 0, drag);
    return next;
  });
  const check = (label: string, key: string, text = label) => {
    const k = KEYS[key] ?? (key in EXTRA ? key : undefined);
    const fixed = label === 'Ngành';
    return <input type="checkbox" aria-label={text} title={k || fixed ? text : 'Chưa có dữ liệu'} disabled={!k} checked={fixed || (!!k && !!draft?.includes(k))} onChange={() => k && toggle(k)} />;
  };
  const save = (next: Record<string, Filter>) => { setSaved(next); try { localStorage.setItem(KEY, JSON.stringify(next)); } catch {} };

  const exportCsv = () => {
    const lines = [['Mã', ...columns.map(c => c.label)],
      ...rows.map(s => [s.ticker, ...columns.map(c => c.get?.(s) ?? '')])];
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['\ufeff' + lines.map(l => l.map(c => `"${c}"`).join(',')).join('\n')], { type: 'text/csv' }));
    a.download = 'bo-loc-co-phieu.csv';
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <div className={`${css.root} flex flex-col gap-2 xl:min-h-0 xl:flex-1 xl:flex-row`}>
      <div className={`${css.panel} min-w-0 flex-1 space-y-3 xl:min-h-0 xl:overflow-y-auto ${full ? 'fixed inset-0 z-50 overflow-auto' : ''}`}>
        <div className="flex flex-wrap gap-2">
          {PRESETS.map(([name, desc, p]) => {
            const hit = match(p);
            const perf = hit.reduce((t, s) => t + (s.change1m ?? 0), 0) / (hit.length || 1);
            return (
              <button key={name} title={`${desc}\n% là mức thay đổi 1 tháng trung bình của ${hit.length} mã đang khớp (không phải backtest).`} onClick={() => setF(p)} className={css.chip} data-on={f === p}>
                {name} <Info size={13} /><span className={perf < 0 ? 'text-rose-400' : 'text-emerald-400'}>{perf > 0 && '+'}{perf.toFixed(2)}%</span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap gap-2">
          <select aria-label="Bộ lọc đã lưu" value="" onChange={e => setF(saved[e.target.value])} className={box}>
            <option value="" disabled>Bộ lọc đã lưu</option>
            {Object.keys(saved).map(n => <option key={n}>{n}</option>)}
          </select>
          <button className={btn} onClick={() => save({ ...saved, [`Bộ lọc ${new Date().toLocaleString('vi-VN')}`]: f })}><Save size={13} /> Lưu</button>
          <button className={btn} onClick={() => { const n = prompt('Tên bản sao', 'Bản sao'); if (n) save({ ...saved, [n]: f }); }}><Copy size={13} /> Tạo bản sao</button>
          <button className={btn} onClick={() => setDraft(f.fields)}><Pencil size={13} /> Tùy chỉnh tiêu chí</button>
          <button className={btn} onClick={() => setF({ ...f, q: '', list: '', sector: '', rules: {} })} onClickCapture={() => setFloor('')}><RotateCcw size={13} /> Reset giá trị</button>
        </div>

        {draft && (
          <div className={css.overlay} onClick={e => e.target === e.currentTarget && setDraft(null)}>
            <div role="dialog" aria-modal="true" aria-label="Tùy chỉnh tiêu chí" className={css.modal}>
              <div className="flex flex-wrap gap-0.5">{MAIN.map(m => <button key={m} className={css.tab} data-on={m === main} onClick={() => setMain(m)}>{m}</button>)}</div>
              <div className="flex max-h-24 flex-wrap content-start gap-1.5 overflow-auto">
                {draft.filter(k => tabOf(k) === main).map(k => (
                  <div key={k} draggable onDragStart={() => setDrag(k)} onDragOver={e => e.preventDefault()} onDrop={() => dropOn(k)} className={css.selected}>
                    <Move size={13} /><span className="flex-1">{meta(k).label}</span><button aria-label="Xoá" onClick={() => toggle(k)}><Trash2 size={13} /></button>
                  </div>
                ))}
              </div>
              <div className="flex items-center justify-between border-t border-slate-700 pt-3">
                <b>Thêm điều kiện vào bộ lọc</b>
                <button className="rounded-full bg-rose-400/80 px-4 py-2" onClick={() => setDraft(draft.filter(k => tabOf(k) !== main))}>Bỏ chọn tất cả</button>
              </div>
              <div className="min-h-0 flex-1 space-y-3 overflow-auto">
                {SECTIONS[main].map(([title, items]) => (
                  <div key={title}>
                    <b>{title}</b>
                    <div className={css.section}>
                      {items.split(',').map(label => main === 'Cơ bản' ? (
                        <div key={label} className="flex items-end justify-end gap-2">
                          <span>{label}</span>
                          {['Quý', 'Năm', 'TTM', ...(title === 'Định giá' ? ['Ngày'] : [])].map(p => (
                            <span key={p} className="flex w-7 flex-col items-center gap-1">{p}{check(label, `${label}|${p}`, `${label} ${p}`)}</span>
                          ))}
                        </div>
                      ) : (
                        <label key={label} className={`flex justify-end gap-2 ${KEYS[label] || label in EXTRA || label === 'Ngành' ? '' : 'opacity-40'}`}>{label}{check(label, label)}</label>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
              <div className="flex justify-end gap-2">
                <button className="rounded-full bg-slate-600 px-7 py-2" onClick={() => setDraft(null)}>Huỷ</button>
                <button className="rounded-full bg-purple-700 px-7 py-2" onClick={() => { setF({ ...f, fields: draft }); setDraft(null); }}>Lưu</button>
              </div>
            </div>
          </div>
        )}

        {MAIN.map(m => (
          <details key={m} open className={css.group}>
            <summary className="cursor-pointer text-sm font-bold">{m} <span className="rounded bg-slate-600 px-1.5 text-xs">{f.fields.filter(k => tabOf(k) === m).length + (m === MAIN[0] ? 4 : 0)}</span></summary>
            <div className="mt-2 grid grid-cols-2 gap-3 md:grid-cols-5">
          {m === MAIN[0] && <>
          <label className="text-xs">Mã CK<input value={f.q} onChange={e => setF({ ...f, q: e.target.value })} className={`${box} block w-full`} /></label>
          <label className="text-xs">Watchlist<select value={f.list} onChange={e => setF({ ...f, list: e.target.value })} className={`${box} block w-full`}>
            <option value="">Tất cả cổ phiếu</option>{wl.watchlists.map(w => <option key={w.id} value={w.id}>{w.name}</option>)}
          </select></label>
          <label className="text-xs">Ngành<select value={f.sector} onChange={e => setF({ ...f, sector: e.target.value })} className={`${box} block w-full`}>
            <option value="">Tất cả</option>{sectors.map(s => <option key={s}>{s}</option>)}
          </select></label>
            <label className="text-xs">Sàn<select value={floor} onChange={e => setFloor(e.target.value)} className={`${box} block w-full`}>
              <option value="">Tất cả</option>{['HOSE', 'HNX', 'UPCOM'].map(x => <option key={x}>{x}</option>)}
            </select></label>
          </>}
          {f.fields.filter(k => tabOf(k) === m).map(k => (
            <div key={k} className="text-xs">{meta(k).label}{meta(k).unit && ` (${meta(k).unit})`}
              <div className="flex gap-1">
                <select aria-label="Phép so sánh" value={f.rules[k]?.op ?? '>'} onChange={e => setRule(k, { op: e.target.value as Rule['op'] })} className={box}><option value=">">Lớn hơn</option><option value="<">Nhỏ hơn</option></select>
                <input type="number" aria-label={meta(k).label} value={f.rules[k]?.v ?? ''} onChange={e => setRule(k, { v: e.target.value })} className={`${box} w-full min-w-0`} />
              </div>
            </div>
          ))}
            </div>
          </details>
        ))}

        <div className="flex items-center justify-between">
          <b>Kết quả lọc: {rows.length} mã{(tab === 'Cơ bản' || tab === 'System' || f.fields.some(k => FIN_IDS.has(k))) && <small className="ml-2 font-normal text-slate-400">BCTC đã tải {loaded}/{data.length} mã</small>}</b>
          <div className="flex gap-2"><button onClick={exportCsv} className={`${btn} !border-emerald-600 !bg-emerald-700`}><Download size={13} /> Xuất File Excel</button><button aria-label="Toàn màn hình" className={btn} onClick={() => setFull(!full)}><Maximize size={14} /></button></div>
        </div>
        <div>
          <div className="flex flex-wrap bg-slate-800">
            {TABS.map(t => <button key={t} onClick={() => setTab(t)} className={css.tab} data-on={tab === t}>{t}</button>)}
          </div>
          <StockFilterTable key={tab} rows={rows} columns={columns} wl={wl} selected={selected} onPick={setPicked} />
        </div>
      </div>
      {selected && (
        <div className="h-[85vh] w-full min-w-0 shrink-0 overflow-hidden xl:h-full xl:w-[400px] [&>aside]:h-full [&>aside]:w-full">
          <SidePanel symbol={selected} data={data} wl={wl} onOpen={setPicked} onInfo={() => {}} onFundamental={onFundamental} />
        </div>
      )}
    </div>
  );
}
