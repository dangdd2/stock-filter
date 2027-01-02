"use client";

import { useState } from 'react';
import { layout } from '@/lib/treemap';

export interface HeatRow { symbol: string; value: number; pct: number; price: number; change: number | null; volume: number; limit?: 'ceil' | 'floor' }
export interface HeatSector { name: string; value: number; pct: number; items: HeatRow[]; color?: string }

const num = (n: number, d = 2) => n.toLocaleString('vi-VN', { maximumFractionDigits: d });
const signed = (n: number) => `${n > 0 ? '+' : ''}${num(n)}`;
const price = (v: number) => (v / 1000).toFixed(2);
const vol = (v: number) => `${(v / 1e6).toFixed(1)} Tr`;
const W = 300, H = 300;

// bảng màu riêng cho bản đồ: tím trần, xanh lơ sàn; biến động càng lớn màu càng đậm
const solid = (pct: number, limit?: HeatRow['limit']) =>
  limit === 'ceil' ? '#b43cff' : limit === 'floor' ? '#3b9dff' : pct > 0 ? '#12c26b' : pct < 0 ? '#f5455c' : '#f7b500';
const fill = (pct: number, limit?: HeatRow['limit']) => {
  const base = solid(pct, limit), deep = Math.min(Math.abs(pct) / 7, 1) * 22;
  const color = `color-mix(in oklab, ${base}, #000 ${limit || !pct ? 0 : deep}%)`;
  return `linear-gradient(155deg, color-mix(in oklab, ${color}, #fff 14%), ${color} 65%)`;
};

export default function Heatmap({ sectors, full, onPick }: { sectors: HeatSector[]; full: boolean; onPick: (t: string) => void }) {
  const [hover, setHover] = useState<{ symbol: string; sector: string; x: number; y: number } | null>(null);
  const group = sectors.find(s => s.name === hover?.sector);
  const ranked = group ? [...group.items].sort((a, b) => b.volume - a.volume) : [];
  const current = ranked.find(r => r.symbol === hover?.symbol);
  // 5 mã khối lượng lớn nhất ngành; mã đang rê nằm ngoài thì thêm một dòng
  const list = ranked.slice(0, 5);
  if (current && !list.includes(current)) list.push(current);
  const minLabel = full ? 0.12 : 0.35, minPct = full ? 0.3 : 0.8;

  return (
    <div className="overflow-x-auto" onMouseLeave={() => setHover(null)}>
      <div className={`relative min-w-[480px] ${full ? 'h-[calc(100dvh-11.5rem)] min-h-[480px]' : 'h-[640px]'}`}>
        {layout(sectors, { x: 0, y: 0, w: 100, h: 100 }).map(({ s, ...area }) => (
          <div key={s.name} className="absolute p-[3px]"
            style={{ left: `${area.x}%`, top: `${area.y}%`, width: `${area.w}%`, height: `${area.h}%` }}>
          <div className="flex h-full flex-col overflow-hidden rounded-xl bg-slate-800/70 p-[2px]">
            <p className={`truncate px-1.5 py-0.5 text-[11px] font-semibold ${s.color ? 'mb-0.5 rounded-lg py-1 text-center text-sm text-white' : 'text-slate-400'}`} style={{ background: s.color }}>{s.name}</p>
            <div className="relative flex-1">
              {layout(s.items, { x: 0, y: 0, w: 100, h: 100 }).map(({ s: r, ...box }) => {
                const share = box.w * box.h * area.w * area.h / 1e4; // % diện tích toàn bản đồ
                return (
                  <button key={r.symbol} onClick={() => { setHover(null); onPick(r.symbol); }} aria-label={`${r.symbol} ${signed(r.pct)}%`}
                    onPointerMove={e => { if (e.pointerType === 'mouse') setHover({ symbol: r.symbol, sector: s.name, x: e.clientX, y: e.clientY }); }}
                    className="group absolute p-[1.5px] text-white outline-none"
                    style={{ left: `${box.x}%`, top: `${box.y}%`, width: `${box.w}%`, height: `${box.h}%` }}>
                    <span className={`flex h-full w-full flex-col items-center justify-center overflow-hidden rounded-lg leading-tight shadow-[inset_0_1px_0_rgb(255_255_255/0.18)] transition group-hover:brightness-110 group-hover:ring-2 group-hover:ring-inset group-hover:ring-white/80 group-focus-visible:ring-2 group-focus-visible:ring-inset group-focus-visible:ring-white ${share > 3 ? 'text-sm' : 'text-[10px]'}`}
                      style={{ background: fill(r.pct, r.limit), textShadow: '0 1px 2px rgb(0 0 0 / 0.35)' }}>
                      {share > minLabel && box.h * area.h / 1e4 > 0.02 && <b>{r.symbol}</b>}
                      {share > minPct && box.h * area.h / 1e4 > 0.055 && <span className="font-medium opacity-95">{signed(r.pct)}%</span>}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
          </div>
        ))}
      </div>

      {hover && current && (
        <div className="pointer-events-none fixed z-50 overflow-hidden rounded-2xl border border-slate-700 bg-slate-900/95 shadow-2xl backdrop-blur"
          style={{ width: W, left: hover.x + 16 + W > window.innerWidth ? Math.max(8, hover.x - W - 16) : hover.x + 16, top: Math.max(8, Math.min(hover.y + 12, window.innerHeight - H - 8)) }}>
          <div className="p-3 text-white" style={{ background: fill(current.pct, current.limit), textShadow: '0 1px 2px #0008' }}>
            <b>{current.symbol} - {hover.sector}</b>
            <p className="font-bold">{current.price > 0 && price(current.price)} <span className="text-sm">{current.change != null && `${signed(current.change / 1000)} `}({signed(current.pct)}%)</span></p>
            <p className="flex justify-between text-sm"><span>KL GD</span><b>{vol(current.volume)}</b></p>
          </div>
          <table className="w-full text-sm tabular-nums">
            <thead className="text-xs text-slate-400"><tr>{['#', 'Mã', 'Giá', '%', 'KL GD'].map((t, i) => <th key={t} className={`px-2 py-1 font-medium ${i < 2 ? 'text-left' : 'text-right'}`}>{t}</th>)}</tr></thead>
            <tbody>{list.map(r => (
              <tr key={r.symbol} className={r === current ? 'bg-violet-500/20' : ''}>
                <td className="px-2 py-1 text-slate-400">{ranked.indexOf(r) + 1}</td>
                <td className="px-2 font-bold">{r.symbol}</td>
                <td className="px-2 text-right" style={{ color: solid(r.pct, r.limit) }}>{r.price ? price(r.price) : '—'}</td>
                <td className="px-2 text-right" style={{ color: solid(r.pct, r.limit) }}>{signed(r.pct)}%</td>
                <td className="px-2 text-right">{vol(r.volume)}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
    </div>
  );
}
