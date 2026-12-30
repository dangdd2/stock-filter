'use client';
import { useEffect, useRef, useState } from 'react';
import { CandlestickSeries, createChart, HistogramSeries, LineSeries, type UTCTimestamp } from 'lightweight-charts';
import { Bar, BarChart, Cell, ResponsiveContainer, XAxis, YAxis } from 'recharts';
import type { StockChartData } from '@/lib/stockApi';
import { records, useSource } from './FundamentalExtras';

const RANGES = { '1d': 0, '1m': 22, '3m': 66, '6m': 132, '1y': 252, '3y': 756, '5y': 1300 };
type Obj = Record<string, unknown>;
const n0 = (v: number | null) => (v == null ? '—' : v.toLocaleString('en-US', { maximumFractionDigits: 0 }));
const day = (ms: number) => new Date(ms).toLocaleDateString('en-GB', { timeZone: 'Asia/Ho_Chi_Minh' }).replaceAll('/', '-');
const tone = (v: number) => (v < 0 ? 'text-[#f0245a]' : 'text-[#22c55e]');

export function useBars(ticker: string) {
  const [state, set] = useState<{ ticker: string; bars: StockChartData[] }>({ ticker: '', bars: [] });
  useEffect(() => {
    let live = true;
    fetch(`/api/chart/${ticker}?range=5y`).then(r => r.json())
      .then(d => { if (live) set({ ticker, bars: Array.isArray(d) ? d : [] }); })
      .catch(() => { if (live) set({ ticker, bars: [] }); });
    return () => { live = false; };
  }, [ticker]);
  return state.ticker === ticker ? state.bars : [];
}
const msOf = (b: StockChartData) => (b.time > 1e12 ? b.time : b.time * 1000);

