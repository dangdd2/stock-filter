"use client";

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { useJson } from '@/components/dashboard/useJson';
import { getSector } from '@/lib/sectors';
import { HNX_TO_HOSE_SET } from '@/data/hnxToHose';
import type { Bulletin, IndexStat } from '@/app/api/bulletin/route';
import type { StockIndicatorResult } from '@/types';

type Foreign = { code: string; net: number };
type Flows = { days: { date: string; net: number }[]; topBuy: Foreign[]; topSell: Foreign[] };
type Item = [name: string, value: number];

const UP = '#087a0c', DOWN = '#c40d0d';
const color = (n: number) => (n > 0 ? UP : n < 0 ? DOWN : '#8a6a00');
const num = (n: number, d = 2) => n.toLocaleString('en-US', { maximumFractionDigits: d });
const signed = (n: number, d = 2) => `${n > 0 ? '+' : ''}${num(n, d)}`;
const serif = { fontFamily: "'Playfair Display', Georgia, serif" };

const Delta = ({ v }: { v: number }) => <b style={{ color: color(v) }}>{v > 0 ? '▲' : v < 0 ? '▼' : ''} {num(Math.abs(v))}%</b>;

/** Giá trị khớp ước tính (đồng) của phiên hiện tại và phiên trước. */
const value = (d: StockIndicatorResult) => d.price * d.volume;
const prevValue = (d: StockIndicatorResult) => (d.closes60d?.at(-2) ?? 0) * (d.volumes60d?.at(-2) ?? 0);

/** % mã đóng cửa trên trung bình `n` phiên; `back` = 1 là phiên trước. */
function aboveMa(rows: StockIndicatorResult[], n: number, back = 0): number | null {
  let total = 0, above = 0;
  for (const d of rows) {
    const c = d.closes60d?.slice(0, d.closes60d.length - back) ?? [];
    if (c.length < n) continue;
    total++;
    if (c[c.length - 1] > c.slice(-n).reduce((s, x) => s + x, 0) / n) above++;
  }
  return total ? above / total * 100 : null;
}

function Values({ title, items, unit, tone }: { title: string; items: Item[]; unit: string; tone: string }) {
  return (
    <div>
      <p className="font-bold" style={{ color: tone }}>{title}</p>
      {items.length === 0 && <p>Không có</p>}
      {items.map(([name, v]) => <p key={name}>{name} <span style={{ color: color(v) }}>{signed(v, unit === 'tỷ' ? 1 : 2)} {unit}</span></p>)}
    </div>
  );
}

function Stat({ big, unit, tone, title, children }: { big: string; unit: string; tone: string; title: string; children: ReactNode }) {
  return (
    <div className="py-4 md:px-5 md:first:pl-0 md:last:pr-0">
      <p className="text-5xl font-black leading-tight" style={{ ...serif, color: tone }}>{big} <span className="text-base text-[#1b1b1b]">{unit}</span></p>
      <p className="font-bold">{title}</p>
      <p className="text-xs text-[#5c574b]">{children}</p>
    </div>
  );
}

function Spark({ closes }: { closes: number[] }) {
  const min = Math.min(...closes), span = Math.max(...closes) - min || 1;
  const points = closes.map((c, i) => `${i / (closes.length - 1) * 300},${95 - (c - min) / span * 90}`).join(' ');
  return (
    <figure>
      <svg viewBox="0 0 300 100" className="h-40 w-full" preserveAspectRatio="none" role="img" aria-label="VN-Index 60 phiên gần nhất">
        <polygon points={`0,100 ${points} 300,100`} fill="#1b1b1b" opacity="0.08" />
        <polyline points={points} fill="none" stroke="#1b1b1b" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
      </svg>
      <figcaption className="text-right text-xs text-[#5c574b]">VN-Index {closes.length} phiên gần nhất</figcaption>
    </figure>
  );
}

/** Tranh minh hoạ ở public/bulletin-hero.webp; chưa có file thì hiện biểu đồ. */
function Hero({ closes }: { closes: number[] }) {
  const [missing, setMissing] = useState(false);
  if (missing) return <Spark closes={closes} />;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src="/bulletin-hero.webp" alt="Bò húc ngã gấu" onError={() => setMissing(true)} className="h-full w-full scale-105 object-cover mix-blend-multiply" />;
}

