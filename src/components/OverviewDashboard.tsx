import { useState } from 'react';
import { layout, tone } from '@/components/MoneyFlowDashboard';
import LiveMarket from '@/components/dashboard/LiveMarket';
import IndexPanel from '@/components/dashboard/IndexPanel';
import WorldPanel from '@/components/dashboard/WorldPanel';
import FlowPanel from '@/components/dashboard/FlowPanel';
import AiNewsPanel from '@/components/dashboard/AiNewsPanel';
import MacroBoard from '@/components/MacroBoard';
import OpportunityCard from '@/components/dashboard/OpportunityCard';
import MarketPulse from '@/components/MarketPulse';
import { getSector } from '@/lib/sectors';
import type { StockIndicatorResult } from '@/types';

interface Props { data: StockIndicatorResult[]; onTickerClick: (t: string) => void; onOpenOpportunity: (ticker?: string) => void; myTickers: string[] }

const AREAS = [['vn', 'Chỉ số Việt Nam'], ['world', 'Quốc tế'], ['macro', 'Vĩ mô']] as const;

const TABS = [['heatmap', 'Bản đồ nhiệt'], ['news', 'AI cập nhật'], ['top', 'Top cổ phiếu'], ['flow', 'Dòng tiền']] as const;

const card = 'bg-slate-800 border border-slate-700 rounded-xl p-3';
const num = (n: number, d = 0) => n.toLocaleString('vi-VN', { maximumFractionDigits: d });
const pct = (n: number) => `${n > 0 ? '+' : ''}${num(n, 2)}%`;
const signalOf = (d: StockIndicatorResult) =>
  d.macdBullishCross ? 'MACD cắt lên' : d.rsiBullishCross30 ? 'RSI vượt lại 30' : d.bbLowerReentry ? 'Trở lại trong dải BB' : null;

