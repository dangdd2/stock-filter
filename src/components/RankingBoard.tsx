"use client";

import { useEffect, useMemo, useState } from 'react';
import { Trophy, Search, Check, X, ChevronUp, ChevronDown } from 'lucide-react';
import Sparkline from '@/components/Sparkline';
import { MASTER_ID, type StockIndicatorResult, type Watchlist } from '@/types';
import {
  rankStocks, applyRankDeltas, previousSnapshot, upsertSnapshot, loadSnapshots, saveSnapshots,
  SCORE_WEIGHTS, MIN_LIQUIDITY_VND, MAX_RSI, type RankedStock,
} from '@/lib/ranking';

interface Props {
  data: StockIndicatorResult[];
  watchlists: Watchlist[];
  onTickerClick: (ticker: string) => void;
}

type Chip = 'all' | 'eligible' | 'rising' | 'up' | 'new';
type SortKey = 'rank' | 'delta' | 'score' | 'trend' | 'breakout' | 'moneyFlow' | 'ratio' | 'liquidity';

const PAGE = 50;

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
    case 'liquidity': return r.liquidityVnd ?? -Infinity;
  }
}

function Th({ k, label, align = 'left', sortKey, sortAsc, onSort }: {
  k: SortKey; label: string; align?: 'left' | 'right';
  sortKey: SortKey; sortAsc: boolean; onSort: (k: SortKey) => void;
}) {
  return (
    <th className={`px-3 py-3 font-medium whitespace-nowrap ${align === 'right' ? 'text-right' : 'text-left'}`}>
      <button onClick={() => onSort(k)}
        className={`inline-flex items-center gap-0.5 uppercase tracking-wider hover:text-slate-200 transition-colors ${sortKey === k ? 'text-slate-200' : ''}`}>
        {label}
        {sortKey === k && (sortAsc ? <ChevronUp size={11} /> : <ChevronDown size={11} />)}
      </button>
    </th>
  );
}

function ScoreBar({ value, barClass }: { value: number; barClass: string }) {
  return (
    <div className="flex items-center gap-2">
      <span className="w-7 text-right font-mono text-xs text-slate-200 tabular-nums">{Math.round(value)}</span>
      <div className="h-1.5 w-14 rounded-full bg-slate-700/70 overflow-hidden">
        <div className={`h-full rounded-full ${barClass}`} style={{ width: `${Math.max(2, Math.min(100, value))}%` }} />
      </div>
    </div>
  );
}

