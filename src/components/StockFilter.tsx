"use client";

import { useState } from 'react';
import { Download, Save, RotateCcw, Pencil, X } from 'lucide-react';
import SidePanel from '@/components/chart/SidePanel';
import { FIELD_META, extractField, type FieldKey } from '@/lib/screener';
import { getSector } from '@/lib/sectors';
import type { UseWatchlistsReturn } from '@/hooks/useWatchlists';
import type { StockIndicatorResult as Stock } from '@/types';

type Rule = { op: '>' | '<'; v: string };
type Filter = { q: string; list: string; sector: string; fields: FieldKey[]; rules: Partial<Record<FieldKey, Rule>> };

const ALL_FIELDS = Object.keys(FIELD_META) as FieldKey[];
const GROUPS = [...new Set(ALL_FIELDS.map(k => FIELD_META[k].group))];
const EMPTY: Filter = { q: '', list: '', sector: '', fields: ['marketCapB', 'pe', 'eps', 'price', 'volume', 'avgVolume20dK', 'rsi'], rules: {} };
const preset = (rules: Filter['rules']): Filter => ({ ...EMPTY, rules, fields: Object.keys(rules) as FieldKey[] });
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
const show = (v: number | null, k: FieldKey) => v == null ? '--' : v.toLocaleString('en-US', { maximumFractionDigits: FIELD_META[k].decimals });
const box = 'rounded-lg border border-slate-700 bg-slate-800 px-2 py-1 text-xs';
const btn = `${box} flex items-center gap-1 hover:bg-slate-700`;

