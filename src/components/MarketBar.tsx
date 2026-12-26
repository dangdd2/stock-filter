"use client";

import { useMemo, type ReactNode } from 'react';
import { distributionDays } from '@/components/MarketPulse';
import { marketHealth } from '@/lib/marketHealth';
import { getSector } from '@/lib/sectors';
import type { StockIndicatorResult } from '@/types';

const SECTORS = ['Ngân hàng', 'Chứng khoán', 'Bất động sản'];
const pct = (d: StockIndicatorResult) => d.changePct ?? 0;

/** Dải tóm tắt thị trường, cùng cách tính với "Nhịp đập TT". */
export default function MarketBar({ data, children }: { data: StockIndicatorResult[]; children: ReactNode }) {
  const m = useMemo(() => {
    const rows = data.filter(d => !d.error && d.price > 0);
    if (!rows.length) return null;
    const health = marketHealth(rows, 1)[0];
    const sectors = SECTORS.map(name => {
      const list = rows.filter(d => getSector(d.ticker) === name);
      const up = list.filter(d => pct(d) > 0).length, down = list.filter(d => pct(d) < 0).length;
      return { name, up, down, flat: list.length - up - down, avg: list.length ? list.reduce((s, d) => s + pct(d), 0) / list.length : null };
    });
    return {
      trend: rows.filter(d => pct(d) > 0).length - rows.filter(d => pct(d) < 0).length,
      mood: Math.round(health?.mood ?? 50), risk: health?.risk ?? 0,
      days: distributionDays(rows), sectors,
    };
  }, [data]);

  const trend = !m ? null : m.trend > 0 ? ['Tăng', 'text-emerald-400', 'bg-emerald-500'] : m.trend < 0 ? ['Giảm', 'text-rose-500', 'bg-rose-500'] : ['Đi ngang', 'text-amber-400', 'bg-amber-400'];

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-slate-400">
      {children}
      {!m || !trend ? <span role="status">Đang tải dữ liệu thị trường...</span> : (
        // chỉ hiện xu hướng; rê chuột hoặc bấm để xem chi tiết
        <span className="relative group ml-auto">
          <button aria-describedby="market-detail" className="flex items-center gap-2 rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-semibold">
            <span className={`w-2.5 h-2.5 rounded-full ${trend[2]}`} />Xu hướng: <b className={trend[1]}>{trend[0]}</b>
          </button>
          <span id="market-detail" role="tooltip" className="invisible group-hover:visible group-focus-within:visible absolute right-0 top-full z-40 flex w-72 flex-col gap-2 rounded-xl border border-slate-700 bg-slate-800 p-4 shadow-xl">
            <span>Tâm lý <b className="text-slate-100">{m.mood < 25 ? 'Rất sợ hãi' : m.mood < 45 ? 'Sợ hãi' : m.mood <= 55 ? 'Trung tính' : m.mood <= 75 ? 'Hưng phấn' : 'Rất hưng phấn'}</b></span>
            <span>Rủi ro <b className="text-slate-100">{m.risk < 0.3 ? 'Rủi ro thấp' : m.risk < 0.7 ? 'Rủi ro vừa' : 'Rủi ro cao'}</b></span>
            <span>Ngày phân phối <b className="text-rose-500">{m.days ?? '—'}</b></span>
            <span className="flex flex-col items-start gap-2 border-l border-slate-700 pl-4">
              <b className="text-slate-100">Ngành</b>
              {m.sectors.map(s => (
                <span key={s.name} title={`${s.up} tăng, ${s.flat} đứng, ${s.down} giảm`} className="flex items-center gap-2 rounded-md border border-slate-700 px-2 py-1 text-xs font-semibold text-slate-100">
                  {s.name} <span className={(s.avg ?? 0) < 0 ? 'text-rose-500' : 'text-emerald-400'}>{s.avg == null ? '—' : `${s.avg > 0 ? '+' : ''}${s.avg.toFixed(2)}%`}</span>
                  <span aria-hidden="true" className="flex w-10 h-1.5 overflow-hidden rounded-full">
                    <span className="bg-emerald-500" style={{ flexGrow: s.up }} />
                    <span className="bg-amber-400" style={{ flexGrow: s.flat }} />
                    <span className="bg-rose-500" style={{ flexGrow: s.down }} />
                  </span>
                </span>
              ))}
            </span>
          </span>
        </span>
      )}
    </div>
  );
}