export function Side({ ticker, bars }: { ticker: string; bars: StockChartData[] }) {
  const box = useRef<HTMLDivElement>(null);
  const [range, setRange] = useState<keyof typeof RANGES>('1m');
  const p = useSource(ticker, 'profile').data as Obj | undefined;
  const [line, setLine] = useState(false);
  const [ma, setMa] = useState(false);
  const [star, setStar] = useState<string[]>(() => { try { return JSON.parse(localStorage.getItem('fa-star') ?? '[]'); } catch { return []; } });
  const intraday = useSource(ticker, 'intraday').data as { t?: number[]; o: number[]; h: number[]; l: number[]; c: number[]; v: number[] } | undefined;
  const toggleStar = () => {
    const next = star.includes(ticker) ? star.filter(t => t !== ticker) : [...star, ticker];
    setStar(next);
    try { localStorage.setItem('fa-star', JSON.stringify(next)); } catch { /* bị chặn lưu trữ: chỉ giữ trong phiên */ }
  };
  useEffect(() => {
    if (!box.current || !bars.length) return;
    const chart = createChart(box.current, { autoSize: true, layout: { background: { color: '#1a1b29' }, textColor: '#cbd5e1' }, grid: { vertLines: { color: '#2a2d3e' }, horzLines: { color: '#2a2d3e' } } });
    const candles = chart.addSeries(CandlestickSeries, { upColor: '#089981', downColor: '#f23645', borderVisible: false });
    const volume = chart.addSeries(HistogramSeries, { priceScaleId: '', priceFormat: { type: 'volume' } });
    volume.priceScale().applyOptions({ scaleMargins: { top: 0.75, bottom: 0 } });
    const time = (b: StockChartData) => Math.floor(msOf(b) / 1000) as UTCTimestamp;
    // 1d: nến phút của phiên gần nhất (VNDirect trả giá theo nghìn đồng)
    const t = intraday?.t ?? [];
    const dayOf = (x: number) => Math.floor((x + 25200) / 86400);
    const points = range === '1d'
      ? t.flatMap((x, i) => (dayOf(x) === dayOf(t[t.length - 1]) ? [{ time: (x + 25200) as UTCTimestamp, open: intraday!.o[i], high: intraday!.h[i], low: intraday!.l[i], close: intraday!.c[i], volume: intraday!.v[i] }] : []))
      : bars.map(b => ({ time: time(b), open: b.open / 1000, high: b.high / 1000, low: b.low / 1000, close: b.close / 1000, volume: b.volume }));
    candles.setData(points);
    if (line) {
      candles.applyOptions({ visible: false });
      chart.addSeries(LineSeries, { color: '#5b8cff' }).setData(points.map(p => ({ time: p.time, value: p.close })));
    }
    if (ma) chart.addSeries(LineSeries, { color: '#facc15', lineWidth: 1 }).setData(points.slice(19).map((p, i) => ({ time: p.time, value: points.slice(i, i + 20).reduce((s, q) => s + q.close, 0) / 20 })));
    volume.setData(points.map(p => ({ time: p.time, value: p.volume, color: p.close < p.open ? '#f2364566' : '#08998166' })));
    if (range === '1d') chart.timeScale().fitContent();
    else chart.timeScale().setVisibleLogicalRange({ from: bars.length - RANGES[range], to: bars.length });
    return () => chart.remove();
  }, [bars, range, line, ma, intraday]);
  const last = bars.at(-1), prev = bars.at(-2);
  const diff = last && prev ? last.close - prev.close : 0;
  const name = String(p?.viOrganName ?? p?.organName ?? ticker);
  const info: [string, unknown][] = [
    ['Mã', ticker], ['Tên công ty', name], ['Trang web', p?.website], ['Sàn niêm yết', p?.comGroupCode ?? p?.exchange],
    ['Địa chỉ trụ sở', p?.address], ['Vốn điều lệ', p?.charterCapital && `${n0(Number(p.charterCapital) / 1e9)} tỷ VNĐ`],
    ['Vốn hóa thị trường', p?.marketCap && `${n0(Number(p.marketCap) / 1e9)} tỷ VNĐ`], ['Số lượng cổ phiếu', p?.numberOfSharesMktCap && n0(Number(p.numberOfSharesMktCap))],
  ];
  return (
    <aside className="w-full shrink-0 space-y-2 lg:w-[460px]">
      <h2 className="text-lg font-bold">{name} ({ticker})</h2>
      {last && <p className={`text-lg font-bold ${tone(diff)}`}>{(last.close / 1000).toFixed(2)} ({(diff / 1000).toFixed(2)} / {prev ? ((diff / prev.close) * 100).toFixed(2) : 0}%)</p>}
      <div className="flex gap-2">
        {([['Nến / đường', '🕯', line, () => setLine(!line)], ['Đường MA20', 'ƒx', ma, () => setMa(!ma)], ['Đánh dấu sao', '★', star.includes(ticker), toggleStar]] as const).map(([name, icon, on, click]) => <button key={name} title={name} aria-label={name} aria-pressed={on} onClick={click} className={`rounded border border-[#4b5065] px-3 py-1 ${on ? 'text-[#a935ff]' : ''}`}>{icon}</button>)}
      </div>
      <div ref={box} className="h-72" />
      <div className="flex justify-between">{(Object.keys(RANGES) as (keyof typeof RANGES)[]).map(r => <button key={r} onClick={() => setRange(r)} className={`rounded px-4 py-1.5 text-sm font-bold ${r === range ? 'bg-[#a935ff]' : ''}`}>{r}</button>)}</div>
      <div className="max-h-80 overflow-y-auto border border-[#33374a] text-sm">
        <h3 className="bg-[#262a3b] p-2 font-bold">Thông tin chung</h3>
        {info.map(([k, v]) => <div key={k} className="grid grid-cols-[150px_1fr] px-3 py-1.5 odd:bg-[#222434]"><span>{k}</span><b>{String(v || '—')}</b></div>)}
      </div>
    </aside>
  );
}