const FADE = 'radial-gradient(ellipse 72% 72% at center, #000 68%, transparent 100%)';
const PAPER = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='200' height='200'%3E%3Cfilter id='n'%3E%3CfeTurbulence baseFrequency='.8' numOctaves='3'/%3E%3CfeColorMatrix values='0 0 0 0 .35 0 0 0 0 .3 0 0 0 0 .2 0 0 0 .18 0'/%3E%3C/filter%3E%3Crect width='200' height='200' filter='url(%23n)'/%3E%3C/svg%3E")`;
const WIDTH = 1200;

/** Thu nhỏ bản tin cho vừa màn hình (từ 768px trở lên) nên không cần cuộn. */
function useFit() {
  const [zoom, setZoom] = useState(1);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current!;
    let height = el.offsetHeight;
    const fit = () => setZoom(innerWidth < 768 ? 1 : Math.min(1, (innerWidth - 24) / WIDTH, (innerHeight - 24) / height));
    const observer = new ResizeObserver(([e]) => { height = e.borderBoxSize[0].blockSize; fit(); });
    observer.observe(el);
    addEventListener('resize', fit);
    return () => { observer.disconnect(); removeEventListener('resize', fit); };
  }, []);
  return { ref, zoom };
}

export default function MarketBulletin({ data, onClose }: { data: StockIndicatorResult[]; onClose: () => void }) {
  const { data: b, failed } = useJson<Bulletin>('/api/bulletin');
  const flows = useJson<Flows>('/api/flows');
  const dialog = useRef<HTMLDialogElement>(null);
  const { ref: sheet, zoom } = useFit();
  useEffect(() => { if (!dialog.current?.open) dialog.current?.showModal(); }, []);

  const rows = data.filter(d => !d.error && d.price > 0 && d.volume > 0 && d.changePct != null);
  const up = rows.filter(d => d.changePct! > 0).length, down = rows.filter(d => d.changePct! < 0).length;

  // % thay đổi ngành: bình quân theo giá trị khớp
  const sectors: Item[] = Array.from(Map.groupBy(rows, d => getSector(d.ticker)), ([name, list]): Item => [
    name, list.reduce((s, d) => s + d.changePct! * value(d), 0) / list.reduce((s, d) => s + value(d), 0),
  ]).filter(([name]) => name !== 'Khác').sort((x, y) => y[1] - x[1]);
  const gainers = sectors.filter(s => s[1] > 0), losers = sectors.filter(s => s[1] < 0).reverse();

  // Điểm ảnh hưởng ≈ tỷ trọng vốn hoá phiên trước × % thay đổi × VN-Index tham chiếu
  const caps = rows.filter(d => d.marketCap && !HNX_TO_HOSE_SET.has(d.ticker))
    .map(d => ({ d, cap: d.marketCap! / (1 + d.changePct! / 100) }));
  const totalCap = caps.reduce((s, x) => s + x.cap, 0);
  const ref = b ? b.vnindex.close - b.vnindex.change : 0;
  const impact: Item[] = caps.map(({ d, cap }): Item => [d.ticker, cap / totalCap * d.changePct! / 100 * ref]).sort((x, y) => y[1] - x[1]);

  const groups = ([['Bluechip', 1e13, Infinity], ['Midcap', 1e12, 1e13], ['Penny', 0, 1e12]] as const).map(([name, lo, hi]) => {
    const list = rows.filter(d => d.marketCap && d.marketCap >= lo && d.marketCap < hi);
    const now = list.reduce((s, d) => s + value(d), 0), before = list.reduce((s, d) => s + prevValue(d), 0);
    return { name, now: now / 1e9, pct: before ? (now / before - 1) * 100 : 0 };
  });

  const total = rows.reduce((s, d) => s + value(d), 0), totalPrev = rows.reduce((s, d) => s + prevValue(d), 0);
  const [ma10, ma20, ma50, ma20Prev] = [aboveMa(rows, 10), aboveMa(rows, 20), aboveMa(rows, 50), aboveMa(rows, 20, 1)];
  const pc = (n: number | null) => (n == null ? '—' : `${num(n, 0)}%`);

  const days = flows.data?.days ?? [];
  const net = days.at(-1)?.net;
  let run = 0;
  for (let i = days.length - 1; i >= 0 && net && Math.sign(days[i].net) === Math.sign(net); i--) run++;
  const foreignItems = (list: Foreign[] = []): Item[] => list.slice(0, 3).map(s => [s.code, s.net]);

  const ticker = (name: string, s: IndexStat | null) => s && (
    <span>{name} <b>{num(s.close)}</b> <Delta v={s.pct} /></span>
  );

  const vn = b?.vnindex;
  const notes = vn ? [
    vn.streakBefore && Math.sign(vn.change) === -Math.sign(vn.streakBefore)
      ? `Phiên ${vn.change > 0 ? 'tăng' : 'giảm'} đầu tiên sau ${Math.abs(vn.streakBefore) > 1 ? 'chuỗi' : 'phiên'} ${vn.change > 0 ? 'giảm' : 'tăng'}` : null,
    `${vn.close >= vn.ma20 ? 'Trên' : 'Dưới'} MA20 (${num(vn.ma20)}), cách đỉnh 52 tuần ${num(vn.fromHigh, 1)}%`,
    `Khối lượng ${vn.volVsAvg >= 0 ? 'cao' : 'thấp'} hơn trung bình 20 phiên ${num(Math.abs(vn.volVsAvg), 0)}%`,
  ].filter(Boolean) : [];
  const belowMa = vn ? ([['MA10', vn.ma10], ['MA20', vn.ma20], ['MA50', vn.ma50]] as const).filter(([, m]) => vn.close < m).map(([n]) => n) : [];

  const heading = 'mb-2 text-xs font-bold uppercase tracking-widest';
  return (
    <dialog ref={dialog} onClose={onClose} onClick={e => { if (e.target === e.currentTarget) onClose(); }} aria-label="Bản tin thị trường"
      className="m-auto max-h-[96dvh] w-[96vw] overflow-y-auto [scrollbar-width:none] md:max-h-none md:w-fit md:max-w-none md:overflow-hidden rounded-2xl bg-[#e4ddcb] text-[#1b1b1b] shadow-2xl backdrop:bg-black/70">
      <link rel="stylesheet" precedence="default" href="https://fonts.googleapis.com/css2?family=Playfair+Display:wght@700;900&family=Be+Vietnam+Pro:wght@400;600;700&display=swap" />
      <div ref={sheet} className="p-4 text-sm md:w-[1200px] md:px-8 md:py-5"
        style={{ zoom, fontFamily: "'Be Vietnam Pro', sans-serif", backgroundImage: PAPER }}>
        <div className="flex items-center justify-between gap-3">
          <b className="text-2xl italic text-[#6b2fd6]">Stock AI</b>
          <div className="flex items-center gap-3">
            {b && <span style={serif}>{new Date(b.date).toLocaleDateString('vi-VN', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC' })}</span>}
            <button onClick={onClose} aria-label="Đóng bản tin" className="rounded p-1 hover:bg-black/10"><X size={20} /></button>
          </div>
        </div>
        <h2 className="border-b-4 border-double border-[#6b2fd6] pb-2 text-center text-3xl font-black uppercase text-[#6b2fd6] md:text-6xl" style={serif}>Bản tin thị trường</h2>

        {!b || !vn ? (
          <p role="status" className="py-16 text-center">{failed ? 'Không lấy được dữ liệu chỉ số. Đóng bản tin rồi mở lại để thử.' : 'Đang tải bản tin...'}</p>
        ) : !rows.length ? (
          <p role="status" className="py-16 text-center">Đang chờ dữ liệu cổ phiếu...</p>
        ) : (
          <>
            <div className="flex flex-wrap justify-between gap-x-4 border-b border-black/20 py-2 text-xs">
              {ticker('VN30', b.vn30)}{ticker('UPCOM', b.upcom)}
              <span>KLGD <b>{num(vn.volume / 1e6, 1)} triệu</b> <Delta v={vn.volumePct} /></span>
              <span>GTGD <b>{num(total / 1e9, 0)} tỷ</b> <Delta v={totalPrev ? (total / totalPrev - 1) * 100 : 0} /></span>
              <span><b style={{ color: UP }}>{up}</b> tăng</span><span><b style={{ color: DOWN }}>{down}</b> giảm</span>
              <span><b style={{ color: color(0) }}>{rows.length - up - down}</b> đứng giá</span>
            </div>

            <div className="grid items-center gap-4 border-b-4 border-[#1b1b1b] py-2 md:grid-cols-[5fr_7fr]">
              <div>
                <p className="font-bold tracking-widest" style={serif}>VNINDEX</p>
                <p className="my-1 text-6xl font-black leading-none md:text-[104px]" style={{ ...serif, color: color(vn.change) }}>{signed(vn.change)}<span className="text-2xl"> điểm</span></p>
                <p className="font-bold">Đóng cửa / hiện tại {num(vn.close)}, {signed(vn.pct)}%</p>
                <ul className="mt-2 list-['–__'] pl-4">{notes.map(n => <li key={n}>{n}</li>)}</ul>
              </div>
              <div className="h-40 overflow-hidden md:h-[280px]" style={{ maskImage: FADE }}><Hero closes={vn.closes} /></div>
            </div>

            <div className="grid divide-black/20 border-b border-black/20 md:grid-cols-3 md:divide-x">
              <Stat big={sectors[0] ? `${signed(sectors[0][1])}` : '—'} unit="%" tone={color(sectors[0]?.[1] ?? 0)}
                title={sectors[0] ? `${sectors[0][0]} dẫn đầu ${sectors.length} ngành` : 'Chưa có dữ liệu ngành'}>
                {gainers.length} ngành tăng, {losers.length} ngành giảm.{losers[0] && ` Giảm mạnh nhất: ${losers[0][0]} ${signed(losers[0][1])}%.`}
              </Stat>
              <Stat big={ma20 == null ? '—' : num(ma20, 0)} unit="%" tone={(ma20 ?? 0) >= 50 ? UP : DOWN} title="số mã nằm trên MA20">
                Phiên trước {pc(ma20Prev)}. Trên MA10: {pc(ma10)}; trên MA50: {pc(ma50)}.
                {belowMa.length ? ` VNINDEX dưới ${belowMa.join(', ')}.` : ' VNINDEX trên MA10, MA20, MA50.'}
              </Stat>
              <Stat big={net == null ? '—' : signed(net, 0)} unit="tỷ" tone={color(net ?? 0)}
                title={net == null ? (flows.failed ? 'Không lấy được dữ liệu khối ngoại' : 'Đang tải khối ngoại...') : `khối ngoại ${net >= 0 ? 'mua' : 'bán'} ròng trên HOSE, phiên thứ ${run} liên tiếp`}>
                {net != null && `Số liệu phiên ${days.at(-1)!.date.split('-').reverse().join('/')}.`}
              </Stat>
            </div>

            <div className="grid gap-5 pt-4 md:grid-cols-4">
              <section>
                <h3 className={heading}>Ngành</h3>
                <p>▲ {gainers.slice(0, 3).map(([n, v]) => `${n} ${signed(v)}%`).join(', ') || 'Không có'}</p>
                <p className="mt-1">▼ {losers.slice(0, 3).map(([n, v]) => `${n} ${signed(v)}%`).join(', ') || 'Không có'}</p>
              </section>
              <section>
                <h3 className={heading}>Khối ngoại</h3>
                <div className="grid grid-cols-2 gap-2">
                  <Values title="Mua ròng" tone={UP} unit="tỷ" items={foreignItems(flows.data?.topBuy)} />
                  <Values title="Bán ròng" tone={DOWN} unit="tỷ" items={foreignItems(flows.data?.topSell)} />
                </div>
              </section>
              <section>
                <h3 className={heading}>Ảnh hưởng tới VNINDEX</h3>
                <div className="grid grid-cols-2 gap-2">
                  <Values title="Tăng điểm" tone={UP} unit="điểm" items={impact.filter(x => x[1] > 0).slice(0, 3)} />
                  <Values title="Giảm điểm" tone={DOWN} unit="điểm" items={impact.filter(x => x[1] < 0).slice(-3).reverse()} />
                </div>
              </section>
              <section>
                <h3 className={heading}>GTGD theo vốn hoá</h3>
                {groups.map(g => <p key={g.name}>{g.name} <b>{num(g.now, 0)} tỷ</b> <Delta v={g.pct} /></p>)}
              </section>
            </div>
            <p className="mt-4 text-center text-xs text-[#5c574b]">
              Stock AI • Độ rộng, ngành, điểm ảnh hưởng và GTGD là ước tính trên {rows.length} mã đang theo dõi, không phải toàn thị trường.
            </p>
          </>
        )}
      </div>
    </dialog>
  );
}
