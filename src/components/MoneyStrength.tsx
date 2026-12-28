import { useEffect, useMemo, useState } from 'react';
import { Search, X } from 'lucide-react';
import MarketPulse from '@/components/MarketPulse';
import { RrgChart, RsChart, type Line } from '@/components/StrengthCharts';
import { fetchStocksChunked } from '@/lib/fetchStocks';
import { dayOf, equalWeight, statusOf, strength, STATUS_COLOR, type Series } from '@/lib/rrg';
import { getSector } from '@/lib/sectors';
import type { StockIndicatorResult, Watchlist } from '@/types';
import { MASTER_ID } from '@/types';

interface Props { data: StockIndicatorResult[]; watchlists: Watchlist[]; onTickerClick: (t: string) => void }
type ListTab = 'all' | 'watchlist' | 'sector';

const PALETTE = ['#3fbf8f', '#ff8a4c', '#a675d6', '#5b7cfa', '#f472d0', '#e8c20c', '#22d3ee', '#f87171'];
const INDEX = 'VNINDEX';
const MY_LIST_KEY = 'vn_stock_strength_list'; // danh sách tự thêm ở Bảng dữ liệu

function loadMyList(): string[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(MY_LIST_KEY) ?? '[]');
    return Array.isArray(v) ? v.filter((t): t is string => typeof t === 'string') : [];
  } catch { return []; }
}
const card = 'bg-slate-800 border border-slate-700 rounded-xl';
const field = 'bg-slate-700 rounded-lg px-2 py-1.5 text-sm';
const tabClass = (on: boolean) => `px-3 py-1.5 rounded-md text-sm font-semibold ${on ? 'bg-slate-700 text-violet-300' : 'text-slate-400 hover:bg-slate-700'}`;

