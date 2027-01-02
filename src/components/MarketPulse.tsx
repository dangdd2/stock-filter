import { useState, type ReactNode } from 'react';
import { Montserrat } from 'next/font/google';
import { Building2, CalendarDays, TrendingUp } from 'lucide-react';
import EffortResult from '@/components/EffortResult';
import HealthCharts from '@/components/HealthCharts';
import { marketHealth } from '@/lib/marketHealth';
import { tone } from '@/lib/treemap';
import type { StockIndicatorResult } from '@/types';

const montserrat = Montserrat({ subsets: ['latin', 'vietnamese'] });

function Heading({ icon, color, children }: { icon: ReactNode; color: string; children: ReactNode }) {
  return (
    <h2 className="flex items-center gap-2 text-base font-bold">
      <span className={`grid h-6 w-6 place-content-center rounded-md text-white ${color}`} aria-hidden="true">{icon}</span>{children}
    </h2>
  );
}

// Trần tím, sàn xanh dương (ước theo biên độ 7% của HOSE)
const chipColor = (p: number) => (Math.abs(p) >= 6.7 && Math.abs(p) <= 7.05 ? (p > 0 ? '#c04df9' : '#4d9bff') : tone(p));

type Sector = { name: string; pct: number };
interface Props { data: StockIndicatorResult[]; sectors: Sector[]; onTickerClick: (t: string) => void }

const COLORS = ['#19c964', '#8fbf4d', '#ffa53a', '#ff6a45', '#f0384a'];
const num = (n: number, d = 0) => n.toLocaleString('vi-VN', { maximumFractionDigits: d });

function Gauge({ title, ratio, value, note, color }: { title: string; ratio: number; value: string; note: string; color: string }) {
  return (
    <div className="text-center">
      <p className="text-sm font-semibold">{title}</p>
      <svg viewBox="0 0 100 58" className="w-full" aria-hidden="true">
        <g>
        {COLORS.map((c, i) => <path key={c} d="M8 52 A42 42 0 0 1 92 52" fill="none" stroke={c} strokeWidth="10" pathLength="100" strokeDasharray="19 100" strokeDashoffset={-i * 20} />)}
        </g>
        <path d="M17 52 L27 48 L27 56 Z" fill="#fff" transform={`rotate(${Math.min(1, Math.max(0, ratio)) * 180} 50 52)`} />
        <text x="50" y="52" textAnchor="middle" fontSize="17" fontWeight="800" fill="currentColor">{value}</text>
      </svg>
      <p className="text-sm font-semibold" style={{ color }}>{note}</p>
    </div>
  );
}

/** Ngày phân phối tính trên rổ theo dõi: giá giảm ≥ 0,2% (theo trọng số giá trị) và giá trị khớp cao hơn phiên trước. */
export function distributionDays(data: StockIndicatorResult[], sessions = 25): number | null {
  const usable = data.filter(d => (d.closes60d?.length ?? 0) > sessions + 1 && (d.volumes60d?.length ?? 0) > sessions + 1);
  if (!usable.length) return null;
  let count = 0;
  for (let back = 1; back <= sessions; back++) {
    let now = 0, before = 0, weighted = 0;
    for (const d of usable) {
      const c = d.closes60d!, v = d.volumes60d!;
      const close = c[c.length - back], prev = c[c.length - back - 1];
      const value = close * v[v.length - back];
      now += value;
      before += prev * v[v.length - back - 1];
      weighted += value * (close / prev - 1);
    }
    if (now > before && weighted / now <= -0.002) count++;
  }
  return count;
}

