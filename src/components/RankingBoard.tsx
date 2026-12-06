"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { Bookmark } from 'lucide-react';
import { MASTER_ID, type StockIndicatorResult, type Watchlist } from '@/types';
import {
  rankWithPrevious, matchesChip, matchesSearch, countChips,
  SCORE_WEIGHTS, MIN_LIQUIDITY_VND, MAX_RSI, STRONG_MOVE_PCT, CANDIDATE_TOP,
  type RankedStock, type RankChip,
} from '@/lib/ranking';
import { pickAdverse, ADVERSE_WINDOW_HOURS, type AdverseHit } from '@/lib/adverseNews';
import { fmtPriceK, fmtVolume, fmtAgo, fmtClock, scoreTone } from '@/lib/rankingFormat';
import { getMarketStatus } from '@/lib/marketStatus';

interface Props {
  data: StockIndicatorResult[];
  watchlists: Watchlist[];
  onTickerClick: (ticker: string) => void;
  /** Lần tải dữ liệu gần nhất (hiện ở góc phải). */
  lastUpdated?: Date | null;
  /** Tin bất lợi cấp từ ngoài; nếu không truyền, bảng tự gọi /api/market-news. */
  adverse?: ReadonlyMap<string, AdverseHit>;
}

type SortKey = 'rank' | 'delta' | 'score' | 'trend' | 'breakout' | 'moneyFlow' | 'ratio' | 'liquidity';

const PAGE = 50;
const BOOKMARK_KEY = 'vn_stock_rank_bookmarks';
const ADVERSE_TTL_MS = 5 * 60 * 1000;

const SCORE_CLASS = { high: 'text-[#2fe07f]', mid: 'text-[#f5c518]', low: 'text-[#fb923c]' } as const;

const fmtDate = (d: string | null) => (d ? d.split('-').reverse().join('/') : '—');

function sortValue(r: RankedStock, k: SortKey): number {
  switch (k) {
    case 'rank':      return r.rank;
    case 'delta':     return r.rankDelta ?? -Infinity;
    case 'score':     return r.score;
    case 'trend':     return r.trend;
    case 'breakout':  return r.breakout;
    case 'moneyFlow': return r.moneyFlow;
    case 'ratio':     return r.returnPerVol ?? -Infinity;
    case 'liquidity': return r.item.avgVolume20d ?? -Infinity;
  }
}

// ── Bookmarks ("Đang theo dõi") — lưu trên trình duyệt ────────
function loadBookmarks(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const v = JSON.parse(localStorage.getItem(BOOKMARK_KEY) ?? '[]');
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  } catch { return []; }
}
function saveBookmarks(set: ReadonlySet<string>) {
  try { localStorage.setItem(BOOKMARK_KEY, JSON.stringify([...set])); } catch { /* quota */ }
}

// ── Tin bất lợi: 1 lần gọi /api/market-news, cache 5 phút ─────
let adverseCache: { at: number; map: Map<string, AdverseHit> } | null = null;

function useAdverseNews(enabled: boolean): ReadonlyMap<string, AdverseHit> {
  const [map, setMap] = useState<ReadonlyMap<string, AdverseHit>>(() => adverseCache?.map ?? new Map());
  useEffect(() => {
    if (!enabled) return;
    if (adverseCache && Date.now() - adverseCache.at < ADVERSE_TTL_MS) return;
    let cancelled = false;
    fetch('/api/market-news')
      .then(r => (r.ok ? r.json() : null))
      .then(json => {
        if (cancelled || !json || !Array.isArray(json.articles)) return;
        const m = pickAdverse(json.articles, Date.now());
        adverseCache = { at: Date.now(), map: m };
        setMap(m);
      })
      .catch(() => { /* bổ sung tùy chọn: lỗi mạng thì không hiện dấu ! */ });
    return () => { cancelled = true; };
  }, [enabled]);
  return map;
}

// ── Đồng hồ (chỉ re-render LiveStatus, không render lại cả bảng) ──
let clockSnapshot = 0;
function subscribeClock(cb: () => void) {
  clockSnapshot = Date.now();
  const id = setInterval(() => { clockSnapshot = Date.now(); cb(); }, 1000);
  return () => clearInterval(id);
}
const getClockSnapshot = () => clockSnapshot || (clockSnapshot = Date.now());
const getServerClockSnapshot = () => 0;