export default function MoneyStrength({ data, watchlists, onTickerClick }: Props) {
  const [listTab, setListTab] = useState<ListTab>('all');
  const [chart, setChart] = useState<'rrg' | 'rs'>('rrg');
  const [listId, setListId] = useState('');
  const [query, setQuery] = useState('');
  const [mine, setMine] = useState<string[]>(loadMyList);
  const [adding, setAdding] = useState('');
  const [benchInput, setBenchInput] = useState(INDEX);
  const [bench, setBench] = useState(INDEX);
  const [tail, setTail] = useState(20);
  const [picked, setPicked] = useState<string[] | null>(null); // null: chưa chọn, dùng mặc định
  const [index, setIndex] = useState<{ source: string; series: Series } | 'error' | null>(null);

  const [extra, setExtra] = useState<StockIndicatorResult[]>([]); // mã của watchlist không nằm trong cả rổ

  const list = watchlists.find(w => w.id === listId) ?? watchlists.find(w => w.id !== MASTER_ID && w.tickers.length) ?? watchlists[0];
  const have = new Set(data.map(d => d.ticker));
  const missing = [...new Set([...(list?.tickers ?? []), ...mine])].filter(t => !have.has(t)).join(',');
  const stamp = data.reduce((m, d) => Math.max(m, d.timestamp), 0);

  useEffect(() => {
    if (!missing) return;
    let alive = true;
    fetchStocksChunked(missing.split(',')).then(res => {
      if (alive) setExtra(prev => [...new Map([...prev, ...res.data].map(d => [d.ticker, d])).values()]);
    });
    return () => { alive = false; };
  }, [missing, stamp]);

  useEffect(() => {
    let alive = true;
    fetch('/api/index-history')
      .then(r => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then(j => { if (alive) setIndex(j); })
      .catch(() => { if (alive) setIndex('error'); });
    return () => { alive = false; };
  }, [stamp]);

  const { stocks, series } = useMemo(() => {
    const merged = [...new Map([...extra, ...data].map(d => [d.ticker, d])).values()];
    const stocks = merged.filter(d => !d.error && d.price > 0 && d.closes6m?.length && d.times6m?.length);
    const series = new Map(stocks.map(d => [d.ticker, d.closes6m!.map((close, i) => ({ day: dayOf(d.times6m![i]), close }))]));
    return { stocks, series };
  }, [data, extra]);

  const fallback = index === 'error';
  const benchSeries = useMemo<Series>(() => {
    if (bench !== INDEX) return series.get(bench) ?? [];
    if (index === 'error') return equalWeight([...series.values()]);
    return index?.series ?? [];
  }, [bench, series, index]);

  const all = useMemo(() => {
    const sectors = new Map<string, string[]>();
    for (const d of stocks) {
      const s = getSector(d.ticker);
      sectors.set(s, [...(sectors.get(s) ?? []), d.ticker]);
    }
    const stockRows = stocks.map(d => ({
      key: d.ticker, isSector: false, sector: getSector(d.ticker), value: d.price * d.volume,
      ...strength(series.get(d.ticker)!, benchSeries),
    }));
    const sectorRows = [...sectors].map(([name, members]) => ({
      key: name, isSector: true, sector: name, value: 0,
      ...strength(equalWeight(members.map(t => series.get(t)!)), benchSeries),
    })).sort((a, b) => a.key.localeCompare(b.key, 'vi'));
    return { stockRows: stockRows.sort((a, b) => a.key.localeCompare(b.key)), sectorRows };
  }, [stocks, series, benchSeries]);

  const q = query.trim().toUpperCase();
  const stockBy = new Map(all.stockRows.map(r => [r.key, r]));
  // Bảng dữ liệu giữ đúng thứ tự đã thêm; mã chưa có dữ liệu vẫn hiện để còn xóa được
  const rows = listTab === 'all'
    ? mine.map(t => stockBy.get(t) ?? { key: t, isSector: false, sector: getSector(t), rrg: [] })
    : (listTab === 'sector' ? all.sectorRows : all.stockRows)
      .filter(r => listTab !== 'watchlist' || list?.tickers.includes(r.key))
      .filter(r => r.key.toUpperCase().includes(q));

  const inList = all.stockRows.filter(r => list?.tickers.includes(r.key));
  const defaults = [...(inList.length ? inList : all.stockRows)].sort((a, b) => b.value - a.value).slice(0, 3).map(r => r.key);
  const selected = picked ?? defaults;
  const toggle = (key: string) => setPicked(selected.includes(key) ? selected.filter(k => k !== key) : [...selected, key].slice(-PALETTE.length));

  const byKey = new Map([...all.stockRows, ...all.sectorRows].map(r => [r.key, r]));
  const lines: Line[] = selected.flatMap((key, i) => {
    const r = byKey.get(key);
    return r ? [{ name: key, color: PALETTE[i % PALETTE.length], rrg: r.rrg.slice(-tail), rs: r.rs }] : [];
  });

  const sectorPct = useMemo(() => {
    const g = new Map<string, { v: number; w: number }>();
    for (const d of stocks) {
      const s = g.get(getSector(d.ticker)) ?? { v: 0, w: 0 };
      s.v += d.price * d.volume;
      s.w += d.price * d.volume * (d.changePct ?? 0);
      g.set(getSector(d.ticker), s);
    }
    return Array.from(g, ([name, s]) => ({ name, pct: s.v ? s.w / s.v : 0 }));
  }, [stocks]);

  if (!stocks.length) return <div className={`${card} p-3 text-slate-400`}>Đang chờ dữ liệu. Tải lại trang nếu chưa thấy gì.</div>;

  const saveMine = (next: string[]) => {
    setMine(next);
    try { localStorage.setItem(MY_LIST_KEY, JSON.stringify(next)); } catch { /* đầy bộ nhớ: chỉ giữ trong phiên */ }
  };
  const addMine = (e: React.FormEvent) => {
    e.preventDefault();
    const typed = [...new Set(adding.toUpperCase().split(/[\s,;]+/).filter(t => /^[A-Z0-9]{3,10}$/.test(t)))];
    if (!typed.length) return;
    saveMine([...mine, ...typed.filter(t => !mine.includes(t))]);
    // Chưa tự tích gì thì bỏ các đường mặc định, chỉ vẽ mã của danh sách
    const kept = (picked ?? mine).filter(k => !typed.includes(k));
    setPicked([...kept, ...typed].slice(-PALETTE.length));
    setAdding('');
  };
  const removeMine = (ticker: string) => {
    saveMine(mine.filter(t => t !== ticker));
    setPicked(selected.filter(k => k !== ticker));
  };

  const commitBench = () => {
    const v = benchInput.trim().toUpperCase();
    if (v === INDEX || series.has(v)) { setBench(v); setBenchInput(v); } else setBenchInput(bench);
  };

  return (
    <div className="grid gap-3 lg:grid-cols-[380px_minmax(0,1fr)] 2xl:grid-cols-[400px_minmax(0,1fr)_380px] items-start">
      <section className={`${card} p-3`}>
        <div className="flex gap-1 mb-2">
          {([['all', 'Bảng dữ liệu'], ['watchlist', 'Watchlist'], ['sector', 'Ngành']] as const).map(([id, text]) => (
            <button key={id} onClick={() => setListTab(id)} aria-pressed={listTab === id} className={tabClass(listTab === id)}>{text}</button>
          ))}
        </div>
        {listTab === 'all' ? (
          <form onSubmit={addMine} className="flex gap-2 mb-2">
            <input list="add-options" value={adding} onChange={e => setAdding(e.target.value)} aria-label="Thêm mã cổ phiếu"
              placeholder="Nhập tên mã cổ phiếu để thêm vào danh sách" className={`${field} flex-1 min-w-0`} />
            <datalist id="add-options">{[...series.keys()].filter(t => !mine.includes(t)).map(t => <option key={t} value={t} />)}</datalist>
            <button type="submit" aria-label="Thêm vào danh sách" className={field}><Search size={16} /></button>
          </form>
        ) : (
          <div className="flex gap-2 mb-2">
            {listTab === 'watchlist' && (
              <select aria-label="Watchlist" value={list?.id ?? ''} onChange={e => { setListId(e.target.value); setPicked(null); }} className={`${field} flex-1 min-w-0`}>
                {watchlists.map(w => <option key={w.id} value={w.id}>{w.name}</option>)}
              </select>
            )}
            <input value={query} onChange={e => setQuery(e.target.value)} aria-label="Tìm" placeholder={listTab === 'sector' ? 'Tên ngành' : 'Mã CK'} className={`${field} flex-1 min-w-0`} />
          </div>
        )}
        <div className="max-h-[640px] overflow-auto">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-slate-800 text-slate-300">
              <tr>
                <th className="w-8 py-2"><input type="checkbox" aria-label="Bỏ chọn tất cả" checked={selected.length > 0} onChange={() => setPicked(selected.length ? [] : null)} /></th>
                <th className="text-left">{listTab === 'sector' ? 'Ngành' : 'Mã CK'}</th>
                <th>Trạng thái</th>
                {listTab !== 'sector' && <th className="text-right pr-2">Ngành</th>}
                {listTab === 'all' && <th className="w-7"><span className="sr-only">Xóa</span></th>}
              </tr>
            </thead>
            <tbody>
              {rows.map(r => {
                const last = r.rrg[r.rrg.length - 1];
                const status = last && statusOf(last);
                return (
                  <tr key={r.key} className="border-t border-slate-700">
                    <td className="text-center py-2"><input type="checkbox" aria-label={`Vẽ ${r.key}`} checked={selected.includes(r.key)} onChange={() => toggle(r.key)} /></td>
                    <td className="font-semibold">
                      {r.isSector ? r.key : <button onClick={() => onTickerClick(r.key)} className="text-indigo-300 hover:underline">{r.key}</button>}
                    </td>
                    <td className="text-center">
                      {status ? <span className="px-1.5 py-0.5 rounded text-xs font-semibold text-white" style={{ background: STATUS_COLOR[status] }}>{status}</span> : <span className="text-slate-500">—</span>}
                    </td>
                    {listTab !== 'sector' && <td className="text-right pr-2 text-xs">{r.sector}</td>}
                    {listTab === 'all' && (
                      <td><button onClick={() => removeMine(r.key)} aria-label={`Xóa ${r.key}`} className="p-1 text-slate-500 hover:text-rose-400"><X size={14} /></button></td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
          {!rows.length && <p className="text-sm text-slate-400 p-3">{listTab === 'all' ? 'Danh sách đang trống. Nhập mã ở ô phía trên rồi bấm Enter.' : 'Không có mã nào khớp.'}</p>}
        </div>
      </section>

      <section className={`${card} p-3 min-w-0`}>
        <div className="flex flex-wrap items-center gap-3 mb-3">
          <div className="flex gap-1">
            <button onClick={() => setChart('rrg')} aria-pressed={chart === 'rrg'} className={tabClass(chart === 'rrg')}>Biểu đồ RRG</button>
            <button onClick={() => setChart('rs')} aria-pressed={chart === 'rs'} className={tabClass(chart === 'rs')}>Biểu đồ RS</button>
          </div>
          <label className="text-sm flex items-center gap-2">Tham chiếu
            <input list="bench-options" value={benchInput} onChange={e => setBenchInput(e.target.value)} onBlur={commitBench}
              onKeyDown={e => { if (e.key === 'Enter') commitBench(); }} className={`${field} w-28`} />
            <datalist id="bench-options">{[INDEX, ...series.keys()].map(t => <option key={t} value={t} />)}</datalist>
          </label>
          {chart === 'rrg' && (
            <label className="text-sm flex items-center gap-2">Khung hiển thị
              <input type="range" min={5} max={60} step={5} value={tail} onChange={e => setTail(Number(e.target.value))} />
              <span className="w-16">{tail} ngày</span>
            </label>
          )}
        </div>
        {bench === INDEX && fallback && <p role="status" className="text-xs text-amber-300 mb-2">Không lấy được VN-Index, đang so với bình quân đều của {series.size} mã đã tải.</p>}
        {!benchSeries.length ? <p className="text-sm text-slate-400">Đang tải VN-Index…</p>
          : chart === 'rrg' ? <RrgChart lines={lines} /> : <RsChart lines={lines} />}
      </section>

      <div className="lg:col-span-2 2xl:col-span-1 min-w-0">
        <MarketPulse data={stocks} sectors={sectorPct} onTickerClick={onTickerClick} />
      </div>
    </div>
  );
}