export default function MarketPulse({ data, sectors, onTickerClick }: Props) {
  const [tab, setTab] = useState<'pulse' | 'effort' | 'health'>('pulse');
  const rows = data.filter(d => !d.error && d.price > 0 && d.volume > 0);
  if (!rows.length) return null;
  const pctOf = (d: StockIndicatorResult) => d.changePct ?? 0;
  const up = rows.filter(d => pctOf(d) > 0).length, down = rows.filter(d => pctOf(d) < 0).length;
  const health = marketHealth(rows);
  const latest = health[health.length - 1];
  const mood = Math.round(latest?.mood ?? 50);
  const risk = latest?.risk ?? 0;
  const moodNote = mood < 25 ? 'Rất sợ hãi' : mood < 45 ? 'Sợ hãi' : mood <= 55 ? 'Trung tính' : mood <= 75 ? 'Hưng phấn' : 'Rất hưng phấn';
  const riskNote = risk < 0.3 ? 'Rủi ro thấp' : risk < 0.7 ? 'Rủi ro vừa' : 'Rủi ro cao';
  const days = distributionDays(rows);
  const greens = sectors.filter(s => s.pct > 0).sort((a, b) => b.pct - a.pct).map(s => s.name);
  const leaders = [...rows].sort((a, b) => b.price * b.volume - a.price * a.volume).slice(0, 12);

  return (
    <section className={`${montserrat.className} bg-slate-800 border border-slate-700 rounded-xl p-3`}>
      <div role="tablist" className="flex gap-1 mb-3 p-1 rounded-lg border border-slate-700">
        {([['pulse', 'Nhịp đập TT'], ['effort', 'Nỗ lực kết quả'], ['health', 'Sức khỏe TT']] as const).map(([id, text]) => (
          <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)}
            className={`flex-1 whitespace-nowrap py-2 rounded-md text-[13px] font-semibold ${tab === id ? 'bg-slate-700' : 'text-slate-200 hover:bg-slate-700/50'}`}>{text}</button>
        ))}
      </div>
      {tab === 'effort' ? <EffortResult data={rows} /> : tab === 'health' ? <HealthCharts points={health} /> : <div className="divide-y divide-slate-700 space-y-3 [&>div]:pt-3">
      <div className="!pt-0">
        <div className="mb-3"><Heading icon={<TrendingUp size={15} />} color="bg-emerald-500">Tổng quan thị trường</Heading></div>
        <div className="grid grid-cols-3 gap-2">
          <div className="text-center">
            <p className="text-sm font-semibold">Xu hướng</p>
            <p className="text-5xl leading-snug" aria-hidden="true" style={up === down ? undefined : { filter: `grayscale(1) sepia(1) saturate(8) hue-rotate(${up > down ? '90deg' : '-50deg'}) drop-shadow(0 0 8px ${tone(up - down)})` }}>{up > down ? '🐂' : down > up ? '🐻' : '⚖️'}</p>
            <p className="font-bold" style={{ color: tone(up - down) }}>{up > down ? 'TĂNG' : down > up ? 'GIẢM' : 'ĐI NGANG'}</p>
          </div>
          <Gauge title="Tâm lý" ratio={mood / 100} value={String(mood)} note={moodNote} color={tone(mood - 50)} />
          <Gauge title="Rủi ro" ratio={risk} value={num(risk, 2)} note={riskNote} color={risk < 0.3 ? '#19c964' : risk < 0.7 ? '#ffa53a' : '#f0384a'} />
        </div>
      </div>
      <div>
        <div className="mb-3 flex items-center gap-3">
          <Heading icon={<CalendarDays size={15} />} color="bg-orange-500">Ngày phân phối</Heading>
          <b className="grid h-16 w-16 place-content-center rounded-full bg-rose-500/20 text-3xl font-bold text-rose-500">{days ?? '—'}</b>
        </div>
        <p className="text-sm font-medium leading-relaxed">Số phiên trong 25 phiên gần nhất mà rổ theo dõi giảm từ 0,2% kèm giá trị khớp tăng.</p>
      </div>
      <div>
        <div className="mb-3"><Heading icon={<Building2 size={15} />} color="bg-purple-500">Ngành nghề nổi bật</Heading></div>
        <p className="mb-3 px-1 text-sm font-medium leading-relaxed">
          {up} mã tăng, {down} mã giảm. {greens.length ? <>Ngành giữ sắc xanh: <b>{greens.join(', ')}</b>.</> : 'Chưa có ngành nào tăng.'}
        </p>
        <div className="flex flex-wrap gap-2">
          {leaders.map(d => (
            <button key={d.ticker} onClick={() => onTickerClick(d.ticker)} className="px-2.5 py-1 rounded-md bg-slate-700 text-sm font-semibold hover:bg-slate-600">
              <b className="mr-2 text-violet-400">{d.ticker}</b><span style={{ color: chipColor(pctOf(d)) }}>{num(pctOf(d), 1)}%</span>
            </button>
          ))}
        </div>
      </div>
      </div>}
    </section>
  );
}
