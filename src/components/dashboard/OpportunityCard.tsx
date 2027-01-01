import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import ExpandButton from '@/components/dashboard/ExpandButton';
import SetupDetail from '@/components/SetupDetail';
import { findOpportunities, SETUPS, type Opportunity, type Status } from '@/lib/opportunities';
import SetupIcon from '@/components/SetupIcon';
import type { StockIndicatorResult } from '@/types';

const STAGE: Partial<Record<Status, [string, string]>> = {
  fired: ['Đã có điểm mua', 'text-emerald-400'], near: ['Sắp tới điểm mua', 'text-amber-400'], retest: ['Quay lại điểm mua', 'text-violet-400'],
};
const ORDER: Status[] = ['fired', 'near', 'retest'];
const k = (v: number) => (v / 1000).toFixed(2);
const gain = (v: number) => `+${v.toFixed(1)}%`;

interface Props { data: StockIndicatorResult[]; onPick: (ticker: string) => void; onOpenAll: () => void; full: boolean; onToggle: () => void }
const POP_W = 360;

export default function OpportunityCard({ data, onPick, onOpenAll, full, onToggle }: Props) {
  // khung xem nhanh khi rê chuột: trễ một chút để lướt qua không bật, và đủ thời gian đưa chuột vào khung
  const [peek, setPeek] = useState<{ o: Opportunity; left: number; top: number } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const hold = () => clearTimeout(timer.current);
  const leave = () => { hold(); timer.current = setTimeout(() => setPeek(null), 200); };
  const enter = (o: Opportunity) => (e: PointerEvent<HTMLElement>) => {
    if (e.pointerType !== 'mouse') return;
    const r = e.currentTarget.getBoundingClientRect();
    const x = e.clientX, y = r.top;
    hold();
    timer.current = setTimeout(() => setPeek({
      o,
      left: x + 24 + POP_W > window.innerWidth ? Math.max(8, x - POP_W - 24) : x + 24,
      top: Math.max(8, Math.min(y - 120, window.innerHeight - 608)),
    }), 300);
  };
  const pick = (ticker: string) => { hold(); setPeek(null); onPick(ticker); };
  useEffect(() => () => clearTimeout(timer.current), []);
  // trang cuộn thì khung lệch khỏi dòng đang xem nên đóng lại
  useEffect(() => {
    if (!peek) return;
    const close = (e: Event) => { if (!(e.target instanceof Element && e.target.closest('[data-peek]'))) setPeek(null); };
    window.addEventListener('scroll', close, true);
    return () => window.removeEventListener('scroll', close, true);
  }, [peek]);
  // mỗi mã lấy một thiết lập: ưu tiên đã có điểm mua, rồi tới lãi còn lại cao nhất
  const list = useMemo(() => {
    const seen = new Set<string>();
    return findOpportunities(data)
      .filter(o => STAGE[o.status] && o.remainPct > 0)
      .sort((a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status) || b.remainPct - a.remainPct)
      .filter(o => !seen.has(o.ticker) && !!seen.add(o.ticker));
  }, [data]);
  const top = list[0];

  return (
    <section className={`bg-slate-800 border border-slate-700 rounded-xl p-3 ${full ? 'flex min-h-[calc(100dvh-6rem)] flex-col' : ''}`}>
      <div className="flex items-center justify-between gap-2 mb-2">
        <h2 className="font-bold">Cơ hội tiềm năng <span className="text-emerald-400">{list.length} đang mở</span></h2>
        <div className="flex items-center gap-2">
          <button onClick={onOpenAll} className="rounded-lg border border-violet-500 px-3 py-1 text-xs font-semibold text-violet-300">Xem tất cả</button>
          <ExpandButton full={full} onClick={onToggle} />
        </div>
      </div>
      {!top ? <p className="text-sm text-slate-400">Chưa có mã nào ở gần điểm mua.</p> : (
        <div className={`grid gap-3 md:grid-cols-[190px_1fr] ${full ? 'flex-1 xl:grid-cols-[260px_1fr]' : ''}`}>
          <button onClick={() => pick(top.ticker)} onPointerEnter={enter(top)} onPointerLeave={leave} className="flex flex-col items-stretch justify-start rounded-lg bg-violet-500/10 p-3 text-left">
            <span className={`text-xs font-semibold ${STAGE[top.status]![1]}`}>{STAGE[top.status]![0]}</span>
            <b className="block text-2xl text-violet-300">{top.ticker}</b>
            <span className="flex items-center gap-1.5 text-xs"><SetupIcon type={top.type} />{SETUPS[top.type]}</span>
            <span className="mt-2 block text-xs text-slate-400">Lãi còn lại tới mục tiêu</span>
            <b className="text-3xl text-emerald-400">{gain(top.remainPct)}</b>
            <span className="mt-2 grid grid-cols-3 gap-1 text-xs text-slate-400">
              {([['Điểm mua', top.entry], ['Mục tiêu', top.target], ['Cắt lỗ', top.stop]] as const).map(([label, v]) => (
                <span key={label}>{label}<b className="block text-slate-100">{k(v)}</b></span>
              ))}
            </span>
          </button>
          <div className="self-start overflow-x-auto">
            <table className="w-full text-sm whitespace-nowrap">
              <thead className="text-xs text-slate-400"><tr>{['Mã', 'Giai đoạn', 'Chiến lược', 'Lãi còn lại'].map(t => <th key={t} className="px-2 py-1 text-left font-medium">{t}</th>)}</tr></thead>
              <tbody>
                {(full ? list : list.slice(0, 7)).map(o => (
                  <tr key={o.ticker} onClick={() => pick(o.ticker)} onPointerEnter={enter(o)} onPointerLeave={leave} className="border-t border-slate-700 cursor-pointer hover:bg-slate-700/50">
                    <td className="px-2 py-1.5"><button className="font-bold text-violet-300">{o.ticker}</button></td>
                    <td className={`px-2 ${STAGE[o.status]![1]}`}>{STAGE[o.status]![0]}</td>
                    <td className="px-2"><span className="flex items-center gap-1.5"><SetupIcon type={o.type} />{SETUPS[o.type]}</span></td>
                    <td className="px-2 text-right font-semibold text-emerald-400">{gain(o.remainPct)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
      <p className="mt-2 text-xs text-slate-500">Lọc tự động theo quy tắc kỹ thuật, không phải khuyến nghị mua bán.</p>
      {peek && (
        <div data-peek onPointerEnter={hold} onPointerLeave={leave} style={{ left: peek.left, top: peek.top, width: POP_W }}
          className="fixed z-50 max-h-[calc(100dvh-1rem)] space-y-2 overflow-y-auto rounded-xl border border-slate-600 bg-slate-800 p-3 shadow-2xl">
          <div className="flex items-center justify-between gap-2">
            <b className="text-lg text-violet-300">{peek.o.ticker}</b>
            <button onClick={() => pick(peek.o.ticker)} className="rounded-lg border border-violet-500 px-2 py-1 text-xs font-semibold text-violet-300">Mở biểu đồ</button>
          </div>
          <SetupDetail key={peek.o.ticker} o={peek.o} compact />
        </div>
      )}
    </section>
  );
}
