"use client";

import { useEffect, useState } from 'react';
import { Bell, ChartColumn, Info, NotebookPen, Pencil, Sparkles, Star } from 'lucide-react';
import { useAiAnalysis } from '@/hooks/useAiAnalysis';
import VolumeByPrice from '@/components/chart/VolumeByPrice';
import WatchlistTab from '@/components/chart/WatchlistTab';
import { tone } from '@/lib/treemap';
import type { UseWatchlistsReturn } from '@/hooks/useWatchlists';
import type { StockIndicatorResult } from '@/types';

type Level = { price: number; volume: number };
type Tick = { t: number; price: number; vol: number; side: 'M' | 'B' | '' };
type Board = {
  quote: null | { name: string; board: string; ceiling: number; floor: number; ref: number; shares: number; price: number; high: number; low: number; open: number; avg: number; volume: number; foreignBuy: number; foreignSell: number; bids: Level[]; asks: Level[] };
  ticks: Tick[] | null;
  intraday: { t: number; c: number; v: number }[] | null;
};
type News = { id: string; date: string; time: string; title: string; url: string };

const num = (v: number, d = 2) => v.toLocaleString('en-US', { maximumFractionDigits: d });
const px = (v: number) => (v ? (v >= 1000 ? v / 1000 : v).toFixed(2) : '—');
const clock = (t: number) => new Date(t * 1000).toLocaleTimeString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });
const TABS = ['Thông tin', 'Sổ lệnh', 'Cung cầu', 'Bài viết'] as const;
const RAIL = [['AI Chart', Sparkles], ['Thông tin', Info], ['Watchlist', Star], ['Ghi chú', NotebookPen]] as const;
// lệnh lớn: từ 30.000 cổ phiếu hoặc từ 1 tỷ đồng
const isBig = (t: Tick) => t.vol >= 30_000 || t.price * t.vol >= 1e9;
const GREEN = '#10b981', RED = '#f43f5e';

const Row = ({ k, children }: { k: string; children: React.ReactNode }) => (
  <p className="flex justify-between gap-2 border-b border-slate-700/60 py-1.5 text-sm"><span className="text-slate-400">{k}</span><b className="tabular-nums">{children}</b></p>
);
const Empty = ({ text }: { text: string }) => <p className="py-6 text-center text-sm text-slate-400">{text}</p>;

