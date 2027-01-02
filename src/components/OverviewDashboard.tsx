import { useEffect, useState } from 'react';
import ExpandButton from '@/components/dashboard/ExpandButton';
import { tone } from '@/lib/treemap';
import HeatmapView from '@/components/dashboard/HeatmapView';
import LiveMarket from '@/components/dashboard/LiveMarket';
import IndexPanel from '@/components/dashboard/IndexPanel';
import WorldPanel from '@/components/dashboard/WorldPanel';
import FlowPanel from '@/components/dashboard/FlowPanel';
import AiNewsPanel from '@/components/dashboard/AiNewsPanel';
import MacroBoard from '@/components/MacroBoard';
import EventsTab from '@/components/dashboard/EventsTab';
import OpportunityCard from '@/components/dashboard/OpportunityCard';
import MarketPulse from '@/components/MarketPulse';
import CryptoPanel from '@/components/dashboard/CryptoPanel';
import { montserrat } from '@/lib/fonts';
import { getSector } from '@/lib/sectors';
import type { StockIndicatorResult, Watchlist } from '@/types';

interface Props { data: StockIndicatorResult[]; onTickerClick: (t: string) => void; onOpenOpportunity: () => void; myTickers: string[]; watchlists: Watchlist[] }

const AREAS = [['vn', 'Chỉ số Việt Nam'], ['world', 'Quốc tế'], ['crypto', 'Crypto'], ['events', 'Sự kiện'], ['macro', 'Vĩ mô']] as const;

const TABS = [['heatmap', 'Bản đồ nhiệt'], ['news', 'AI cập nhật'], ['top', 'Top cổ phiếu'], ['flow', 'Dòng tiền']] as const;

const frame = 'rounded-2xl border border-slate-700 bg-slate-900 p-2 shadow-xl';
const card = 'bg-slate-800 border border-slate-700 rounded-xl p-3';
const num = (n: number, d = 0) => n.toLocaleString('vi-VN', { maximumFractionDigits: d });
const pct = (n: number) => `${n > 0 ? '+' : ''}${num(n, 2)}%`;
const signalOf = (d: StockIndicatorResult) =>
  d.macdBullishCross ? 'MACD cắt lên' : d.rsiBullishCross30 ? 'RSI vượt lại 30' : d.bbLowerReentry ? 'Trở lại trong dải BB' : null;