export default function RankingBoard({ data, watchlists, onTickerClick }: Props) {
  const [chip, setChip] = useState<Chip>('all');
  const [search, setSearch] = useState('');
  const [sortKey, setSortKey] = useState<SortKey>('rank');
  const [sortAsc, setSortAsc] = useState(true);
  const [limit, setLimit] = useState(PAGE);

  // Ngành = tên watchlist (cùng quy ước với Heatmap / Multi Chart)
  const sectorOf = useMemo(() => {
    const map: Record<string, string> = {};
    watchlists.filter(w => w.id !== MASTER_ID).forEach(w => {
      w.tickers.forEach(t => { const k = t.toUpperCase(); if (!map[k]) map[k] = w.name; });
    });
    return (ticker: string) => map[ticker.toUpperCase()] ?? null;
  }, [watchlists]);

  const ranking = useMemo(() => rankStocks(data, sectorOf), [data, sectorOf]);

  // Snapshot phiên trước (đọc từ localStorage). Phiên hiện tại không ảnh hưởng vì chỉ lấy snapshot có ngày < phiên này.
  const prev = useMemo(
    () => previousSnapshot(loadSnapshots(), ranking.sessionDate),
    [ranking.sessionDate],
  );

  // Ghi snapshot của phiên hiện tại ra localStorage (luôn đọc lại bản mới nhất để không ghi đè lịch sử).
  useEffect(() => {
    if (!ranking.sessionDate || ranking.rows.length === 0) return;
    saveSnapshots(upsertSnapshot(loadSnapshots(), ranking.rows, ranking.sessionDate));
  }, [ranking]);
  const { rows, comparable } = useMemo(() => applyRankDeltas(ranking.rows, prev), [ranking.rows, prev]);

  const counts = useMemo(() => ({
    all: rows.length,
    eligible: rows.filter(r => r.eligible).length,
    rising: rows.filter(r => r.rising).length,
    up: rows.filter(r => (r.rankDelta ?? 0) > 0).length,
    new: rows.filter(r => r.isNew).length,
  }), [rows]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = rows.filter(r => {
      if (chip === 'eligible' && !r.eligible) return false;
      if (chip === 'rising' && !r.rising) return false;
      if (chip === 'up' && !((r.rankDelta ?? 0) > 0)) return false;
      if (chip === 'new' && !r.isNew) return false;
      if (!q) return true;
      return r.ticker.toLowerCase().includes(q) || (r.sector ?? '').toLowerCase().includes(q);
    });
    const dir = sortAsc ? 1 : -1;
    return [...list].sort((a, b) => {
      const av = sortValue(a, sortKey), bv = sortValue(b, sortKey);
      return av === bv ? a.rank - b.rank : (av < bv ? -1 : 1) * dir;
    });
  }, [rows, chip, search, sortKey, sortAsc]);

  // Đổi bộ lọc / sắp xếp thì về trang đầu
  const pickChip = (c: Chip) => { setChip(c); setLimit(PAGE); };
  const onSearch = (v: string) => { setSearch(v); setLimit(PAGE); };
  const toggleSort = (k: SortKey) => {
    if (k === sortKey) setSortAsc(v => !v);
    else { setSortKey(k); setSortAsc(k === 'rank'); }
    setLimit(PAGE);
  };

  if (rows.length === 0) {
    return (
      <div className="bg-slate-800 border border-slate-700 rounded-xl p-12 text-center">
        <Trophy size={36} className="mx-auto mb-3 text-slate-600" />
        <p className="text-slate-400 font-medium mb-1">Chưa có dữ liệu để xếp hạng</p>
        <p className="text-slate-600 text-sm">Vào ★ All Tickers → Sync, sau đó Refresh. Mỗi mã cần tối thiểu 50 phiên dữ liệu.</p>
      </div>
    );
  }

  const chips: { id: Chip; label: string; n: number }[] = [
    { id: 'all',      label: 'Tất cả',        n: counts.all },
    { id: 'eligible', label: 'Đủ điều kiện',  n: counts.eligible },
    { id: 'rising',   label: 'Đang đi lên',   n: counts.rising },
    { id: 'up',       label: '▲ Thăng hạng',  n: counts.up },
    { id: 'new',      label: 'MỚI vào tập',   n: counts.new },
  ];

  const thProps = { sortKey, sortAsc, onSort: toggleSort };

  return (
    <div className="space-y-3">
      {/* Title + chips */}
      <div className="bg-slate-800 border border-slate-700 rounded-xl px-4 py-3 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <Trophy size={16} className="text-emerald-400" />
          <h2 className="text-sm font-bold text-slate-100">Bảng xếp hạng cổ phiếu</h2>
          <span className="text-xs text-slate-500">
            Phiên {fmtDate(ranking.sessionDate)}
            {comparable && prev ? ` · so với phiên ${fmtDate(prev.date)}` : ''}
          </span>
        </div>

        <div className="flex flex-wrap gap-2">
          {chips.map(c => (
            <button key={c.id} onClick={() => pickChip(c.id)}
              className={`px-3 py-1.5 rounded-full text-xs border transition-colors ${
                chip === c.id
                  ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30 font-semibold'
                  : 'text-slate-400 border-slate-700 hover:bg-slate-700'
              }`}>
              {c.label} <span className="opacity-60 ml-0.5">{c.n}</span>
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-500" />
            <input type="text" value={search} onChange={e => onSearch(e.target.value)} placeholder="Tìm mã, ngành…"
              className="bg-slate-900 border border-slate-700 rounded-md pl-7 pr-3 py-1.5 text-xs text-slate-200 focus:outline-none focus:ring-1 focus:ring-blue-500 w-48" />
          </div>
          <span className="text-xs text-slate-500">
            Hiện {visible.length} / {rows.length} mã · {counts.eligible} đủ điều kiện · {counts.up} thăng hạng · {counts.new} mới vào tập
          </span>
        </div>

        {!comparable && (
          <p className="text-[11px] text-slate-500">
            {prev
              ? 'Số mã thay đổi nhiều so với phiên trước nên chưa so sánh hạng.'
              : 'Chưa có snapshot phiên trước. ±Hạng và nhãn MỚI sẽ hiện từ phiên giao dịch kế tiếp.'}
          </p>
        )}
        {rows.length < 30 && (
          <p className="text-[11px] text-amber-400/80">
            Đang xếp hạng {rows.length} mã. Vào ★ All Tickers → Sync để xếp hạng toàn bộ.
          </p>
        )}
      </div>

      {/* Table */}
      <div className="bg-slate-800 border border-slate-700 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="bg-slate-900/50 text-slate-400 text-[10px]">
                <Th {...thProps} k="rank" label="#" />
                <Th {...thProps} k="delta" label="±Hạng" />
                <th className="px-3 py-3 text-left font-medium uppercase tracking-wider">Mã</th>
                <th className="px-3 py-3 text-left font-medium uppercase tracking-wider">Ngành</th>
                <Th {...thProps} k="score" label="Điểm" align="right" />
                <th className="px-3 py-3 text-right font-medium uppercase tracking-wider">Giá</th>
                <Th {...thProps} k="trend" label="Xu hướng" />
                <Th {...thProps} k="breakout" label="Breakout" />
                <Th {...thProps} k="moneyFlow" label="Dòng tiền" />
                <Th {...thProps} k="ratio" label="LN/BĐ" align="right" />
                <th className="px-3 py-3 text-center font-medium uppercase tracking-wider">MA50</th>
                <th className="px-3 py-3 text-left font-medium uppercase tracking-wider">20 phiên</th>
                <Th {...thProps} k="liquidity" label="Thanh khoản" align="right" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-700/40">
              {visible.slice(0, limit).map(r => (
                <tr key={r.ticker} onClick={() => onTickerClick(r.ticker)}
                  className={`cursor-pointer hover:bg-slate-700/30 transition-colors ${r.isNew ? 'border-l-2 border-l-violet-500' : ''}`}>
                  <td className="px-3 py-2.5 font-mono text-xs text-slate-400 tabular-nums">{r.rank}</td>
                  <td className="px-3 py-2.5 text-xs font-mono tabular-nums">
                    <div className="flex items-center gap-1.5">
                      {r.rankDelta != null && r.rankDelta !== 0 ? (
                        r.rankDelta > 0
                          ? <span className="text-emerald-400 font-semibold">▲{r.rankDelta}</span>
                          : <span className="text-rose-400 font-semibold">▼{Math.abs(r.rankDelta)}</span>
                      ) : !r.isNew ? (
                        <span className="text-slate-600">–</span>
                      ) : null}
                      {r.isNew && (
                        <span className="px-1.5 py-0.5 rounded-full bg-violet-500/20 text-violet-300 border border-violet-500/30 text-[10px] font-bold">MỚI</span>
                      )}
                    </div>
                  </td>
                  <td className="px-3 py-2.5 font-bold text-slate-100">{r.ticker}</td>
                  <td className="px-3 py-2.5 text-xs text-slate-400 max-w-[140px] truncate">{r.sector ?? '—'}</td>
                  <td className="px-3 py-2.5 text-right font-mono font-semibold text-emerald-400 tabular-nums">{r.score.toFixed(1)}</td>
                  <td className="px-3 py-2.5 text-right font-mono text-slate-300 tabular-nums">{r.item.price.toLocaleString()}</td>
                  <td className="px-3 py-2.5"><ScoreBar value={r.trend} barClass="bg-emerald-500" /></td>
                  <td className="px-3 py-2.5"><ScoreBar value={r.breakout} barClass="bg-violet-500" /></td>
                  <td className="px-3 py-2.5"><ScoreBar value={r.moneyFlow} barClass="bg-amber-500" /></td>
                  <td className={`px-3 py-2.5 text-right font-mono text-xs tabular-nums ${
                    r.returnPerVol == null ? 'text-slate-600' : r.returnPerVol >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                    {r.returnPerVol == null ? '—' : r.returnPerVol.toFixed(1)}
                  </td>
                  <td className="px-3 py-2.5 text-center">
                    {r.aboveMa50 ? <Check size={14} className="inline text-emerald-400" /> : <X size={14} className="inline text-rose-400/70" />}
                  </td>
                  <td className="px-3 py-2.5"><Sparkline values={(r.item.closes6m ?? []).slice(-20)} width={96} height={28} /></td>
                  <td className="px-3 py-2.5 text-right font-mono text-xs text-slate-400 tabular-nums">
                    {r.liquidityVnd == null ? '—' : `${(r.liquidityVnd / 1e9).toFixed(1)} tỷ`}
                  </td>
                </tr>
              ))}
              {visible.length === 0 && (
                <tr><td colSpan={13} className="px-6 py-10 text-center text-slate-500 text-sm">Không có mã nào khớp bộ lọc.</td></tr>
              )}
            </tbody>
          </table>
        </div>
        {visible.length > limit && (
          <div className="px-4 py-3 border-t border-slate-700 text-center">
            <button onClick={() => setLimit(l => l + PAGE)}
              className="px-4 py-1.5 bg-slate-700 hover:bg-slate-600 text-slate-200 rounded-md text-xs transition-colors">
              Xem thêm {Math.min(PAGE, visible.length - limit)} mã
            </button>
          </div>
        )}
      </div>

      {/* Methodology */}
      <div className="bg-slate-800/50 border border-slate-700/50 rounded-xl px-4 py-3 space-y-1.5">
        <p className="text-[11px] text-slate-400">
          <span className="font-semibold text-slate-300">Cách tính:</span>{' '}
          Điểm = {SCORE_WEIGHTS.trend * 100}% Xu hướng + {SCORE_WEIGHTS.breakout * 100}% Breakout + {SCORE_WEIGHTS.moneyFlow * 100}% Dòng tiền, mỗi nhóm 0–100.
          Xu hướng: giá so với MA20/MA50, MACD, tăng 1–3 tháng. Breakout: gần đỉnh 6 tháng, vị trí trong Bollinger, volume tương đối.
          Dòng tiền: MFI, OBV, volume khi giá tăng. LN/BĐ: lợi nhuận 1 tháng chia biến động.
        </p>
        <p className="text-[11px] text-slate-400">
          <span className="font-semibold text-slate-300">Đủ điều kiện:</span>{' '}
          giá &gt; MA50, thanh khoản TB 20 phiên ≥ {MIN_LIQUIDITY_VND / 1e9} tỷ VND, RSI ≤ {MAX_RSI}.
          ▲▼ so với snapshot phiên trước lưu trên trình duyệt; MỚI = vừa vào tập đủ điều kiện.
        </p>
        <p className="text-[11px] text-slate-500">
          Đây là điểm heuristic, chưa được backtest. Không phải khuyến nghị đầu tư.
        </p>
      </div>
    </div>
  );
}