function LiveStatus({ lastUpdated }: { lastUpdated: Date | null }) {
  const nowMs = useSyncExternalStore(subscribeClock, getClockSnapshot, getServerClockSnapshot);
  const trading = getMarketStatus().isTrading;
  return (
    <span className="inline-flex items-center gap-2 text-xs font-semibold italic text-[#2fe07f]"
      title="Dữ liệu Yahoo Finance, có thể trễ khoảng 15 phút so với thị trường">
      <span className={`h-2.5 w-2.5 rounded-full ${trading ? 'animate-pulse bg-[#2fe07f] ring-4 ring-[#2fe07f]/25' : 'bg-[#6f7f78]'}`} />
      {lastUpdated
        ? <>Cập nhật {fmtClock(lastUpdated)} · {fmtAgo(nowMs - lastUpdated.getTime())}</>
        : 'Chưa tải dữ liệu'}
    </span>
  );
}

// ── Phần tử giao diện nhỏ ─────────────────────────────────────
function RankSpark({ values, uid }: { values: number[]; uid: string }) {
  if (values.length < 2) return <span className="text-[#33403a]">—</span>;
  const w = 96, h = 28, pad = 3;
  const min = Math.min(...values), max = Math.max(...values), range = max - min || 1;
  const pts = values.map((v, i) => ({
    x: pad + (i / (values.length - 1)) * (w - pad * 2),
    y: pad + (1 - (v - min) / range) * (h - pad * 2),
  }));
  const line = pts.map(p => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const last = pts[pts.length - 1];
  const color = values[values.length - 1] >= values[0] ? '#2fe07f' : '#ff5a5f';
  const gid = `rk-${uid}`;
  const area = `M${pts[0].x.toFixed(1)},${h} L${line.replace(/ /g, ' L')} L${last.x.toFixed(1)},${h} Z`;
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className="block">
      <defs>
        <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity={0.3} />
          <stop offset="100%" stopColor={color} stopOpacity={0} />
        </linearGradient>
      </defs>
      <path d={area} fill={`url(#${gid})`} />
      <polyline points={line} fill="none" stroke={color} strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={last.x} cy={last.y} r="2.4" fill={color} />
    </svg>
  );
}

function NumBar({ value, barClass }: { value: number; barClass: string }) {
  return (
    <div className="flex items-center gap-2">
      <span className="w-8 text-right text-sm tabular-nums text-white">{Math.round(value)}</span>
      <div className="h-[5px] w-10 overflow-hidden rounded-full bg-[#1a2420]">
        <div className={`h-full rounded-full ${barClass}`} style={{ width: `${Math.max(6, Math.min(100, value))}%` }} />
      </div>
    </div>
  );
}

function NewPill() {
  return (
    <span className="rounded-full border border-[#5b3b99] bg-[#2a1a4a] px-2 py-0.5 text-[10px] font-extrabold text-[#c4a1ff]">MỚI</span>
  );
}

function BangMark() {
  return (
    <span className="inline-flex h-4 w-4 items-center justify-center rounded-full border border-[#ff5a5f]/60 bg-[#3b1214] text-[10px] font-extrabold leading-none text-[#ff5a5f]">!</span>
  );
}

function Th({ k, label, align = 'left', accent = false, sortKey, sortAsc, onSort }: {
  k: SortKey; label: string; align?: 'left' | 'right'; accent?: boolean;
  sortKey: SortKey; sortAsc: boolean; onSort: (k: SortKey) => void;
}) {
  return (
    <th className={`whitespace-nowrap px-3 py-3 text-[11px] font-semibold uppercase tracking-wider ${align === 'right' ? 'text-right' : 'text-left'} ${accent ? 'text-[#2fe07f]' : 'text-[#7b8a83]'}`}>
      <button onClick={() => onSort(k)} className="uppercase tracking-wider transition-opacity hover:opacity-80">
        {label}
        {sortKey === k && <span className="ml-1 text-[9px] opacity-70">{sortAsc ? '▲' : '▼'}</span>}
      </button>
    </th>
  );
}