export default function OverviewDashboard({ data, onTickerClick, onOpenOpportunity, myTickers, watchlists }: Props) {
  // khối đang phóng to: chiếm chỗ hai cột đầu, cột tổng quan bên phải giữ nguyên
  const [focus, setFocus] = useState<'index' | 'opp' | 'heat' | null>(null);
  const toggle = (id: 'index' | 'opp' | 'heat') => { setFocus(f => (f === id ? null : id)); window.scrollTo(0, 0); };
  useEffect(() => {
    if (!focus) return;
    // đang mở pop-up (khung chatbot ẩn không tính) thì Esc không thu nhỏ
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.querySelector('[role="dialog"]:not([hidden])')) setFocus(null); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [focus]);
  const [area, setArea] = useState<(typeof AREAS)[number][0]>('vn');
  const [tab, setTab] = useState<(typeof TABS)[number][0]>('heatmap');
  const rows = data.filter(d => !d.error && d.price > 0 && d.volume > 0).map(d => ({
    d, symbol: d.ticker, sector: getSector(d.ticker), pct: d.changePct ?? 0,
    value: d.price * d.volume / 1e9, price: d.price, change: d.change ?? null,
    volume: d.volume, avg: d.avgVolume20d ?? null, rel: d.relVolume ?? null,
  })).sort((a, b) => b.value - a.value);
  if (!rows.length) return <div className={`${card} text-slate-400`}>Đang chờ dữ liệu. Tải lại trang nếu chưa thấy gì.</div>;

  const sectors = Array.from(new Set(rows.map(r => r.sector))).map(name => {
    const items = rows.filter(r => r.sector === name);
    const value = items.reduce((s, r) => s + r.value, 0);
    return { name, items, value, pct: items.reduce((s, r) => s + r.pct * r.value, 0) / value };
  }).sort((a, b) => b.value - a.value);
  const picks = rows.filter(r => signalOf(r.d)).slice(0, 7);

  const movers: [string, typeof rows][] = [
    ['Tăng mạnh', rows.filter(r => r.pct > 0).sort((a, b) => b.pct - a.pct)],
    ['Giảm mạnh', rows.filter(r => r.pct < 0).sort((a, b) => a.pct - b.pct)],
    ['Giá trị khớp lớn', rows],
  ];

  return (
    <div className={`${montserrat.className} dash-compact grid gap-3 items-start xl:h-full xl:min-h-0 xl:items-stretch ${focus ? 'xl:grid-cols-[minmax(0,1fr)_360px] xl:grid-rows-[minmax(0,1fr)]' : 'xl:grid-cols-2 xl:grid-rows-[minmax(0,1fr)_minmax(0,1fr)] 2xl:grid-cols-[minmax(500px,1fr)_minmax(0,1.35fr)_360px] 2xl:grid-rows-[minmax(0,1fr)]'}`}>
      <div className={`${frame} flex min-w-0 flex-col gap-2 h-[calc(100dvh-6rem)] xl:h-full xl:min-h-0 ${focus === null ? 'xl:row-span-2 2xl:row-span-1' : focus === 'index' ? '' : 'hidden'}`}>
        <div role="tablist" className="flex shrink-0 flex-wrap items-center gap-0.5 border-b border-slate-700 pb-2">
          {AREAS.map(([id, label]) => (
            <button key={id} role="tab" aria-selected={area === id} onClick={() => setArea(id)}
              className={`whitespace-nowrap rounded-md px-2 py-1 text-sm font-semibold ${area === id ? 'bg-slate-700' : 'text-slate-400 hover:text-slate-200'}`}>{label}</button>
          ))}
          <ExpandButton full={focus === 'index'} onClick={() => toggle('index')} className="ml-auto hidden xl:block" />
        </div>
        {area === 'vn' ? (
          <IndexPanel data={data} onTickerClick={onTickerClick}>
            <section className={card}>
              <h2 className="font-bold mb-2">Thị trường live <span className="text-xs font-normal text-slate-400">Top 50 thanh khoản</span></h2>
              <LiveMarket data={data} onTickerClick={onTickerClick} />
            </section>
          </IndexPanel>
        ) : (
          // key: đổi tab thì cuộn lại từ đầu
          <div key={area} className="thin-scroll min-h-0 flex-1 space-y-3 overflow-y-auto pr-1.5">
            {area === 'world' ? <WorldPanel /> : area === 'crypto' ? <CryptoPanel /> : area === 'events' ? <EventsTab /> : <MacroBoard compact />}
          </div>
        )}
      </div>

      <div className={`space-y-3 min-w-0 xl:min-h-0 xl:overflow-y-auto ${focus === 'index' ? 'hidden' : ''}`}>
        <div className={focus === 'heat' ? 'hidden' : ''}>
          <OpportunityCard data={data} onPick={onTickerClick} onOpenAll={() => onOpenOpportunity()} full={focus === 'opp'} onToggle={() => toggle('opp')} />
        </div>
        <section className={`${card} ${focus === 'opp' ? 'hidden' : focus === 'heat' ? 'min-h-[calc(100dvh-6rem)] xl:min-h-full' : ''}`}>
          <div role="tablist" className="flex flex-wrap gap-1 mb-3">
            {TABS.map(([id, label]) => (
              <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)}
                className={`whitespace-nowrap rounded-md px-2.5 py-1 text-sm font-semibold ${tab === id ? 'bg-slate-700' : 'text-slate-400'}`}>{label}</button>
            ))}
            <ExpandButton full={focus === 'heat'} onClick={() => toggle('heat')} className="ml-auto" />
          </div>
          {tab === 'heatmap' && <HeatmapView data={data} watchlists={watchlists} full={focus === 'heat'} onPick={onTickerClick} />}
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

      <aside className={`${frame} space-y-3 min-w-0 xl:min-h-0 xl:overflow-y-auto ${focus ? '' : 'xl:col-start-2 2xl:col-start-auto'}`}>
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
