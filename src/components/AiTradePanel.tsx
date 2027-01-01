"use client";

import { useFeed } from '@/lib/feed';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import MarketBar from '@/components/MarketBar';
import SetupChart from '@/components/SetupChart';
import { AI_RULES, findPositions, type Position } from '@/lib/aiTrades';
import { getSector } from '@/lib/sectors';
import type { StockChartData as Bar } from '@/lib/stockApi';
import type { StockIndicatorResult } from '@/types';

const KEY = 'opportunity-follow'; // dùng chung danh sách theo dõi với tab Thiết lập
const k = (v: number) => (v / 1000).toFixed(2);
const sign = (v: number) => `${v > 0 ? '+' : ''}${v.toFixed(1)}%`;
const tone = (v: number) => v < 0 ? 'text-rose-400' : 'text-emerald-400';
const day = (t: number) => new Date(t * 1000).toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', year: '2-digit' });
const field = 'bg-slate-800 border border-slate-700 rounded-lg px-3 py-1.5 text-xs';

function Chart({ p, bars }: { p: Position; bars: Bar[] }) {
  const at = (time: number) => bars.findIndex(b => day(b.time) === day(time));
  const marks = [
    ...p.buys.map((b, n) => ({ ...b, label: `${n ? 'Mua thêm' : 'Mua mới'} ${k(b.price)}`, color: '#a78bfa', dy: 16 })),
    ...(p.exit ? [{ ...p.exit, label: `Bán ${k(p.exit.price)}`, color: '#fb7185', dy: -10 }] : []),
  ];
  const first = at(p.buys[0].time);
  const from = Math.max(0, Math.min(bars.length - 80, first < 0 ? bars.length : first - 8));
  return (
    <SetupChart key={p.ticker} bars={bars} from={from} levels={[{ price: p.cost, color: '#ca8a04', title: 'Giá vốn' }]}>
      {({ x, y, width }) => <>
        <line x1="0" x2={width} y1={y(p.cost)} y2={y(p.cost)} stroke="#eab308" strokeDasharray="3 3" />
        {marks.map(m => {
          const j = at(m.time);
          return j < 0 ? null : <g key={m.label + m.time} fill={m.color}>
            <circle cx={x(j)} cy={y(m.price)} r="4" />
            <text x={x(j)} y={y(m.price) + m.dy} textAnchor="middle" fontWeight="bold">{m.label}</text>
          </g>;
        })}
      </>}
    </SetupChart>
  );
}

function Detail({ p }: { p: Position }) {
  const [res, setRes] = useState<{ ticker: string; bars?: Bar[] }>();
  const feed = useFeed();
  useEffect(() => {
    let live = true;
    fetch(`/api/chart/${p.ticker}?range=2y&source=${feed}`)
      .then(r => r.ok ? r.json() : Promise.reject())
      .then((bars: Bar[]) => { if (live) setRes({ ticker: p.ticker, bars }); })
      .catch(() => { if (live) setRes({ ticker: p.ticker }); });
    return () => { live = false; };
  }, [p.ticker, feed]);
  const current = res?.ticker === p.ticker ? res : undefined;
  const sessions = (p.exit?.i ?? p.item.closes6m!.length - 1) - p.buys[0].i;

  return (
    <>
      <div className="rounded-lg border border-slate-700 p-2">
        {current?.bars ? <>
          <Chart p={p} bars={current.bars} />
        </> : <p className="py-16 text-center text-sm text-slate-500">{current ? 'Không tải được biểu đồ. Chọn lại mã để thử lại.' : 'Đang tải biểu đồ...'}</p>}
      </div>
      <div className="rounded-lg border border-slate-700 p-3">
        <h3 className="font-bold text-sm">Lịch sử lệnh mua</h3>
        <p className="text-xs text-slate-400 mb-2">Mở {day(p.buys[0].time)}, {sessions} phiên, <span className={tone(p.pnl)}>{sign(p.pnl)}</span></p>
        <table className="w-full text-sm">
          <thead className="text-xs text-slate-500"><tr><th className="text-left">Lệnh</th><th className="text-left">Ngày</th><th className="text-right">Giá mua</th><th className="text-right">Lãi/lỗ</th></tr></thead>
          <tbody>{p.buys.map((b, n) => (
            <tr key={b.time} className="border-t border-slate-800">
              <td className="py-1.5">Mua #{n + 1}</td><td>{day(b.time)}</td><td className="text-right">{k(b.price)}</td>
              <td className={`text-right font-semibold ${tone(p.now - b.price)}`}>{sign((p.now / b.price - 1) * 100)}</td>
            </tr>
          ))}</tbody>
        </table>
        {p.exit && <p className="mt-2 text-sm text-rose-400">Đã bán {k(p.exit.price)} ngày {day(p.exit.time)}</p>}
      </div>
    </>
  );
}