function PlainTh({ children, align = 'left' }: { children: ReactNode; align?: 'left' | 'right' | 'center' }) {
  return (
    <th className={`whitespace-nowrap px-3 py-3 text-[11px] font-semibold uppercase tracking-wider text-[#7b8a83] ${align === 'right' ? 'text-right' : align === 'center' ? 'text-center' : 'text-left'}`}>
      {children}
    </th>
  );
}

// ── Bảng xếp hạng ─────────────────────────────────────────────
export default function RankingBoard({ data, watchlists, onTickerClick, lastUpdated = null, adverse: adverseProp }: Props) {
  const [chip, setChip] = useState<RankChip>('all');
  const [search, setSearch] = useState('');
  const [sortKey, setSortKey] = useState<SortKey>('rank');
  const [sortAsc, setSortAsc] = useState(true);
  const [limit, setLimit] = useState(PAGE);
  const [bookmarks, setBookmarks] = useState<Set<string>>(() => new Set(loadBookmarks()));
  const searchRef = useRef<HTMLInputElement>(null);

  const fetchedAdverse = useAdverseNews(adverseProp === undefined);
  const adverseMap = adverseProp ?? fetchedAdverse;
  const adverseSet = useMemo(() => new Set(adverseMap.keys()), [adverseMap]);

  // Phím tắt "/" để nhảy vào ô tìm kiếm
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== '/') return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
      e.preventDefault();
      searchRef.current?.focus();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Ngành = tên watchlist (cùng quy ước với Heatmap / Multi Chart)
  const sectorOf = useMemo(() => {
    const map: Record<string, string> = {};
    watchlists.filter(w => w.id !== MASTER_ID).forEach(w => {
      w.tickers.forEach(t => { const k = t.toUpperCase(); if (!map[k]) map[k] = w.name; });
    });
    return (ticker: string) => map[ticker.toUpperCase()] ?? null;
  }, [watchlists]);

  const { rows, sessionDate, prevSessionDate } = useMemo(() => rankWithPrevious(data, sectorOf), [data, sectorOf]);

  const ctx = useMemo(() => ({ bookmarks, adverse: adverseSet }), [bookmarks, adverseSet]);
  const counts = useMemo(() => countChips(rows, ctx), [rows, ctx]);

  const visible = useMemo(() => {
    const list = rows.filter(r => matchesChip(r, chip, ctx) && matchesSearch(r, search));
    const dir = sortAsc ? 1 : -1;
    return [...list].sort((a, b) => {
      const av = sortValue(a, sortKey), bv = sortValue(b, sortKey);
      return av === bv ? a.rank - b.rank : (av < bv ? -1 : 1) * dir;
    });
  }, [rows, chip, ctx, search, sortKey, sortAsc]);

  // Đổi bộ lọc / sắp xếp thì về trang đầu
  const pickChip = (c: RankChip, toggle = false) => { setChip(cur => (toggle && cur === c ? 'all' : c)); setLimit(PAGE); };
  const onSearch = (v: string) => { setSearch(v); setLimit(PAGE); };
  const toggleSort = (k: SortKey) => {
    if (k === sortKey) setSortAsc(v => !v);
    else { setSortKey(k); setSortAsc(k === 'rank'); }
    setLimit(PAGE);
  };
  const toggleBookmark = (ticker: string) => {
    setBookmarks(prev => {
      const next = new Set(prev);
      if (next.has(ticker)) next.delete(ticker); else next.add(ticker);
      saveBookmarks(next);
      return next;
    });
  };
  const thProps = { sortKey, sortAsc, onSort: toggleSort };

  const shell = 'rounded-2xl border border-[#16221d] bg-[#060a08] px-4 py-6 sm:px-7';

  if (rows.length === 0) {
    return (
      <div className={`${shell} py-14 text-center`}>
        <p className="font-medium text-white">Chưa có dữ liệu để xếp hạng</p>
        <p className="mt-1 text-sm text-[#7b8a83]">Vào ★ All Tickers → Sync, sau đó Refresh. Mỗi mã cần tối thiểu 50 phiên dữ liệu.</p>
      </div>
    );
  }

  const TOP_CHIPS: { id: RankChip; label: string; icon?: ReactNode }[] = [
    { id: 'all', label: 'Tất cả' },
    { id: 'strong', label: 'Biến động mạnh' },
    { id: 'watch', label: 'Đang theo dõi' },
    { id: 'candidate', label: 'Ứng viên', icon: <span className="text-[#f5c518]">★</span> },
    { id: 'eligible', label: 'Đủ điều kiện' },
    { id: 'rising', label: 'Đang đi lên', icon: <span className="text-[10px]">▲</span> },
  ];

  const legendBtn = (id: RankChip, children: ReactNode) => (
    <button key={id} onClick={() => pickChip(id, true)}
      className={`inline-flex items-center gap-1.5 text-xs transition-colors ${chip === id ? 'text-white underline decoration-[#2fe07f] underline-offset-4' : 'text-[#9aa8a1] hover:text-white'}`}>
      {children}
    </button>
  );

  return (
    <div className={`${shell} space-y-5`}>
      {/* Tiêu đề */}
      <div>
        <p className="text-xs font-bold uppercase tracking-[0.22em] text-[#2fe07f]">
          Toàn rổ · {rows.length} mã · Phiên {fmtDate(sessionDate)}{prevSessionDate ? ` · so với ${fmtDate(prevSessionDate)}` : ''}
        </p>
        <h2 className="mt-2 text-4xl font-extrabold tracking-tight text-white">Bảng xếp hạng cổ phiếu</h2>
      </div>

      {/* Chip lọc */}
      <div className="flex flex-wrap gap-2.5">
        {TOP_CHIPS.map(c => {
          const active = chip === c.id;
          return (
            <button key={c.id} onClick={() => pickChip(c.id)}
              className={`inline-flex items-center gap-1.5 rounded-full border px-4 py-2 text-sm transition-colors ${active ? 'border-transparent bg-[#2fe07f] font-bold text-black' : 'border-[#27322d] text-white hover:bg-white/5'}`}>
              {c.icon}{c.label}
              <span className={active ? 'text-black/60' : 'text-[#6f7f78]'}>{counts[c.id]}</span>
            </button>
          );
        })}
      </div>

      {/* Tìm kiếm + chú giải + trạng thái */}
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <input ref={searchRef} type="text" value={search} onChange={e => onSearch(e.target.value)} placeholder="Tìm mã, ngành… ( / )"
          className="w-60 rounded-lg border border-[#27322d] bg-[#0a100d] px-3.5 py-2.5 text-sm text-white placeholder:text-[#6f7f78] focus:border-[#2fe07f]/60 focus:outline-none" />
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          {legendBtn('up', <><span className="text-[#2fe07f]">▲</span>Thăng hạng</>)}
          {legendBtn('down', <><span className="text-[#ff5a5f]">▼</span>Tụt hạng</>)}
          {legendBtn('new', <><NewPill />Mới vào</>)}
          <span className="inline-flex items-center gap-1.5 text-xs text-[#9aa8a1]"><span className="text-[#f5c518]">★</span>Ứng viên</span>
          {legendBtn('adverse', <><BangMark />Tin bất lợi</>)}
        </div>
        <div className="ml-auto"><LiveStatus lastUpdated={lastUpdated} /></div>
      </div>

      {!prevSessionDate && (
        <p className="text-[11px] text-[#7b8a83]">Chưa đủ dữ liệu phiên trước để so sánh hạng (±Hạng và nhãn MỚI).</p>
      )}
      {rows.length < 30 && (
        <p className="text-[11px] text-[#f5c518]/80">Đang xếp hạng {rows.length} mã. Vào ★ All Tickers → Sync để xếp hạng toàn bộ.</p>
      )}

      {/* Bảng */}
      <div className="overflow-hidden rounded-xl border border-[#16221d]">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-b border-[#16221d]">
                <Th {...thProps} k="rank" label="#" />
                <Th {...thProps} k="delta" label="±Hạng" />
                <PlainTh>Mã</PlainTh>
                <PlainTh>Ngành</PlainTh>
                <Th {...thProps} k="score" label="Điểm" align="right" accent />
                <PlainTh align="right">Giá</PlainTh>
                <Th {...thProps} k="trend" label="Xu hướng" />
                <Th {...thProps} k="breakout" label="Breakout" />
                <Th {...thProps} k="moneyFlow" label="Dòng tiền" />
                <Th {...thProps} k="ratio" label="LN/BĐ" align="right" />
                <PlainTh align="center">MA50</PlainTh>
                <PlainTh>20 phiên</PlainTh>
                <Th {...thProps} k="liquidity" label="Thanh khoản" align="right" />
              </tr>
            </thead>
            <tbody>
              {visible.slice(0, limit).map(r => {
                const hit = adverseMap.get(r.ticker);
                const bookmarked = bookmarks.has(r.ticker);
                const v = r.returnPerVol;
                const flat = v != null && Math.abs(v) < 0.05;
                const liqTy = r.liquidityVnd != null ? (r.liquidityVnd / 1e9).toFixed(1) : null;
                return (
                  <tr key={r.ticker} onClick={() => onTickerClick(r.ticker)}
                    className={`cursor-pointer border-t border-l-2 border-t-[#141c18] transition-colors hover:bg-[#0c1511] ${r.isNew ? 'border-l-[#b46cf5] bg-[#0a130d]' : 'border-l-transparent'}`}>
                    <td className="py-3 pl-3 pr-2">
                      <div className="flex items-center gap-2.5">
                        <button onClick={e => { e.stopPropagation(); toggleBookmark(r.ticker); }}
                          aria-label={bookmarked ? `Bỏ theo dõi ${r.ticker}` : `Theo dõi ${r.ticker}`}
                          title={bookmarked ? 'Bỏ theo dõi' : 'Theo dõi'}>
                          <Bookmark size={13} className={bookmarked ? 'fill-[#2fe07f] text-[#2fe07f]' : 'text-[#33403a] hover:text-[#7b8a83]'} />
                        </button>
                        <span className="w-5 font-mono text-sm tabular-nums text-[#b5c0ba]">{r.rank}</span>
                      </div>
                    </td>
                    <td className="px-3 py-3 text-sm font-bold tabular-nums">
                      <div className="flex items-center gap-2">
                        {r.rankDelta != null && r.rankDelta !== 0 ? (
                          r.rankDelta > 0
                            ? <span className="text-[#2fe07f]">▲{r.rankDelta}</span>
                            : <span className="text-[#ff5a5f]">▼{Math.abs(r.rankDelta)}</span>
                        ) : !r.isNew ? <span className="font-normal text-[#4a5a53]">–</span> : null}
                        {r.isNew && <NewPill />}
                      </div>
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex items-center gap-2">
                        <span className="border-b border-dotted border-[#4b5a53] font-bold text-white">{r.ticker}</span>
                        {r.candidate && <span className="text-sm text-[#f5c518]" title={`Ứng viên: đủ điều kiện, đang đi lên, nằm trong top ${CANDIDATE_TOP} điểm`}>★</span>}
                        {hit && (
                          <a href={hit.url} target="_blank" rel="noopener noreferrer" onClick={e => e.stopPropagation()}
                            title={`${hit.title}${hit.source ? ` — ${hit.source}` : ''}`} aria-label="Tin bất lợi">
                            <BangMark />
                          </a>
                        )}
                      </div>
                    </td>
                    <td className="max-w-[150px] truncate px-3 py-3 text-[#c3cdc7]">{r.sector ?? '—'}</td>
                    <td className={`px-3 py-3 text-right text-sm font-bold tabular-nums ${SCORE_CLASS[scoreTone(r.score)]}`}>{r.score.toFixed(1)}</td>
                    <td className="px-3 py-3 text-right font-medium tabular-nums text-white">{fmtPriceK(r.item.price)}</td>
                    <td className="px-3 py-3"><NumBar value={r.trend} barClass="bg-[#2fe07f]" /></td>
                    <td className="px-3 py-3"><NumBar value={r.breakout} barClass="bg-[#b46cf5]" /></td>
                    <td className="px-3 py-3"><NumBar value={r.moneyFlow} barClass="bg-[#f5b301]" /></td>
                    <td className={`px-3 py-3 text-right text-sm tabular-nums ${v == null || flat ? 'text-[#c3cdc7]' : v > 0 ? 'text-[#2fe07f]' : 'text-[#ff5a5f]'}`}>
                      {v == null ? '—' : flat ? '0' : v.toFixed(1)}
                    </td>
                    <td className="px-3 py-3 text-center text-sm">
                      {r.aboveMa50 ? <span className="text-[#2fe07f]">✓</span> : <span className="text-[#ff5a5f]/70">✕</span>}
                    </td>
                    <td className="px-3 py-3"><RankSpark values={(r.item.closes6m ?? []).slice(-20)} uid={r.ticker} /></td>
                    <td className="px-3 py-3 text-right text-sm tabular-nums text-[#c3cdc7]"
                      title={liqTy ? `Khối lượng TB 20 phiên. Giá trị giao dịch ≈ ${liqTy} tỷ VND/phiên` : undefined}>
                      {fmtVolume(r.item.avgVolume20d)}
                    </td>
                  </tr>
                );
              })}
              {visible.length === 0 && (
                <tr><td colSpan={13} className="px-6 py-10 text-center text-sm text-[#7b8a83]">Không có mã nào khớp bộ lọc.</td></tr>
              )}
            </tbody>
          </table>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#141c18] px-4 py-3 text-xs text-[#7b8a83]">
          <span>
            Hiện {Math.min(limit, visible.length)} / {visible.length} mã{visible.length !== rows.length ? ` (lọc từ ${rows.length})` : ''}
            {' · '}{counts.eligible} đủ điều kiện · {counts.up} thăng hạng · {counts.new} mới vào tập
          </span>
          {visible.length > limit && (
            <button onClick={() => setLimit(l => l + PAGE)}
              className="rounded-full border border-[#27322d] px-4 py-1.5 text-white transition-colors hover:bg-white/5">
              Xem thêm {Math.min(PAGE, visible.length - limit)} mã
            </button>
          )}
        </div>
      </div>

      {/* Cách tính */}
      <div className="space-y-1.5 text-[11px] leading-relaxed text-[#7b8a83]">
        <p>
          <span className="font-semibold text-[#9aa8a1]">Cách tính:</span>{' '}
          Điểm = {SCORE_WEIGHTS.trend * 100}% Xu hướng + {SCORE_WEIGHTS.breakout * 100}% Breakout + {SCORE_WEIGHTS.moneyFlow * 100}% Dòng tiền, mỗi nhóm 0–100.
          Xu hướng: giá so với MA20/MA50, MACD, tăng 1–3 tháng. Breakout: gần đỉnh 6 tháng, vị trí trong Bollinger, volume tương đối.
          Dòng tiền: MFI, OBV, volume khi giá tăng. LN/BĐ: lợi nhuận 1 tháng chia biến động. Thanh khoản: khối lượng TB 20 phiên.
        </p>
        <p>
          <span className="font-semibold text-[#9aa8a1]">Đủ điều kiện:</span>{' '}
          giá &gt; MA50, thanh khoản TB 20 phiên ≥ {MIN_LIQUIDITY_VND / 1e9} tỷ VND, RSI ≤ {MAX_RSI}.{' '}
          <span className="font-semibold text-[#9aa8a1]">★ Ứng viên:</span> đủ điều kiện, đang đi lên (giá &gt; MA20 &gt; MA50, tuần dương), top {CANDIDATE_TOP} điểm.{' '}
          <span className="font-semibold text-[#9aa8a1]">Biến động mạnh:</span> |% thay đổi trong ngày| ≥ {STRONG_MOVE_PCT}%.{' '}
          ▲▼ so với thứ hạng tính lại ở phiên giao dịch trước bằng cùng công thức; MỚI = vừa vào tập đủ điều kiện.
        </p>
        <p>
          <span className="font-semibold text-[#9aa8a1]">! Tin bất lợi:</span>{' '}
          tiêu đề tin RSS trong {ADVERSE_WINDOW_HOURS} giờ qua có từ khóa sự kiện xấu (vi phạm, đình chỉ, khởi tố, thua lỗ...), rê chuột để xem tiêu đề.
          Chỉ phủ các mã được nêu trong khoảng 100 tin mới nhất, không có dấu không đồng nghĩa với không có tin xấu.
          Đang theo dõi: bấm biểu tượng đánh dấu ở đầu dòng, lưu trên trình duyệt này.
        </p>
        <p className="text-[#5f6f68]">Điểm là heuristic, chưa được backtest. Không phải khuyến nghị đầu tư.</p>
      </div>
    </div>
  );
}