export default function OverviewDashboard({ data, onTickerClick, onOpenOpportunity, myTickers }: Props) {
  const [area, setArea] = useState<(typeof AREAS)[number][0]>('vn');
  const [tab, setTab] = useState<(typeof TABS)[number][0]>('heatmap');
  const rows = data.filter(d => !d.error && d.price > 0 && d.volume > 0).map(d => ({
    d, symbol: d.ticker, sector: getSector(d.ticker), pct: d.changePct ?? 0,
    value: d.price * d.volume / 1e9, price: d.price, change: d.change ?? null,
    volume: d.volume, avg: d.avgVolume20d ?? null, rel: d.relVolume ?? null,
  })).sort((a, b) => b.value - a.value);
  if (!rows.length) return <div className={`${card} text-slate-400`}>Đang chờ dữ liệu. Bấm Refresh nếu chưa thấy gì.</div>;

  const up = rows.filter(r => r.pct > 0).length, down = rows.filter(r => r.pct < 0).length;
  const session = new Date(Math.max(...data.map(d => d.timestamp || 0)) * 1000).toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });
  const sectors = Array.from(new Set(rows.map(r => r.sector))).map(name => {
    const items = rows.filter(r => r.sector === name);
    const value = items.reduce((s, r) => s + r.value, 0);
    return { name, items, value, pct: items.reduce((s, r) => s + r.pct * r.value, 0) / value };
  }).sort((a, b) => b.value - a.value);
  const picks = rows.filter(r => signalOf(r.d)).slice(0, 7);
  const stats: [string, string, string][] = [
    ['Tăng', num(up), 'text-emerald-400'], ['Đứng giá', num(rows.length - up - down), 'text-amber-300'],
    ['Giảm', num(down), 'text-rose-400'], ['KL khớp', num(rows.reduce((s, r) => s + r.volume, 0)), 'text-slate-100'],
    ['GT ước tính (tỷ)', num(rows.reduce((s, r) => s + r.value, 0)), 'text-slate-100'],
  ];

  const movers: [string, typeof rows][] = [
    ['Tăng mạnh', rows.filter(r => r.pct > 0).sort((a, b) => b.pct - a.pct)],
    ['Giảm mạnh', rows.filter(r => r.pct < 0).sort((a, b) => a.pct - b.pct)],
    ['Giá trị khớp lớn', rows],
  ];

  return (
    <div className="grid gap-3 items-start xl:grid-cols-2 2xl:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)_360px]">
      <div className="flex min-w-0 flex-col gap-3 max-h-[calc(100dvh-6rem)] xl:sticky xl:top-20">
        <div role="tablist" className="flex gap-1 rounded-xl border border-slate-700 bg-slate-800 p-1">
          {AREAS.map(([id, label]) => (
            <button key={id} role="tab" aria-selected={area === id} onClick={() => setArea(id)}
              className={`flex-1 rounded-lg py-1.5 text-sm font-semibold ${area === id ? 'bg-slate-700' : 'text-slate-400'}`}>{label}</button>
          ))}
        </div>
        {/* key: đổi tab thì cuộn lại từ đầu */}
        <div key={area} className="min-h-0 flex-1 space-y-3 overflow-y-auto pr-1">
        {area === 'world' && <WorldPanel />}
        {area === 'macro' && <MacroBoard compact />}
        {area === 'vn' && <>
        <IndexPanel data={data} />
        <p className="text-xs text-slate-400">Số liệu cổ phiếu của phiên {session}</p>
        <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
          {stats.map(([label, v, color]) => (
            <div key={label} className={card}><p className="text-xs text-slate-400">{label}</p><p className={`text-sm font-bold ${color}`}>{v}</p></div>
          ))}
        </div>
        <section className={card}>
          <h2 className="font-bold mb-2">Thị trường live <span className="text-xs font-normal text-slate-400">Top 50 thanh khoản</span></h2>
          <LiveMarket data={data} onTickerClick={onTickerClick} />
        </section>
        </>}
        </div>
      </div>

      <div className="space-y-3 min-w-0">
        <OpportunityCard data={data} onOpen={onOpenOpportunity} />
        <section className={card}>
          <div role="tablist" className="flex gap-1 mb-3">
            {TABS.map(([id, label]) => (
              <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)}
                className={`rounded-md px-3 py-1.5 text-sm font-semibold ${tab === id ? 'bg-slate-700' : 'text-slate-400'}`}>{label}</button>
            ))}
          </div>
          {tab === 'heatmap' && (
            <div className="overflow-x-auto">
              <div className="relative h-[620px] min-w-[480px]">
                {layout(sectors, { x: 0, y: 0, w: 100, h: 100 }).map(({ s, ...area }) => (
                  <div key={s.name} className="absolute flex flex-col overflow-hidden border-2 border-slate-800"
                    style={{ left: `${area.x}%`, top: `${area.y}%`, width: `${area.w}%`, height: `${area.h}%` }}>
                    <p title={`${s.name} ${pct(s.pct)}`} className="truncate px-1 text-[11px] font-bold">{s.name}</p>
                    <div className="relative flex-1">
                      {layout(s.items, { x: 0, y: 0, w: 100, h: 100 }).map(({ s: r, ...box }) => {
                        const share = box.w * box.h * area.w * area.h / 1e4; // % diện tích toàn bản đồ
                        return (
                          <button key={r.symbol} onClick={() => onTickerClick(r.symbol)} title={`${r.symbol} ${pct(r.pct)}`} aria-label={`${r.symbol} ${pct(r.pct)}`}
                            className="absolute overflow-hidden border border-slate-900 text-white text-[10px] font-semibold leading-tight"
                            style={{ left: `${box.x}%`, top: `${box.y}%`, width: `${box.w}%`, height: `${box.h}%`, background: tone(r.pct), textShadow: '0 1px 2px #000' }}>
                            {share > 0.35 && r.symbol}{share > 0.8 && <><br />{pct(r.pct)}</>}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
          {tab === 'news' && <AiNewsPanel tickers={rows.map(r => r.symbol)} mine={myTickers} onTickerClick={onTickerClick} />}
          {tab === 'top' && (
            <div className="grid gap-4 sm:grid-cols-3">
              {movers.map(([title, list]) => (
                <div key={title}>
                  <h3 className="text-sm font-semibold mb-1">{title}</h3>
                  {list.slice(0, 10).map(r => (
                    <button key={r.symbol} onClick={() => onTickerClick(r.symbol)} className="w-full flex justify-between py-1.5 text-sm border-b border-slate-700 hover:bg-slate-700">
                      <b>{r.symbol}</b><span style={{ color: tone(r.pct) }}>{pct(r.pct)}</span>
                    </button>
                  ))}
                  {!list.length && <p className="text-sm text-slate-400">Không có mã nào.</p>}
                </div>
              ))}
            </div>
          )}
          {tab === 'flow' && (
            <div>
              <FlowPanel />
              <p className="text-xs text-slate-400 mt-4 mb-2">Giá trị khớp ước tính theo ngành (giá × khối lượng), màu theo mức tăng giảm.</p>
              {sectors.map(s => (
                <div key={s.name} className="flex items-center gap-2 py-1 text-sm">
                  <span className="w-32 truncate">{s.name}</span>
                  <span className="flex-1"><span className="block h-3 rounded" style={{ width: `${s.value / sectors[0].value * 100}%`, background: tone(s.pct) }} /></span>
                  <span className="w-20 text-right tabular-nums">{num(s.value)} tỷ</span>
                  <span className="w-16 text-right tabular-nums" style={{ color: tone(s.pct) }}>{pct(s.pct)}</span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      <aside className="space-y-3 min-w-0 xl:col-span-2 2xl:col-span-1">
        <MarketPulse data={data} sectors={sectors} onTickerClick={onTickerClick} />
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
