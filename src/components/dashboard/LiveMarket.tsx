"use client";

import { useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { layout, tone } from '@/components/MoneyFlowDashboard';
import { useJson } from '@/components/dashboard/useJson';
import type { IndexIntraday } from '@/components/dashboard/IndexPanel';
import { getSector } from '@/lib/sectors';
import type { StockIndicatorResult } from '@/types';

type Stock = { symbol: string; sector: string; value: number; pct: number; price: number; ref: number; low: number; high: number };

const HUES = [210, 350, 130, 35, 85, 280, 320, 155, 180, 235, 0, 65, 335, 100];
// vị trí [left, top, width, height] theo %, xếp từ ngành giá trị lớn nhất, chừa vòng VN-Index ở giữa
const SLOTS = [[17, 24, 22, 31], [70, 7, 19, 25], [43, 73, 18, 24], [20, 4, 14, 18], [78, 49, 14, 18],
  [19, 72, 13, 17], [57, 8, 12, 16], [63, 73, 12, 16], [4, 31, 11, 14], [80, 33, 11, 14],
  [23, 57, 10, 14], [32, 74, 10, 14], [78, 70, 10, 14], [37, 9, 10, 14]];
const size = (cqw: number) => `max(8px, ${cqw}cqw)`;
const num = (n: number, d = 2) => n.toLocaleString('vi-VN', { maximumFractionDigits: d });
const money = (v: number) => `${num(v, v < 10 ? 2 : v < 100 ? 1 : 0)} tỷ`;
const signed = (p: number) => `${p > 0 ? '+' : ''}${num(p, 1)}%`;
const total = (l: Stock[]) => l.reduce((s, x) => s + x.value, 0);

/** Đường nối từ tâm ra từng ô. */
function Links({ points }: { points: { x: number; y: number; color: string }[] }) {
  return (
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full" aria-hidden="true">
      {points.map((p, i) => (
        <path key={i} d={`M50 48 Q ${(50 + p.x) / 2} ${p.y} ${p.x} ${p.y}`} fill="none" stroke={p.color} strokeOpacity="0.45"
          strokeWidth="3" vectorEffect="non-scaling-stroke" strokeDasharray="10 4" className="motion-safe:animate-pulse" />
      ))}
    </svg>
  );
}

function Center({ list }: { list: Stock[] }) {
  const { data } = useJson<{ indices: IndexIntraday[] }>('/api/index-intraday');
  const vn = data?.indices.find(i => i.name === 'VNINDEX');
  const close = vn?.today[vn.today.length - 1].c;
  const diff = vn && close ? close - vn.ref : 0;
  const up = list.filter(s => s.pct > 0).length / list.length * 100;
  const flat = list.filter(s => s.pct === 0).length / list.length * 100;
  return (
    <div className="absolute left-1/2 top-[48%] grid aspect-square w-[20cqw] -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full p-[0.8cqw]"
      title={`Tăng ${num(up, 0)}%, đứng ${num(flat, 0)}%, còn lại giảm`}
      style={{ background: `conic-gradient(#19c964 0 ${up}%, #ffd166 ${up}% ${up + flat}%, #ff4d6d ${up + flat}%)` }}>
      <div className="grid h-full w-full place-content-center rounded-full bg-[#1a1248] text-center leading-tight">
        <span className="text-[#b9b3e8]" style={{ fontSize: size(1.3) }}>VN-INDEX</span>
        <b style={{ fontSize: size(2.6) }}>{close ? num(close) : '—'}</b>
        {vn && <span style={{ fontSize: size(1.2), color: tone(diff) }}>{diff > 0 ? '+' : ''}{num(diff)} ({num(diff / vn.ref * 100)}%)</span>}
        <span className="text-[#9a95c9]" style={{ fontSize: size(1.1) }}>GT top 50: {money(total(list))}</span>
      </div>
    </div>
  );
}

function StockCard({ s, x, y, onClick }: { s: Stock; x: number; y: number; onClick: () => void }) {
  const at = (v: number) => (s.high > s.low ? Math.min(100, Math.max(0, (v - s.low) / (s.high - s.low) * 100)) : 50);
  return (
    <button onClick={onClick} title={`${s.symbol}: thấp ${num(s.low / 1000)}, cao ${num(s.high / 1000)}, tham chiếu ${num(s.ref / 1000)}`}
      className="absolute w-[17cqw] -translate-x-1/2 -translate-y-1/2 rounded-lg border border-white/30 px-[0.9cqw] py-[0.6cqw] text-left text-white hover:brightness-110"
      style={{ left: `${x}%`, top: `${y}%`, background: tone(s.pct), boxShadow: `0 0 14px ${tone(s.pct)}` }}>
      <span className="flex justify-between font-extrabold" style={{ fontSize: size(2) }}>{s.symbol}<span style={{ fontSize: size(1.5) }}>{signed(s.pct)}</span></span>
      <span className="flex justify-between" style={{ fontSize: size(1.4) }}><span>{num(s.price / 1000)}</span><span>{money(s.value)}</span></span>
      {/* vị trí giá trong biên độ phiên, vạch trắng là giá tham chiếu */}
      <span className="relative mt-[0.4cqw] block h-[0.5cqw] rounded bg-black/30">
        <span className="absolute inset-y-0 left-0 rounded bg-amber-200" style={{ width: `${at(s.price)}%` }} />
        <span className="absolute -inset-y-[0.2cqw] w-px bg-white" style={{ left: `${at(s.ref)}%` }} />
      </span>
    </button>
  );
}

export default function LiveMarket({ data, onTickerClick }: { data: StockIndicatorResult[]; onTickerClick: (t: string) => void }) {
  const [picked, setPicked] = useState<string | null>(null);
  const all: Stock[] = data.filter(d => !d.error && d.price > 0 && d.volume > 0).map(d => {
    const ref = d.price - (d.change ?? 0);
    return {
      symbol: d.ticker, sector: getSector(d.ticker), value: d.price * d.volume / 1e9, pct: d.changePct ?? 0, price: d.price, ref,
      low: d.lows6m?.[d.lows6m.length - 1] ?? d.price, high: d.highs6m?.[d.highs6m.length - 1] ?? d.price,
    };
  }).sort((a, b) => b.value - a.value);
  if (!all.length) return <p className="text-sm text-slate-400">Chưa có dữ liệu khớp lệnh.</p>;

  const top = all.slice(0, 50);
  const group = (name: string, items: Stock[]) => ({ name, items, value: total(items), pct: items.reduce((s, x) => s + x.pct * x.value, 0) / total(items) });
  const sectors = [...new Set(top.map(s => s.sector))].map(n => group(n, top.filter(s => s.sector === n)))
    .sort((a, b) => b.value - a.value).slice(0, SLOTS.length);
  const inSector = all.filter(s => s.sector === picked);
  const detail = picked && inSector.length ? group(picked, inSector) : null;
  // thẻ mã xếp theo hình elip, chừa đáy cho nhãn ngành
  const cards = (detail?.items.slice(0, 10) ?? []).map((s, i, l) => {
    const a = (l.length === 1 ? 270 : 128 + i * 284 / (l.length - 1)) * Math.PI / 180;
    return { s, x: 50 + 40 * Math.cos(a), y: 48 + 38 * Math.sin(a) };
  });

  return (
    <div>
      <div className="relative aspect-[8/5] w-full overflow-hidden rounded-lg text-white" style={{ containerType: 'inline-size', background: 'radial-gradient(circle at 50% 48%, #241052, #07061a 70%)' }}>
        <Links points={detail ? cards.map(c => ({ x: c.x, y: c.y, color: tone(c.s.pct) }))
          : sectors.map((_, i) => ({ x: SLOTS[i][0] + SLOTS[i][2] / 2, y: SLOTS[i][1] + SLOTS[i][3] / 2, color: `hsl(${HUES[i]} 80% 60%)` }))} />
        <Center list={top} />
        {!detail ? sectors.map((sec, i) => {
          const [l, t, w, h] = SLOTS[i], hue = `hsl(${HUES[i]} 80% 55%)`;
          return (
            <button key={sec.name} onClick={() => setPicked(sec.name)} aria-label={`Xem ngành ${sec.name}, ${signed(sec.pct)}`} title={`${sec.name}: ${money(sec.value)}, ${signed(sec.pct)}`}
              className="absolute flex flex-col overflow-hidden rounded-lg border hover:z-10 hover:scale-105 motion-safe:transition-transform"
              style={{ left: `${l}%`, top: `${t}%`, width: `${w}%`, height: `${h}%`, borderColor: hue, boxShadow: `0 0 14px ${hue}` }}>
              <span className="w-full shrink-0 truncate px-[0.6cqw] text-left font-bold" style={{ fontSize: size(1.3), background: `hsl(${HUES[i]} 70% 30%)` }}>{sec.name}</span>
              <span className="relative block w-full flex-1">
                {layout(sec.items, { x: 0, y: 0, w: 100, h: 100 }).map(({ s, ...r }) => {
                  const area = r.w * r.h * w * h / 1e4; // % diện tích toàn khung
                  return (
                    <span key={s.symbol} className="absolute flex flex-col items-center justify-center overflow-hidden border border-black/40 font-bold leading-tight"
                      style={{ left: `${r.x}%`, top: `${r.y}%`, width: `${r.w}%`, height: `${r.h}%`, background: tone(s.pct), fontSize: size(area > 1.6 ? 1.7 : 1.1) }}>
                      {area > 0.6 && s.symbol}{area > 1.6 && <span>{signed(s.pct)}</span>}
                    </span>
                  );
                })}
              </span>
            </button>
          );
        }) : <>
          <button onClick={() => setPicked(null)} className="absolute left-[1.5%] top-[2%] flex items-center gap-1 rounded-full border border-violet-400/50 bg-black/40 px-3 py-0.5 font-bold" style={{ fontSize: size(1.6) }}>
            <ArrowLeft size={14} /> Tất cả các ngành
          </button>
          {cards.map(c => <StockCard key={c.s.symbol} {...c} onClick={() => onTickerClick(c.s.symbol)} />)}
          <div className="absolute left-1/2 top-[79%] -translate-x-1/2 whitespace-nowrap rounded-xl px-[2cqw] py-[0.8cqw] text-center"
            style={{ background: tone(detail.pct), boxShadow: `0 0 20px ${tone(detail.pct)}` }}>
            <b className="block" style={{ fontSize: size(2) }}>{detail.name}</b>
            <span style={{ fontSize: size(1.4) }}>{money(detail.value)}, {signed(detail.pct)}, {detail.items.length} mã</span>
          </div>
        </>}
      </div>
      {detail && detail.items.length > 10 && (
        <div className="mt-2 flex max-h-32 flex-wrap gap-1 overflow-y-auto">
          {detail.items.slice(10).map(s => (
            <button key={s.symbol} onClick={() => onTickerClick(s.symbol)} className="rounded bg-slate-700 px-2 py-0.5 text-xs">
              <b>{s.symbol}</b> <span style={{ color: tone(s.pct) }}>{signed(s.pct)}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