export default function StockFilter({ data, wl, onFundamental }: { data: Stock[]; wl: UseWatchlistsReturn; onFundamental: (t: string) => void }) {
  const [f, setF] = useState<Filter>(EMPTY);
  const [saved, setSaved] = useState(load);
  const [edit, setEdit] = useState(false);
  const [sort, setSort] = useState<{ k: FieldKey | 'ticker'; dir: 1 | -1 }>({ k: 'ticker', dir: 1 });
  const [tab, setTab] = useState('');
  const [picked, setPicked] = useState('');

  const match = (x: Filter) => {
    const members = wl.watchlists.find(w => w.id === x.list)?.tickers;
    return data.filter(s => !s.error && s.price > 0
      && s.ticker.includes(x.q.trim().toUpperCase())
      && (!members || members.includes(s.ticker))
      && (!x.sector || getSector(s.ticker) === x.sector)
      && x.fields.every(k => {
        const r = x.rules[k];
        if (!r || r.v === '') return true;
        const v = extractField(s, k);
        return v != null && (r.op === '>' ? v > Number(r.v) : v < Number(r.v));
      }));
  };
  const rows = match(f).sort((a, b) => sort.k === 'ticker'
    ? sort.dir * a.ticker.localeCompare(b.ticker)
    : sort.dir * ((extractField(a, sort.k) ?? -Infinity) - (extractField(b, sort.k) ?? -Infinity)));
  const columns = tab ? ALL_FIELDS.filter(k => FIELD_META[k].group === tab) : f.fields;
  const selected = picked || rows[0]?.ticker;
  const sectors = [...new Set(data.map(s => getSector(s.ticker)))].sort();
  const setRule = (k: FieldKey, r: Partial<Rule>) => setF({ ...f, rules: { ...f.rules, [k]: { op: '>', v: '', ...f.rules[k], ...r } } });
  const toggle = (k: FieldKey) => setF({ ...f, fields: f.fields.includes(k) ? f.fields.filter(x => x !== k) : [...f.fields, k] });
  const sortBy = (k: FieldKey | 'ticker') => setSort({ k, dir: sort.k === k && sort.dir === 1 ? -1 : 1 });
  const save = (next: Record<string, Filter>) => { setSaved(next); try { localStorage.setItem(KEY, JSON.stringify(next)); } catch {} };

  const exportCsv = () => {
    const lines = [['Mã', 'Ngành', ...columns.map(k => FIELD_META[k].label)],
      ...rows.map(s => [s.ticker, getSector(s.ticker), ...columns.map(k => extractField(s, k) ?? '')])];
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['\ufeff' + lines.map(l => l.map(c => `"${c}"`).join(',')).join('\n')], { type: 'text/csv' }));
    a.download = 'bo-loc-co-phieu.csv';
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <div className="flex flex-col gap-3 xl:flex-row">
      <div className="min-w-0 flex-1 space-y-3">
        <div className="flex flex-wrap gap-2">
          {PRESETS.map(([name, desc, p]) => {
            const hit = match(p);
            const perf = hit.reduce((t, s) => t + (s.change1m ?? 0), 0) / (hit.length || 1);
            return (
              <button key={name} title={`${desc}\n% là mức thay đổi 1 tháng trung bình của ${hit.length} mã đang khớp (không phải backtest).`} onClick={() => setF(p)} className={`${btn} !rounded-full !px-3 ${f === p ? '!border-purple-500' : ''}`}>
                {name} <span className={perf < 0 ? 'text-rose-400' : 'text-emerald-400'}>{perf > 0 && '+'}{perf.toFixed(2)}%</span>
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
          <button className={btn} onClick={() => setEdit(!edit)}><Pencil size={13} /> Tùy chỉnh tiêu chí</button>
          <button className={btn} onClick={() => setF({ ...f, q: '', list: '', sector: '', rules: {} })}><RotateCcw size={13} /> Reset giá trị</button>
        </div>

        {edit && (
          <div className="space-y-2 rounded-xl border border-purple-500/50 bg-slate-950 p-3 text-xs">
            <div className="flex justify-between"><b>Thêm điều kiện vào bộ lọc</b><button aria-label="Đóng" onClick={() => setEdit(false)}><X size={14} /></button></div>
            {GROUPS.map(g => (
              <fieldset key={g} className="rounded-lg border border-slate-700 p-2">
                <legend className="px-1 font-semibold">{g}</legend>
                <div className="grid grid-cols-2 gap-1 md:grid-cols-4">
                  {ALL_FIELDS.filter(k => FIELD_META[k].group === g).map(k => (
                    <label key={k} className="flex gap-1.5"><input type="checkbox" checked={f.fields.includes(k)} onChange={() => toggle(k)} />{FIELD_META[k].label}</label>
                  ))}
                </div>
              </fieldset>
            ))}
          </div>
        )}

        <div className="grid grid-cols-2 gap-3 rounded-xl border border-slate-700 p-3 md:grid-cols-4">
          <label className="text-xs">Mã CK<input value={f.q} onChange={e => setF({ ...f, q: e.target.value })} className={`${box} block w-full`} /></label>
          <label className="text-xs">Watchlist<select value={f.list} onChange={e => setF({ ...f, list: e.target.value })} className={`${box} block w-full`}>
            <option value="">Tất cả cổ phiếu</option>{wl.watchlists.map(w => <option key={w.id} value={w.id}>{w.name}</option>)}
          </select></label>
          <label className="text-xs">Ngành<select value={f.sector} onChange={e => setF({ ...f, sector: e.target.value })} className={`${box} block w-full`}>
            <option value="">Tất cả</option>{sectors.map(s => <option key={s}>{s}</option>)}
          </select></label>
          {f.fields.map(k => (
            <div key={k} className="text-xs">{FIELD_META[k].label}{FIELD_META[k].unit && ` (${FIELD_META[k].unit})`}
              <div className="flex gap-1">
                <select aria-label="Phép so sánh" value={f.rules[k]?.op ?? '>'} onChange={e => setRule(k, { op: e.target.value as Rule['op'] })} className={box}><option value=">">Lớn hơn</option><option value="<">Nhỏ hơn</option></select>
                <input type="number" aria-label={FIELD_META[k].label} value={f.rules[k]?.v ?? ''} onChange={e => setRule(k, { v: e.target.value })} className={`${box} w-full min-w-0`} />
              </div>
            </div>
          ))}
        </div>

        <div className="flex items-center justify-between">
          <b>Kết quả lọc: {rows.length} mã</b>
          <button onClick={exportCsv} className={`${btn} !border-emerald-600 !bg-emerald-700`}><Download size={13} /> Xuất File Excel (CSV)</button>
        </div>
        <div className="flex flex-wrap gap-1">
          {['', ...GROUPS].map(g => <button key={g} onClick={() => setTab(g)} className={`${btn} ${tab === g ? 'text-purple-400' : ''}`}>{g || 'Tiêu chí đã chọn'}</button>)}
        </div>
        <div className="max-h-[60vh] overflow-auto rounded-xl border border-slate-700">
          <table className="w-full whitespace-nowrap text-xs">
            <thead className="sticky top-0 bg-slate-800">
              <tr>
                <th className="cursor-pointer p-2" onClick={() => sortBy('ticker')}>Mã CK ↕</th><th className="p-2">Ngành</th>
                {columns.map(k => <th key={k} className="cursor-pointer p-2 text-right" onClick={() => sortBy(k)}>{FIELD_META[k].label} ↕</th>)}
              </tr>
            </thead>
            <tbody>
              {rows.map(s => (
                <tr key={s.ticker} onClick={() => setPicked(s.ticker)} className={`cursor-pointer border-t border-slate-800 hover:bg-slate-800 ${selected === s.ticker ? 'bg-slate-800' : ''}`}>
                  <td className="p-2 text-center font-bold text-purple-400">{s.ticker}</td><td className="p-2">{getSector(s.ticker)}</td>
                  {columns.map(k => {
                    const v = extractField(s, k);
                    return <td key={k} className={`p-2 text-right tabular-nums ${k.startsWith('change') && v ? (v > 0 ? 'text-emerald-400' : 'text-rose-400') : ''}`}>{show(v, k)}</td>;
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      {selected && (
        <aside className="flex h-[80vh] shrink-0 xl:sticky xl:top-2">
          <SidePanel symbol={selected} data={data} wl={wl} onOpen={setPicked} onInfo={() => {}} onFundamental={onFundamental} />
        </aside>
      )}
    </div>
  );
}
