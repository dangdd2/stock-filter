"use client";

import { useFeed } from '@/lib/feed';
import { useEffect, useState } from 'react';
import { findPivots } from '@/lib/patternRecognition';
import { BADGE, SETUPS, STATUSES, hitRate, isPocketPivot, pocketVolume, type Opportunity } from '@/lib/opportunities';
import SetupIcon from '@/components/SetupIcon';
import SetupChart, { type Geo } from '@/components/SetupChart';
import type { StockChartData as Bar } from '@/lib/stockApi';

const k = (v: number) => (v / 1000).toFixed(2);
const sign = (v: number) => `${v > 0 ? '+' : ''}${v.toFixed(1)}%`;
const day = (t: number) => new Date(t * 1000).toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', year: '2-digit' });
const sma = (v: number[], n: number) => v.map((_, i) => i < n - 1 ? null : v.slice(i - n + 1, i + 1).reduce((a, b) => a + b, 0) / n);

/** Các mốc của thiết lập, tính trên chuỗi nến đầy đủ. */
function analyze(o: Opportunity, bars: Bar[]) {
  // chỉ số trong o là theo closes6m → dò độ lệch khớp nhất với chuỗi nến 2 năm
  const c6 = o.item.closes6m!;
  const base = bars.length - c6.length;
  const err = (s: number) => c6.slice(-20).reduce((a, v, i) => a + Math.abs((bars[base + s + c6.length - 20 + i]?.close ?? 0) - v), 0);
  const off = base + [0, -1, 1, -2, 2].reduce((best, s) => err(s) < err(best) ? s : best, 0);
  const find = (from: number, ok: (b: Bar) => boolean) => bars.findIndex((b, i) => i > from && ok(b));

  const from = off + o.from;
  const hit = o.fired === undefined ? find(from, b => b.close > o.entry) : o.fired < 0 ? -1 : off + o.fired;
  const smc = o.type === 'choch' || o.type === 'bos' || o.type === 'hl';
  const zoneAt = o.type === 'choch' ? off + o.points[1].index : smc ? from : -1;
  const zone = bars[zoneAt];
  const touch = zone ? find(o.type === 'choch' ? from : zoneAt + 3, b => b.low <= zone.high) : -1;
  const choch = o.type === 'choch' ? from : -1;
  const lh = o.type === 'choch' ? o.points[0].price : 0;
  return { off, hit, zoneAt, zone, touch, choch, lh };
}

/** Nhãn chữ trắng trên nền màu, canh phải tại x. */
/** Chữ màu nằm trên đường giá, canh phải tại x. */
function Label({ x, y, color, text }: { x: number; y: number; color: string; text: string }) {
  return <text x={x} y={y} textAnchor="end" fill={color} fontSize="12" fontWeight="bold">{text}</text>;
}