export default function AiTradePanel({ data, onTickerClick, tabs }: { data: StockIndicatorResult[]; onTickerClick: (t: string) => void; tabs: ReactNode }) {
  const [query, setQuery] = useState('');
  const [sector, setSector] = useState('');
  const [sold, setSold] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [follow, setFollow] = useState<string[]>([]);

  // eslint-disable-next-line react-hooks/set-state-in-effect -- đọc localStorage sau khi mount
  useEffect(() => { try { setFollow(JSON.parse(localStorage.getItem(KEY) ?? '[]')); } catch {} }, []);
  const toggle = (t: string) => {
    const next = follow.includes(t) ? follow.filter(x => x !== t) : [...follow, t];
    setFollow(next);
    try { localStorage.setItem(KEY, JSON.stringify(next)); } catch {}
  };

  const all = useMemo(() => findPositions(data, sold), [data, sold]);
  const sectors = [...new Set(all.map(p => getSector(p.ticker)))].sort((a, b) => a.localeCompare(b, 'vi'));
  const lastTime = (p: Position) => (p.exit ?? p.buys[p.buys.length - 1]).time;
  const rows = all.filter(p => p.ticker.includes(query.trim().toUpperCase()) && (!sector || getSector(p.ticker) === sector))
    .sort((a, b) => lastTime(b) - lastTime(a));
  const id = (p: Position) => p.ticker + p.buys[0].time;
  const cur = rows.find(p => id(p) === selected) ?? rows[0];
  const followBtn = (t: string) => (
    <button onClick={e => { e.stopPropagation(); toggle(t); }} className={`${field} ${follow.includes(t) ? 'text-emerald-400' : 'text-violet-300'}`}>{follow.includes(t) ? '● Đang theo dõi' : 'Theo dõi'}</button>
  );

  return (
    <div className="space-y-3">
      <MarketBar data={data}>
        {tabs}
        <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Tìm mã..." className={`${field} w-32`} />
        <select value={sector} onChange={e => setSector(e.target.value)} aria-label="Lọc theo ngành" className={field}>
          <option value="">Tất cả ngành</option>
          {sectors.map(s => <option key={s}>{s}</option>)}
        </select>
        <select value={sold ? 'sold' : 'open'} onChange={e => setSold(e.target.value === 'sold')} aria-label="Trạng thái vị thế" className={field}>
          <option value="open">Đang nắm giữ</option>
          <option value="sold">Đã bán (20 phiên)</option>
        </select>
      </MarketBar>
      <div className="grid xl:grid-cols-[minmax(0,1fr)_minmax(420px,40%)] gap-3 items-start">
        <div className="overflow-x-auto rounded-xl border border-slate-700 min-w-0">
          <table className="w-full text-sm whitespace-nowrap">
            <thead className="text-xs text-slate-400"><tr>
              {['STT', 'Mã CK', 'Ngành', 'Giá vốn', sold ? 'Giá bán' : 'Hiện tại', 'Lãi/lỗ', 'Lệnh mua', sold ? 'Ngày bán' : 'Mua gần nhất', 'Theo dõi'].map(t => <th key={t} className="px-3 py-2 text-left">{t}</th>)}
            </tr></thead>
            <tbody>{rows.map((p, n) => (
              <tr key={id(p)} onClick={() => setSelected(id(p))} className={`border-t border-slate-800 cursor-pointer ${cur === p ? 'bg-violet-500/10' : 'hover:bg-slate-800/50'}`}>
                <td className="px-3 py-3 text-slate-500">{n + 1}</td>
                <td className="px-3 font-bold">{p.ticker}</td>
                <td className="px-3">{getSector(p.ticker)}</td>
                <td className="px-3 font-semibold text-amber-400">{k(p.cost)}</td>
                <td className="px-3 font-semibold">{k(p.now)}</td>
                <td className={`px-3 font-semibold ${tone(p.pnl)}`}>{sign(p.pnl)}</td>
                <td className="px-3">{p.buys.length}</td>
                <td className="px-3 text-slate-400">{day(lastTime(p))}</td>
                <td className="px-3">{followBtn(p.ticker)}</td>
              </tr>
            ))}</tbody>
          </table>
          {!rows.length && <p className="p-6 text-center text-sm text-slate-500">{data.length ? 'Không có vị thế nào khớp bộ lọc.' : 'Đang chờ dữ liệu cả rổ...'}</p>}
        </div>
        {cur && (
          <aside className="rounded-xl border border-slate-700 p-3 space-y-3">
            <div className="flex items-center justify-between">
              <button onClick={() => onTickerClick(cur.ticker)} className="text-lg font-bold hover:underline">{cur.ticker} ↗ <span className="text-sm font-normal text-slate-400">{getSector(cur.ticker)}</span></button>
              {followBtn(cur.ticker)}
            </div>
            <Detail p={cur} />
          </aside>
        )}
      </div>
      <p className="text-xs leading-relaxed text-slate-500">{AI_RULES} Tín hiệu trong phiên có thể thay đổi đến khi đóng cửa. Chưa tính phí, thuế. Không phải khuyến nghị đầu tư.</p>
    </div>
  );
}
