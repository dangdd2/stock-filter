import { layout, tone } from '@/components/MoneyFlowDashboard';
import { getSector } from '@/lib/sectors';
import type { StockIndicatorResult } from '@/types';

interface Props { data: StockIndicatorResult[]; onTickerClick: (t: string) => void }

const card = 'bg-slate-800 border border-slate-700 rounded-xl p-3';
const num = (n: number, d = 0) => n.toLocaleString('vi-VN', { maximumFractionDigits: d });
const pct = (n: number) => `${n > 0 ? '+' : ''}${num(n, 2)}%`;
const signalOf = (d: StockIndicatorResult) =>
  d.macdBullishCross ? 'MACD cắt lên' : d.rsiBullishCross30 ? 'RSI vượt lại 30' : d.bbLowerReentry ? 'Trở lại trong dải BB' : null;

export default function OverviewDashboard({ data, onTickerClick }: Props) {
  const rows = data.filter(d => !d.error && d.price > 0 && d.volume > 0).map(d => ({
    d, symbol: d.ticker, sector: getSector(d.ticker), pct: d.changePct ?? 0,
    value: d.price * d.volume / 1e9, price: d.price, change: d.change ?? null,
    volume: d.volume, avg: d.avgVolume20d ?? null, rel: d.relVolume ?? null,
  })).sort((a, b) => b.value - a.value);
  if (!rows.length) return <div className={`${card} text-slate-400`}>Đang chờ dữ liệu. Bấm Refresh nếu chưa thấy gì.</div>;

  const up = rows.filter(r => r.pct > 0).length, down = rows.filter(r => r.pct < 0).length;
  const rsis = rows.flatMap(r => r.d.rsi ?? []);
  const rsi = rsis.length ? rsis.reduce((s, v) => s + v, 0) / rsis.length : null;
  const sectors = Array.from(new Set(rows.map(r => r.sector))).map(name => {
    const items = rows.filter(r => r.sector === name);
    const value = items.reduce((s, r) => s + r.value, 0);
    return { name, items, value, pct: items.reduce((s, r) => s + r.pct * r.value, 0) / value };
  }).sort((a, b) => b.value - a.value);
  const picks = rows.filter(r => signalOf(r.d)).slice(0, 7);
  const trend = up > down ? 'TĂNG' : down > up ? 'GIẢM' : 'ĐI NGANG';
  const strong = [...sectors].sort((a, b) => b.pct - a.pct).slice(0, 3);
  const stats: [string, string, string][] = [
    ['Tăng', num(up), 'text-emerald-400'], ['Đứng giá', num(rows.length - up - down), 'text-amber-300'],
    ['Giảm', num(down), 'text-rose-400'], ['KL khớp', num(rows.reduce((s, r) => s + r.volume, 0)), 'text-slate-100'],
    ['GT ước tính (tỷ)', num(rows.reduce((s, r) => s + r.value, 0)), 'text-slate-100'],
  ];

  return (
    <div className="grid gap-3 xl:grid-cols-[1fr_320px]">
      <div className="space-y-3 min-w-0">
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
          {stats.map(([label, v, color]) => (
            <div key={label} className={card}><p className="text-xs text-slate-400">{label}</p><p className={`text-xl font-bold ${color}`}>{v}</p></div>
          ))}
        </div>
        <section className={card}>
          <h2 className="font-bold mb-2">Bản đồ nhiệt theo ngành</h2>
          <div className="grid gap-2 md:grid-cols-3">
            {sectors.slice(0, 9).map(s => (
              <div key={s.name}>
                <p className="flex justify-between text-xs font-semibold mb-1"><span>{s.name}</span><span style={{ color: tone(s.pct) }}>{pct(s.pct)}</span></p>
                <div className="relative h-44">
                  {layout(s.items.slice(0, 12), { x: 0, y: 0, w: 100, h: 100 }).map(({ s: r, ...box }) => (
                    <button key={r.symbol} onClick={() => onTickerClick(r.symbol)} title={`${r.symbol} ${pct(r.pct)}`}
                      className="absolute overflow-hidden border border-slate-900 text-white text-[10px] font-semibold"
                      style={{ left: `${box.x}%`, top: `${box.y}%`, width: `${box.w}%`, height: `${box.h}%`, background: tone(r.pct), textShadow: '0 1px 2px #000' }}>
                      {r.symbol}<br />{pct(r.pct)}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      <aside className="space-y-3">
        <section className={card}>
          <h2 className="font-bold mb-2">Tổng quan thị trường</h2>
          <p className="flex justify-between text-sm">Xu hướng phiên<b style={{ color: tone(up - down) }}>{trend}</b></p>
          <p className="flex justify-between text-sm mt-2">RSI trung bình<b>{rsi === null ? '—' : num(rsi, 1)}</b></p>
          <div className="h-2 mt-1 rounded bg-slate-700"><div className="h-2 rounded bg-blue-400" style={{ width: `${rsi ?? 0}%` }} /></div>
          <p className="text-sm text-slate-300 mt-3">Ngành mạnh nhất: {strong.map(s => `${s.name} (${pct(s.pct)})`).join(', ')}.</p>
        </section>
        <section className={card}>
          <h2 className="font-bold mb-2">Mã có tín hiệu kỹ thuật</h2>
          {picks.length === 0 && <p className="text-sm text-slate-400">Chưa có mã nào đạt tín hiệu.</p>}
          {picks.map(r => (
            <button key={r.symbol} onClick={() => onTickerClick(r.symbol)} className="w-full flex justify-between gap-2 py-1.5 text-sm border-b border-slate-700 hover:bg-slate-700">
              <b className="w-12 text-left text-indigo-300">{r.symbol}</b><span className="flex-1 text-left text-slate-300">{signalOf(r.d)}</span>
              <span style={{ color: tone(r.pct) }}>{pct(r.pct)}</span>
            </button>
          ))}
          <p className="text-[11px] text-slate-500 mt-2">Lọc tự động, không phải khuyến nghị mua bán.</p>
        </section>
      </aside>
    </div>
  );
}