function Chart({ o, bars, a, height }: { o: Opportunity; bars: Bar[]; a: ReturnType<typeof analyze>; height?: number }) {
  // đánh số đỉnh/đáy theo thứ tự thời gian cho các mẫu chưa có tên điểm
  const count = { high: 0, low: 0 };
  const points = [...o.points].sort((p, q) => p.index - q.index).map(p => ({
    ...p, i: a.off + p.index,
    name: p.label ?? (o.type === 'round' ? (p.type === 'high' ? 'Miệng cốc' : 'Đáy') : `${p.type === 'high' ? 'Đỉnh' : 'Đáy'} ${++count[p.type]}`),
  }));
  // mở rộng khung nhìn để thấy trọn mẫu hình
  const start = Math.max(0, Math.min(bars.length - 110, points[0].i - 8));
  const view = bars.slice(start);
  const closes = bars.map(b => b.close);
  const pivots = findPivots(view.map(b => b.high), view.map(b => b.low), 4);
  const swings = pivots.flatMap((p, i) => {
    const prev = pivots.slice(0, i).filter(q => q.type === p.type).pop();
    if (!prev) return [];
    const up = p.price > prev.price;
    return [{ ...p, index: p.index + start, up, label: p.type === 'high' ? (up ? 'HH' : 'LH') : (up ? 'HL' : 'LL') }];
  });
  // FVG tăng gần nhất chưa bị lấp
  let gap: { i: number; lo: number; hi: number } | null = null;
  for (let i = bars.length - 1; i >= start + 2 && !gap; i--)
    if (bars[i].low > bars[i - 2].high && bars.slice(i + 1).every(b => b.low > bars[i - 2].high)) gap = { i: i - 2, lo: bars[i - 2].high, hi: bars[i].low };

  const last = bars.length - 1, price = closes[last];
  const fired = a.hit >= start && !!bars[a.hit];
  const pnl = (price / o.entry - 1) * 100;
  const levels = [
    { price: o.target, color: '#059669' },
    { price: o.entry, color: '#2563eb' },
    { price: o.stop, color: '#e11d48' },
  ];

  return (
    <SetupChart key={o.ticker} bars={bars} from={start} levels={levels} height={height}>
      {({ x, y, width: W }: Geo) => {
        const zoneX = x(fired ? a.hit : last);
        return <>
      <rect x={zoneX} y={y(o.target)} width={Math.max(0, W - zoneX)} height={y(o.entry) - y(o.target)} fill="#10b98126" />
      <rect x={zoneX} y={y(o.entry)} width={Math.max(0, W - zoneX)} height={y(o.stop) - y(o.entry)} fill="#f43f5e26" />
      {([[o.target, '#10b981'], [o.entry, '#3b82f6'], [o.stop, '#f43f5e']] as const).map(([v, color]) => (
        <line key={color} x1={zoneX} x2={W} y1={y(v)} y2={y(v)} stroke={color} strokeDasharray="4 3" />
      ))}
      <line x1="0" x2={W} y1={y(price)} y2={y(price)} stroke="#14b8a6" strokeDasharray="1 3" />
      {o.box && <g>
        <rect x={Math.max(0, x(a.off + o.box.from))} y={y(o.box.hi)} width={Math.max(0, x(a.off + o.box.to) - Math.max(0, x(a.off + o.box.from)))} height={y(o.box.lo) - y(o.box.hi)} fill="#3b82f61f" stroke="#3b82f6" strokeDasharray="4 3" />
        <text x={Math.max(0, x(a.off + o.box.from)) + 3} y={y(o.box.hi) - 3} fill="#60a5fa">{o.box.label}</text>
      </g>}
      {a.zone && a.zoneAt >= start && <g>
        <rect x={x(a.zoneAt)} y={y(a.zone.high)} width={x(bars.length - 1) - x(a.zoneAt)} height={y(a.zone.low) - y(a.zone.high)} fill="#8b5cf62e" stroke="#8b5cf6" />
        <text x={x(a.zoneAt) + 3} y={y(a.zone.low) - 3} fill="currentColor">OB</text>
      </g>}
      {gap && <g><rect x={x(gap.i)} y={y(gap.hi)} width={x(bars.length - 1) - x(gap.i)} height={y(gap.lo) - y(gap.hi)} fill="#94a3b833" />
        <text x={x(gap.i) + 3} y={y(gap.hi) + 9} fill="currentColor">FVG</text></g>}
      {o.type === 'round' && points.length === 2
        ? <path d={`M${x(points[0].i)},${y(points[0].price)} Q${x(points[0].i)},${y(points[1].price)} ${x(points[1].i)},${y(points[1].price)} T${x(bars.length - 1)},${y(closes[closes.length - 1])}`} fill="none" stroke="#60a5fa" strokeWidth="1.5" />
        : o.type === 'base' || o.type === 'ai' ? null
        : <polyline points={points.map(p => `${x(p.i)},${y(p.price)}`).join(' ')} fill="none" stroke="#60a5fa" strokeWidth="1.5" />}
      {(o.type === 'triangle' || o.type === 'wedge') && (['high', 'low'] as const).map(type => {
        const edge = points.filter(p => p.type === type && p.name !== 'Chân sóng');
        const first = edge[0], lastPt = edge[edge.length - 1];
        const end = x(bars.length - 1);
        const slope = (y(lastPt.price) - y(first.price)) / (x(lastPt.i) - x(first.i));
        return <line key={type} x1={x(first.i)} y1={y(first.price)} x2={end} y2={y(first.price) + slope * (end - x(first.i))} stroke="#60a5fa" strokeDasharray="3 3" />;
      })}
      {points.map(p => (
        <g key={p.i + p.name} fill="#60a5fa">
          <circle cx={x(p.i)} cy={y(p.price)} r="3.5" />
          <text x={Math.min(W - 25, Math.max(25, x(p.i)))} y={y(p.price) + (p.type === 'high' ? -7 : 14)} textAnchor="middle">{p.name}</text>
        </g>
      ))}
      {(o.type === 'choch' || o.type === 'bos' || o.type === 'hl') && swings.slice(-7).filter(s => !points.some(p => p.i === s.index)).map(s => (
        <g key={s.index + s.type} fill={s.up ? '#22c55e' : '#ef4444'}>
          <circle cx={x(s.index)} cy={y(s.price)} r="3" />
          <text x={x(s.index)} y={y(s.price) + (s.type === 'high' ? -6 : 13)} textAnchor="middle">{s.label}</text>
        </g>
      ))}
      {a.choch >= start && <g stroke="#22c55e"><line x1={x(a.choch) - 40} x2={x(a.choch)} y1={y(a.lh)} y2={y(a.lh)} strokeDasharray="4 2" />
        <text x={x(a.choch)} y={y(a.lh) - 3} fill="#22c55e" stroke="none">CHoCH</text></g>}
      {a.hit >= start && <g><line x1={x(a.hit)} x2={x(a.hit)} y1="0" y2="100%" stroke="#a78bfa" strokeDasharray="3 3" />
</g>}
      {fired && <>
        {/* mũi tên chỉ lên, ngay dưới đáy nến kích hoạt */}
        <path d={`M${x(a.hit)},${y(bars[a.hit].low) + 4}l6,7h-3v7h-6v-7h-3z`} fill="#fff" stroke="#2563eb" strokeWidth="1.5" />
        <line x1={x(a.hit)} y1={y(o.entry)} x2={x(last)} y2={y(price)} stroke={pnl < 0 ? '#f43f5e' : '#10b981'} strokeWidth="2" strokeDasharray="4 2" />
        <circle cx={x(a.hit)} cy={y(o.entry)} r="3.5" fill="#fff" stroke="#2563eb" strokeWidth="1.5" />
        <circle cx={x(last)} cy={y(price)} r="4" fill="#fff" stroke={pnl < 0 ? '#f43f5e' : '#10b981'} strokeWidth="2" />
      </>}
      <Label x={W - 4} y={y(o.target) - 6} color="#10b981" text="Mục tiêu" />
      <Label x={W - 4} y={y(o.entry) - 6} color="#60a5fa" text={fired ? 'Kích hoạt' : 'Dự kiến'} />
      <Label x={W - 4} y={y(o.stop) - 6} color="#fb7185" text="Cắt lỗ" />
      {fired && <Label x={W - 4} y={Math.min(y(price), y(o.entry)) - 22} color={pnl < 0 ? '#fb7185' : '#10b981'} text={`${pnl < 0 ? 'Đang lỗ' : 'Đang lãi'} ${Math.abs(pnl).toFixed(2)}%`} />}
        </>;
      }}
    </SetupChart>
  );
}