const pick = (r: Obj, ...keys: string[]) => { const k = keys.find(k => typeof r[k] === 'number'); return k ? (r[k] as number) : null; };
const dateMs = (v: unknown) => {
  const s = String(v ?? ''), net = /\/Date\((\d+)/.exec(s), vn = /^(\d{2})\/(\d{2})\/(\d{4})/.exec(s);
  return net ? Number(net[1]) : Date.parse(vn ? `${vn[3]}-${vn[2]}-${vn[1]}` : s);
};

/** Bảng Nước ngoài / Tự doanh, biểu đồ mua ròng 20 phiên bên phải. */
export function Trading({ ticker, tab, bars }: { ticker: string; tab: 'foreign' | 'prop'; bars: StockChartData[] }) {
  const { data, error } = useSource(ticker, tab);
  const [page, setPage] = useState(0);
  if (error) return <p>{error}</p>;
  if (data === undefined) return <p>Đang tải…</p>;
  const price = new Map(bars.map((b, i) => [day(msOf(b)), { close: b.close, pct: i ? (b.close / bars[i - 1].close - 1) * 100 : 0 }]));
  const rows = records(data).map(r => {
    const ms = dateMs(r.Ngay ?? r.Date);
    const buy = pick(r, 'KLMua', 'KLcpMua'), sell = pick(r, 'KLBan', 'KlcpBan', 'KLcpBan');
    const bv = pick(r, 'GtMua', 'GTMua'), sv = pick(r, 'GtBan', 'GTBan');
    const k = (v: number | null) => (v == null ? null : v / 1000);
    return { date: Number.isNaN(ms) ? '—' : day(ms), buy, sell, bv: k(bv), sv: k(sv),
      net: buy != null && sell != null ? buy - sell : null, nv: bv != null && sv != null ? (bv - sv) / 1000 : null,
      room: pick(r, 'RoomConLai'), own: pick(r, 'DangSoHuu') };
  });
  if (!rows.length) return <p>Nguồn chưa có dữ liệu cho {ticker}.</p>;
  const foreign = tab === 'foreign', pages = Math.ceil(rows.length / 20), at = Math.min(page, pages - 1);
  const th = 'border border-[#33374a] p-2';
  return (
    <div className="flex flex-col gap-4 xl:flex-row">
      <div className="min-w-0 flex-1 overflow-x-auto">
        <table className="w-full text-center text-sm tabular-nums">
          <thead className="bg-[#262a3b]">
            <tr><th rowSpan={2} className={th}>Ngày</th><th rowSpan={2} className={th}>Giá</th><th colSpan={2} className={th}>Mua</th><th colSpan={2} className={th}>Bán</th><th rowSpan={2} className={th}>KLGD ròng</th><th rowSpan={2} className={th}>GTGD ròng (nghìn đồng)</th>
              {foreign && <><th rowSpan={2} className={th}>Room còn lại</th><th rowSpan={2} className={th}>Đang sở hữu</th></>}</tr>
            <tr>{[0, 1].flatMap(i => [<th key={`k${i}`} className={th}>Khối lượng</th>, <th key={`v${i}`} className={th}>Giá trị (nghìn đồng)</th>])}</tr>
          </thead>
          <tbody>{rows.slice(at * 20, at * 20 + 20).map((r, i) => {
            const q = price.get(r.date);
            return (
              <tr key={i} className="odd:bg-[#222434] hover:bg-[#38295c]">
                <td className="p-1.5">{r.date}</td>
                <td className={q ? tone(q.pct) : ''}>{q ? `${n0(q.close)}(${q.pct.toFixed(2)}%)` : '—'}</td>
                {[r.buy, r.bv, r.sell, r.sv, r.net, r.nv, ...(foreign ? [r.room] : [])].map((v, j) => <td key={j}>{n0(v)}</td>)}
                {foreign && <td>{r.own == null ? '—' : `${r.own}%`}</td>}
              </tr>
            );
          })}</tbody>
        </table>
        <nav className="mt-3 flex justify-center">{[['«', 0], ['‹', Math.max(at - 1, 0)], ...[...new Set([0, at - 1, at, at + 1, pages - 1])].filter(i => i >= 0 && i < pages).flatMap((i, n, all) => (n && i - all[n - 1] > 1 ? [['…', all[n - 1] + 1], [String(i + 1), i]] : [[String(i + 1), i]])), ['›', Math.min(at + 1, pages - 1)], ['»', pages - 1]].map(([t, to]) => <button key={t} onClick={() => setPage(Number(to))} className={`border border-[#33374a] px-3 py-1.5 ${t === String(at + 1) ? 'bg-[#a935ff]' : ''}`}>{t}</button>)}</nav>
      </div>
      <figure className="w-full shrink-0 border border-[#33374a] p-2 xl:w-80">
        <figcaption className="mb-2 text-sm">Biểu đồ {foreign ? 'GDNN' : 'GDTD'} mua ròng 20 phiên</figcaption>
        <ResponsiveContainer width="100%" height={310}>
          <BarChart data={rows.slice(0, 20).reverse().map(r => ({ date: r.date, v: r.nv == null ? 0 : r.nv / 1e6 }))} style={{ background: '#140c2c' }}>
            <XAxis dataKey="date" fontSize={11} />
            <YAxis orientation="right" fontSize={11} width={32} />
            <Bar dataKey="v">{rows.slice(0, 20).reverse().map((r, i) => <Cell key={i} fill={(r.nv ?? 0) < 0 ? '#f0245a' : '#22c55e'} />)}</Bar>
          </BarChart>
        </ResponsiveContainer>
      </figure>
    </div>
  );
}