/** Đường trong khung 300x100; `base` là mức tham chiếu, trên màu xanh, dưới màu đỏ. */
function BaseLine({ values, base, vols }: { values: number[]; base: number; vols?: number[] }) {
  const span = Math.max(...values.map(v => Math.abs(v - base)), 1e-6);
  const x = (i: number) => (i / Math.max(1, values.length - 1)) * 300;
  const y = (v: number) => 50 - ((v - base) / span) * 46;
  const maxVol = Math.max(...(vols ?? []), 1);
  return (
    <svg viewBox="0 0 300 100" preserveAspectRatio="none" className="h-32 w-full rounded bg-slate-950">
      {vols?.map((v, i) => <rect key={i} x={x(i)} y={100 - (v / maxVol) * 35} width="1" height={(v / maxVol) * 35} fill="#f59e0b" />)}
      {values.slice(1).map((v, i) => <line key={i} x1={x(i)} y1={y(values[i])} x2={x(i + 1)} y2={y(v)} stroke={v >= base ? GREEN : RED} strokeWidth="1.5" vectorEffect="non-scaling-stroke" />)}
      <line x1="0" x2="300" y1="50" y2="50" stroke="#f59e0b" strokeDasharray="4 3" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

function SupplyDemand({ ticks }: { ticks: Tick[] }) {
  let buy = 0, sell = 0;
  const size = [0, 0, 0]; // nhỏ < 100 triệu, vừa < 1 tỷ, lớn
  const ratio: number[] = [];
  const mix: number[][] = [];
  const step = Math.max(1, Math.floor(ticks.length / 150));
  ticks.forEach((t, i) => {
    if (t.side === 'M') buy += t.vol; else if (t.side === 'B') sell += t.vol;
    const value = t.price * t.vol;
    size[value < 1e8 ? 0 : value < 1e9 ? 1 : 2] += t.vol;
    if (i % step && i !== ticks.length - 1) return;
    const total = size[0] + size[1] + size[2] || 1;
    mix.push(size.map(s => s / total));
    if (buy + sell) ratio.push(buy / (buy + sell) * 100);
  });
  const minutes = new Set(ticks.map(t => Math.floor(t.t / 60)));
  const lastMin = Math.floor(ticks[ticks.length - 1].t / 60);
  const speed = ticks.reduce((s, t) => s + t.vol, 0) / minutes.size;
  const x = (i: number) => (i / Math.max(1, mix.length - 1)) * 300;
  const band = (k: number) => {
    const low = mix.map(m => m.slice(0, k).reduce((a, b) => a + b, 0));
    return [...mix.map((m, i) => `${x(i)},${100 - (low[i] + m[k]) * 100}`), ...low.map((v, i) => `${x(i)},${100 - v * 100}`).reverse()].join(' ');
  };
  const colors = [GREEN, '#d97706', '#3b82f6'];
  return (
    <div className="space-y-2">
      <Row k="TĐKL trung bình">{num(speed, 0)} CP/phút</Row>
      <Row k="TĐKL phút cuối">{num(ticks.filter(t => Math.floor(t.t / 60) === lastMin).reduce((s, t) => s + t.vol, 0), 0)} CP/phút</Row>
      <h3 className="pt-1 text-center text-sm font-bold">Cung cầu trong ngày</h3>
      {ratio.length ? <BaseLine values={ratio} base={50} /> : <Empty text="Chưa có lệnh chủ động." />}
      <p className="text-center text-xs text-slate-400">Mua chủ động {num(buy / (buy + sell || 1) * 100)}%, bán {num(sell / (buy + sell || 1) * 100)}%</p>
      <h3 className="pt-1 text-center text-sm font-bold">Phân loại giao dịch</h3>
      <svg viewBox="0 0 300 100" preserveAspectRatio="none" className="h-40 w-full rounded">
        {colors.map((c, k) => <polygon key={c} points={band(k)} fill={c} />)}
      </svg>
      <p className="flex justify-center gap-3 text-xs">{['< 100 triệu', '100 triệu đến 1 tỷ', '≥ 1 tỷ'].map((l, k) => <span key={l} style={{ color: colors[k] }}>■ {l}</span>)}</p>
    </div>
  );
}

interface Props { symbol: string; data: StockIndicatorResult[]; wl: UseWatchlistsReturn; onOpen: (t: string) => void; onInfo: (v: { symbol: string; name: string; board: string }) => void; onFundamental: (t: string) => void }

export default function SidePanel({ symbol, data, wl, onOpen, onInfo, onFundamental }: Props) {
  const ai = useAiAnalysis();
  const [rail, setRail] = useState<(typeof RAIL)[number][0]>('Thông tin');
  const [tab, setTab] = useState<(typeof TABS)[number]>('Thông tin');
  const [sub, setSub] = useState<'all' | 'foreign'>('all');
  const [state, setState] = useState<{ symbol: string; board?: Board; news?: News[] | null }>({ symbol: '' });
  const [note, setNote] = useState<{ symbol: string; text: string }>({ symbol: '', text: '' });

  useEffect(() => {
    let alive = true;
    const patch = (p: { board?: Board; news?: News[] | null }) => {
      if (alive) setState(s => ({ ...(s.symbol === symbol ? s : {}), symbol, ...p }));
    };
    const load = () => fetch(`/api/board/${symbol}`).then(r => (r.ok ? r.json() : Promise.reject()))
      .then((board: Board) => patch({ board }))
      .catch(() => patch({ board: { quote: null, ticks: null, intraday: null } }));
    load();
    fetch(`/api/events/${symbol}`).then(r => (r.ok ? r.json() : Promise.reject()))
      .then((j: Record<string, News[]>) => patch({ news: Object.values(j).flat().sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time)).slice(0, 40) }))
      .catch(() => patch({ news: null }));
    const id = setInterval(() => { if (!document.hidden) load(); }, 15_000);
    return () => { alive = false; clearInterval(id); };
  }, [symbol]);

  const cur = state.symbol === symbol ? state : { board: undefined, news: undefined };
  const q = cur.board?.quote, ticks = cur.board?.ticks, bars = cur.board?.intraday;
  const info = data.find(d => d.ticker === symbol);
  // HSX là tên nguồn dùng cho sàn HOSE
  const board = q?.board === 'HSX' ? 'HOSE' : q?.board ?? '';
  const name = q?.name ?? '';
  useEffect(() => { onInfo({ symbol, name, board }); }, [symbol, name, board, onInfo]);
  const price = q?.price || info?.price || 0;
  const diff = q?.price && q.ref ? q.price - q.ref : info?.change ?? 0;
  const pct = q?.price && q.ref ? diff / q.ref * 100 : info?.changePct ?? 0;
  const color = (v: number) => (!q?.ref || !v ? undefined : v >= q.ceiling ? '#d946ef' : v <= q.floor ? '#22d3ee' : v > q.ref ? GREEN : v < q.ref ? RED : '#f59e0b');
  const maxBook = Math.max(1, ...[...(q?.bids ?? []), ...(q?.asks ?? [])].map(l => l.volume));
  const sum = (side: string) => (ticks ?? []).filter(t => t.side === side).reduce((s, t) => s + t.vol, 0);
  const wait = cur.board ? 'Không lấy được dữ liệu từ nguồn.' : 'Đang tải...';
  const noteText = note.symbol === symbol ? note.text : (() => { try { return localStorage.getItem(`note:${symbol}`) ?? ''; } catch { return ''; } })();

  return (
    <aside className="flex h-[80dvh] min-h-0 overflow-hidden rounded-lg bg-[var(--chart-bg)] lg:h-full">
      <div className="flex min-w-0 flex-1 flex-col p-3">
        {rail !== 'Watchlist' && <div className="flex justify-between gap-2">
          <div className="min-w-0">
            <button onClick={() => onFundamental(symbol)} title={`Phân tích cơ bản ${symbol}`} className="block max-w-full truncate text-left text-lg font-bold hover:text-violet-400 hover:underline">{q?.name || symbol}</button>
            <div className="flex items-center gap-3 font-bold text-violet-400">
              <button onClick={() => onFundamental(symbol)} title={`Phân tích cơ bản ${symbol}`} className="hover:underline">{board ? `${board}: ` : ''}{symbol}</button>
              <button onClick={() => setRail('Ghi chú')} title={`Ghi chú ${symbol}`} aria-label={`Ghi chú ${symbol}`} className="text-slate-400 hover:text-violet-400"><Pencil size={17} /></button>
              <button onClick={() => onFundamental(symbol)} title={`Phân tích cơ bản ${symbol}`} aria-label={`Phân tích cơ bản ${symbol}`} className="text-slate-400 hover:text-violet-400"><ChartColumn size={18} /></button>
            </div>
          </div>
          <p className="shrink-0 text-right text-lg font-bold tabular-nums" style={{ color: tone(pct) }}>{px(price)}<span className="block text-xs">{diff > 0 ? '+' : ''}{num(price >= 1000 ? diff / 1000 : diff)} ({num(pct)}%)</span></p>
        </div>}

        {rail === 'Thông tin' && <div className="my-2 grid grid-cols-4 gap-1">
          {TABS.map(t => <button key={t} onClick={() => setTab(t)} className={`rounded py-2 text-sm font-bold ${tab === t ? 'bg-[var(--chart-active)] text-violet-400' : 'bg-[var(--chart-raise)]'}`}>{t}</button>)}
        </div>}

        <div className="min-h-0 flex-1 overflow-y-auto pr-1">
          {rail === 'AI Chart' && <div className="space-y-3 pb-16">
            <button disabled={!info || ai.aiLoading} onClick={() => info && ai.runAnalysis(info)} className="w-full rounded-lg bg-gradient-to-r from-violet-600 to-fuchsia-600 py-2 text-sm font-bold text-white disabled:opacity-50">
              {ai.aiTicker === symbol ? (ai.aiLoading ? 'Đang phân tích...' : 'Đóng phân tích') : `AI phân tích ${symbol}`}
            </button>
            {!info && <Empty text="Chưa có dữ liệu chỉ báo cho mã này." />}
            {ai.aiTicker === symbol && (ai.aiError ? <Empty text={ai.aiError} /> : <p className="whitespace-pre-wrap text-sm leading-relaxed">{ai.aiContent.replace(/\*\*|^#+ /gm, '')}</p>)}
          </div>}
          {rail === 'Watchlist' && <WatchlistTab wl={wl} data={data} symbol={symbol} onOpen={onOpen} />}
          {rail === 'Ghi chú' && <textarea value={noteText} aria-label={`Ghi chú ${symbol}`} placeholder={`Ghi chú cho ${symbol}, lưu trên trình duyệt này`}
            onChange={e => { setNote({ symbol, text: e.target.value }); try { localStorage.setItem(`note:${symbol}`, e.target.value); } catch { /* bộ nhớ bị chặn */ } }}
            className="mt-3 h-64 w-full rounded-lg bg-slate-900 p-2 text-sm" />}

          {rail === 'Thông tin' && tab === 'Thông tin' && <>
            {bars?.length ? <>
              <BaseLine values={bars.map(b => b.c)} base={q?.ref ? q.ref / 1000 : bars[0].c} vols={bars.map(b => b.v)} />
              <p className="flex justify-between text-[11px] text-slate-500"><span>{clock(bars[0].t).slice(0, 5)}</span><span>{clock(bars[bars.length - 1].t).slice(0, 5)}</span></p>
            </> : <Empty text={wait} />}
            <div className="my-2 grid grid-cols-2 gap-1">
              {([['all', 'Tổng quan'], ['foreign', 'Nước ngoài']] as const).map(([id, l]) => <button key={id} onClick={() => setSub(id)} className={`rounded py-1.5 text-xs font-bold ${sub === id ? 'bg-slate-700 text-violet-300' : 'bg-slate-900/50'}`}>{l}</button>)}
            </div>
            {!q ? <Empty text={wait} /> : sub === 'foreign' ? <>
              <Row k="NN mua">{num(q.foreignBuy, 0)} CP</Row>
              <Row k="NN bán">{num(q.foreignSell, 0)} CP</Row>
              <Row k="Mua ròng"><span style={{ color: tone(q.foreignBuy - q.foreignSell) }}>{num(q.foreignBuy - q.foreignSell, 0)} CP</span></Row>
            </> : <>
              <h3 className="mt-1 font-bold">Giao dịch</h3>
              <Row k="Trần - Sàn - TC"><span className="text-fuchsia-400">{px(q.ceiling)}</span> - <span className="text-cyan-400">{px(q.floor)}</span> - <span className="text-amber-400">{px(q.ref)}</span></Row>
              <Row k="Mở - Cao - Thấp">{[q.open, q.high, q.low].map((v, i) => <span key={i} style={{ color: color(v) }}>{i ? ' - ' : ''}{px(v)}</span>)}</Row>
              <Row k="Giá trung bình">{px(q.avg)}</Row>
              <Row k="Khối lượng">{num(q.volume, 0)} CP</Row>
              <Row k="Tổng GTGD (ước tính)">{num(q.volume * (q.avg || q.price) / 1e9)} tỷ</Row>
              <h3 className="mt-3 font-bold">Hồ sơ và chỉ số</h3>
              <Row k="Số lượng cổ phiếu">{q.shares ? num(q.shares, 0) : '—'}</Row>
              <Row k="Vốn hóa">{q.shares && price ? `${num(q.shares * price / 1e9, 0)} tỷ` : '—'}</Row>
              <Row k="EPS">{info?.eps != null ? num(info.eps, 0) : '—'}</Row>
              <Row k="P/E">{info?.pe != null ? num(info.pe) : '—'}</Row>
              <Row k="RSI (14)">{info?.rsi != null ? num(info.rsi) : '—'}</Row>
            </>}
          </>}

          {rail === 'Thông tin' && tab === 'Sổ lệnh' && <>
            {!q ? <Empty text={wait} /> : <>
              <p className="grid grid-cols-2 text-center text-sm font-bold"><span>Đặt mua</span><span>Đặt bán</span></p>
              {[0, 1, 2].map(i => (
                <div key={i} className="grid grid-cols-2 gap-1 py-0.5 text-sm tabular-nums">
                  {[q.bids[i], q.asks[i]].map((l, side) => (
                    <div key={side} className={`relative flex justify-between px-1 py-1 ${side ? 'flex-row-reverse' : ''}`}>
                      <span className="absolute inset-y-0 rounded" style={{ [side ? 'left' : 'right']: 0, width: `${(l?.volume ?? 0) / maxBook * 100}%`, background: `${color(l?.price ?? 0) ?? '#64748b'}40` }} />
                      <span className="relative">{l ? num(l.volume, 0) : '—'}</span><b className="relative" style={{ color: color(l?.price ?? 0) }}>{px(l?.price ?? 0)}</b>
                    </div>
                  ))}
                </div>
              ))}
            </>}
            {!ticks?.length ? <Empty text={ticks ? 'Phiên này chưa có lệnh khớp.' : wait} /> : <>
              <table className="mt-2 w-full text-right text-sm tabular-nums">
                <thead><tr className="text-slate-400"><th className="text-left">Khớp</th><th>Giá</th><th>+/-</th><th>KL</th><th>M/B</th></tr></thead>
                <tbody>{ticks.slice(-100).reverse().map((t, i) => (
                  <tr key={i} className={isBig(t) ? 'bg-amber-500/10 font-bold' : 'odd:bg-slate-900/40'}>
                    <td className="py-1 text-left">{clock(t.t)}</td><td style={{ color: color(t.price) }}>{px(t.price)}</td>
                    <td style={{ color: color(t.price) }}>{q?.ref ? ((t.price - q.ref) / 1000).toFixed(2) : '—'}</td>
                    <td>{isBig(t) && <Bell size={13} role="img" aria-label="Lệnh lớn" className="mr-1 inline fill-amber-400 text-amber-400" />}{num(t.vol, 0)}</td><td style={{ color: t.side === 'M' ? GREEN : RED }}>{t.side}</td>
                  </tr>
                ))}</tbody>
              </table>
            </>}
          </>}

          {rail === 'Thông tin' && tab === 'Cung cầu' && (ticks?.length
            ? <div className="space-y-3 pb-14"><SupplyDemand ticks={ticks} /><VolumeByPrice key={symbol} ticks={ticks} color={color} /></div>
            : <Empty text={ticks ? 'Phiên này chưa có lệnh khớp.' : wait} />)}

          {rail === 'Thông tin' && tab === 'Bài viết' && (cur.news?.length ? cur.news.map(n => (
            <a key={n.id} href={n.url} target="_blank" rel="noreferrer" className="block border-b border-slate-700 py-2 text-sm text-violet-300 hover:underline">
              {n.title}<span className="block text-xs text-slate-400">{n.date.split('-').reverse().join('/')} {n.time}</span>
            </a>
          )) : <Empty text={cur.news === undefined ? 'Đang tải...' : cur.news ? 'Chưa có bài viết.' : 'Không lấy được bài viết.'} />)}
        </div>
        {rail === 'Thông tin' && tab === 'Sổ lệnh' && !!ticks?.length && <div className="border-t border-slate-700 pr-14">
              <Row k="Lệnh lớn (≥ 30.000 CP hoặc ≥ 1 tỷ)">{ticks.filter(isBig).length} lệnh</Row>
          <Row k="Tổng KL khớp">{num(ticks.reduce((s, t) => s + t.vol, 0), 0)}</Row>
          <Row k="KL mua chủ động"><span style={{ color: GREEN }}>{num(sum('M'), 0)}</span></Row>
          <Row k="KL bán chủ động"><span style={{ color: RED }}>{num(sum('B'), 0)}</span></Row>
        </div>}
      </div>
      <nav aria-label="Chuyển bảng" className="flex w-10 shrink-0 flex-col bg-[var(--chart-page)] pl-0.5">
        {RAIL.map(([r, Icon]) => (
          <button key={r} onClick={() => setRail(r)} aria-pressed={rail === r}
            className={`flex flex-col items-center gap-2 py-4 text-sm font-bold first:rounded-t-lg last:rounded-b-lg ${r === 'AI Chart' ? `bg-gradient-to-b from-violet-500 to-violet-700 text-white ${rail === r ? 'ring-2 ring-inset ring-white/60' : ''}` : rail === r ? 'bg-[var(--chart-bg)] text-violet-400' : 'bg-[var(--chart-rail)] text-violet-200 hover:bg-[var(--chart-rail-hover)]'}`}>
            {r === 'AI Chart' && <Icon size={16} />}
            <span className="[writing-mode:vertical-rl]">{r}</span>
          </button>
        ))}
      </nav>
    </aside>
  );
}