export default function SetupDetail({ o, compact }: { o: Opportunity; compact?: boolean }) {
  const [res, setRes] = useState<{ ticker: string; bars?: Bar[] }>();
  const feed = useFeed();
  useEffect(() => {
    let live = true;
    fetch(`/api/chart/${o.ticker}?range=2y&source=${feed}`)
      .then(r => r.ok ? r.json() : Promise.reject())
      .then((bars: Bar[]) => { if (live) setRes({ ticker: o.ticker, bars }); })
      .catch(() => { if (live) setRes({ ticker: o.ticker }); });
    return () => { live = false; };
  }, [o.ticker, feed]);

  const current = res?.ticker === o.ticker ? res : undefined;
  const bars = current?.bars;
  const a = bars && analyze(o, bars);
  const last = (n: number) => bars && sma(bars.map(b => b.close), n)[bars.length - 1];
  const fired = o.status === 'fired' || o.status === 'retest' || o.status === 'ran';

  const price = o.item.price;
  const pct = (v: number, base: number) => (v / base - 1) * 100;
  const GREEN = 'text-emerald-400', RED = 'text-rose-400', AMBER = 'text-amber-400', PLAIN = 'text-slate-300';
  type Row = [label: string, value: string, color: string];
  const level = (v: number) => `${k(v)} (${sign(pct(v, o.entry))})`;
  const rrRow = (label: string, rr: number): Row => [label, `1 : ${rr.toFixed(1)}`, rr < 2 ? AMBER : GREEN];
  const remain: Row = ['Lợi nhuận còn lại', sign(o.remainPct), GREEN];
  const pnl = pct(price, o.entry);
  const pnlRow: Row = [pnl < 0 ? 'Đang lỗ' : 'Đang lãi', `${Math.abs(pnl).toFixed(2)}%`, pnl < 0 ? RED : GREEN];

  // AI Mua/Bán: mục tiêu 2 (+25%) chỉ để tham khảo, quy tắc bán vẫn theo cắt lỗ và MA20
  const target2 = o.entry * 1.25;
  const ma20 = last(20);
  // Bứt phá nền giá: pocket pivot gần nhất trong 10 phiên, và ngưỡng khối lượng cho phiên đang chạy
  let pocket = -1, needVol = 0;
  if (bars && o.type === 'base') {
    const c = bars.map(b => b.close), v = bars.map(b => b.volume);
    for (let i = bars.length - 1; i >= Math.max(0, bars.length - 10) && pocket < 0; i--) if (isPocketPivot(c, v, i)) pocket = i;
    needVol = pocketVolume(c, v, bars.length - 1);
  }

  let plan: Row[];
  if (o.type === 'ai') {
    const buy = o.points[o.points.length - 1].price;
    plan = [
      ['Giá mua gần nhất', k(buy), AMBER],
      ...(o.points.length > 1 ? [['Giá vốn', k(o.entry), AMBER] as Row] : []),
      pnlRow,
      ['Điểm cắt lỗ (giảm 7% từ giá vốn)', level(o.stop), RED],
      ...(ma20 ? [['Bán nếu đóng cửa dưới (MA20 trừ 2%)', k(ma20 * 0.98), RED] as Row] : []),
      ['Mục tiêu 1', level(o.target), GREEN],
      ['Mục tiêu 2', level(target2), GREEN],
      remain,
      rrRow('Tỷ lệ R:R', o.rr),
      rrRow('Tỷ lệ R:R mục tiêu 2', (target2 - o.entry) / (o.entry - o.stop)),
    ];
  } else if (o.type === 'base') {
    plan = [
      [fired ? 'Điểm mua (đã kích hoạt)' : 'Chờ pocket pivot', k(o.entry), AMBER],
      ...(fired ? [pnlRow] : []),
      ...(bars ? [['Pocket pivot gần nhất', pocket >= 0 ? day(bars[pocket].time) : 'Chưa có trong 10 phiên', pocket >= 0 ? GREEN : PLAIN] as Row] : []),
      ...(needVol ? [['KL cần vượt để có pocket pivot', `${(needVol / 1e6).toFixed(2)}M`, PLAIN] as Row] : []),
      ['Điểm cắt lỗ (giảm 7% từ giá mua)', level(o.stop), RED],
      ['Mục tiêu (bằng chiều cao nền)', level(o.target), GREEN],
      remain,
      rrRow('Tỷ lệ R:R', o.rr),
    ];
  } else if (o.type === 'wyckoff') {
    // khớp detect(): đỉnh chân sóng quá gần thì mục tiêu lấy điểm mua cộng chiều cao nền
    const atPeak = o.points.some(p => p.label === 'Chân sóng' && p.price === o.target);
    plan = [
      [`LPS thăm dò ${fired ? '(đã kích hoạt)' : '(chờ kích hoạt)'}`, k(o.entry), AMBER],
      ...(fired ? [pnlRow] : []),
      ...(o.box ? [['SOS (vượt đỉnh nền)', k(o.box.hi), 'text-blue-400'] as Row] : []),
      ['Cắt lỗ (đáy LPS)', level(o.stop), RED],
      [`Mục tiêu (${atPeak ? 'đỉnh chân sóng' : 'chiều cao nền'})`, level(o.target), GREEN],
      remain,
      rrRow('Tỷ lệ R:R', o.rr),
    ];
  } else {
    const smc = o.type === 'choch' || o.type === 'bos' || o.type === 'hl';
    const stopAt = o.type === 'choch' ? 'đáy vùng mua' : o.type === 'hl' ? 'đáy HL' : o.type === 'bos' ? 'đáy gần nhất' : 'huỷ mẫu hình';
    const takeAt = !smc ? '' : o.type === 'choch' && Math.abs(o.rr - 3) >= 0.05 ? ' (kháng cự gần nhất)' : ' (gấp 3 rủi ro)';
    plan = [
      [`Điểm mua ${fired ? '(đã kích hoạt)' : '(chờ kích hoạt)'}`, k(o.entry), AMBER],
      ...(fired ? [pnlRow] : []),
      [`Điểm cắt lỗ (${stopAt})`, level(o.stop), RED],
      [`Điểm chốt lời${takeAt}`, level(o.target), GREEN],
      remain,
      rrRow('Tỷ lệ R:R', o.rr),
    ];
  }
  if (bars) {
    const { win, total } = hitRate(o.type, bars.map(b => b.close), bars.map(b => b.high), bars.map(b => b.low), bars.map(b => b.volume));
    // dưới 5 lệnh thì phần trăm dễ gây hiểu nhầm, chỉ ghi số lần
    plan.push(['Tỷ lệ đạt mục tiêu (lịch sử mã này)',
      total >= 5 ? `${Math.round(win / total * 100)}% (${win}/${total})` : total ? `${win}/${total} lần, mẫu quá ít` : 'Chưa có mẫu', 'text-slate-300']);
  }
  const events: [string, number, string][] = [];
  if (bars && a) {
    if (a.choch >= 0) events.push(['CHoCH tăng', a.choch, k(a.lh)]);
    if (a.zone) events.push(['Vùng mua', a.zoneAt, `${k(a.zone.low)} tới ${k(a.zone.high)}`]);
    else o.points.forEach(p => events.push([p.label ?? (p.type === 'high' ? 'Đỉnh' : 'Đáy'), a.off + p.index, k(p.price)]));
    if (a.touch >= 0) events.push(['Chạm vùng mua', a.touch, '']);
    if (pocket >= 0) events.push(['Pocket pivot', pocket, k(bars[pocket].close)]);
    if (a.hit >= 0 && o.type !== 'ai') events.push(['Kích hoạt', a.hit, k(o.entry)]);
    events.sort((p, q) => p[1] - q[1]);
  }

  return (
    <>
      <div className="flex items-center gap-2 text-sm">
        <span className="flex items-center gap-2 border border-slate-700 rounded-lg px-2 py-1 font-semibold"><SetupIcon type={o.type} />{SETUPS[o.type]}</span>
        <span className={`rounded-lg px-2 py-1.5 font-semibold ${BADGE[o.status]}`}>{STATUSES[o.status]}</span>
      </div>
      <div className="rounded-lg border border-slate-700 p-2">
        {bars && a ? <>
          <Chart o={o} bars={bars} a={a} height={compact ? 220 : undefined} />
        </> : <p className="py-16 text-center text-sm text-slate-500">{current ? 'Không tải được biểu đồ. Chọn lại mã để thử lại.' : 'Đang tải biểu đồ...'}</p>}
      </div>

      <div className="rounded-lg border border-slate-700 p-3">
        <h3 className="font-bold text-sm mb-2">Kế hoạch giao dịch</h3>
        <dl className="grid grid-cols-[1fr_auto] gap-y-1.5 text-sm">
          {plan.map(([label, value, color]) => <div key={label} className="contents"><dt className="text-slate-400">{label}</dt><dd className={`text-right font-semibold ${color}`}>{value}</dd></div>)}
        </dl>
      </div>

      {!compact && o.type === 'ai' && bars && a && (
        <div className="rounded-lg border border-slate-700 p-3">
          <h3 className="font-bold text-sm mb-2">Lịch sử lệnh mua</h3>
          <table className="w-full text-sm">
            <thead className="text-xs text-slate-500"><tr><th className="text-left py-1">Lệnh</th><th className="text-left">Ngày</th><th className="text-right">Giá mua</th><th className="text-right">Lãi/lỗ</th></tr></thead>
            <tbody>{o.points.map((p, n) => {
              const bar = bars[a.off + p.index], gain = pct(price, p.price);
              return (
                <tr key={p.index} className="border-t border-slate-800">
                  <td className="py-1.5">{n + 1}. {p.label}</td>
                  <td className="font-semibold">{bar ? day(bar.time) : ''}</td>
                  <td className="text-right font-semibold">{k(p.price)}</td>
                  <td className={`text-right font-semibold ${gain < 0 ? RED : GREEN}`}>{sign(gain)}</td>
                </tr>
              );
            })}</tbody>
          </table>
        </div>
      )}

      {!compact && o.type !== 'ai' && events.length > 0 && bars && (
        <div className="rounded-lg border border-slate-700 p-3">
          <h3 className="font-bold text-sm mb-2">Cấu tạo thiết lập {SETUPS[o.type]}</h3>
          <table className="w-full text-sm">
            <thead className="text-xs text-slate-500"><tr><th className="text-left py-1">Điểm</th><th className="text-left">Ngày</th><th className="text-right">Giá</th></tr></thead>
            <tbody>{events.map(([name, i, price], n) => bars[i] && (
              <tr key={n} className="border-t border-slate-800">
                <td className="py-1.5"><span className="text-blue-400">● </span>{name}</td>
                <td className="font-semibold">{day(bars[i].time)}</td>
                <td className="text-right font-semibold">{price}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
    </>
  );
}
