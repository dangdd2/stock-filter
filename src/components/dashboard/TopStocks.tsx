"use client";

import { useState } from 'react';
import { useJson } from '@/components/dashboard/useJson';
import { relativeStrength, useFinancials } from '@/components/stockFilterMetrics';
import * as F from '@/lib/topFilters';
import { tone } from '@/lib/treemap';
import type { StockIndicatorResult as Stock } from '@/types';

const FILTERS = [
  ['volume', 'Top khối lượng', 'Khối lượng khớp lớn nhất phiên.'],
  ['high', 'Gần đỉnh 52 tuần', `Cách đỉnh 52 tuần không quá ${F.NEAR_HIGH_PCT}%.`],
  ['base', 'Tích luỹ', `Biên độ 20 phiên không quá ${F.BASE_RANGE_PCT}%, khối lượng 5 phiên không vượt trung bình 20 phiên.`],
  ['ma10', 'Cắt lên MA10', 'Phiên trước đóng cửa tại hoặc dưới MA10, phiên này vượt lên.'],
  ['fars', 'FA+RS', `RS 3 tháng từ ${F.MIN_RS}, ROE 4 quý từ ${F.MIN_ROE}%, lợi nhuận 4 quý tăng.`],
  ['up', 'Uptrend', 'Giá > MA20 > MA50.'],
  ['gain', 'Tăng mạnh', 'Tăng giá nhiều nhất phiên.'],
  ['loss', 'Giảm mạnh', 'Giảm giá nhiều nhất phiên.'],
  ['value', 'Giá trị lớn', 'Giá trị khớp ước tính lớn nhất (giá × khối lượng).'],
] as const;
type Key = (typeof FILTERS)[number][0];
const LIMIT = 10;
const vnd = (n: number) => (n / 1000).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export default function TopStocks({ data, onTickerClick }: { data: Stock[]; onTickerClick: (t: string) => void }) {
  const [key, setKey] = useState<Key>('volume');
  const [all, setAll] = useState(false);
  const stocks = data.filter(s => !s.error && s.price > 0 && s.volume > 0);
  const { data: info } = useJson<{ names: Record<string, string> }>('/api/company-names');
  const symbols = stocks.map(s => s.ticker).sort().join();
  const high = useJson<Record<string, number>>(key === 'high' ? `/api/high52?symbols=${symbols}` : 'data:application/json,{}');

  // FA+RS: lọc RS và thanh khoản trước, chỉ tải báo cáo tài chính của các mã còn lại
  const rs = relativeStrength(stocks);
  const strong = stocks.filter(s => F.liquid(s) && (rs.get(s.ticker)?.['RS-M Cổ phiếu'] ?? 0) >= F.MIN_RS);
  const { fin, loaded } = useFinancials(strong.map(s => s.ticker).sort(), key === 'fars');

  const match: Record<Key, (s: Stock) => boolean> = {
    volume: () => true, value: () => true,
    gain: s => (s.changePct ?? 0) > 0, loss: s => (s.changePct ?? 0) < 0,
    high: s => F.liquid(s) && F.nearHigh(s, high.data?.[s.ticker]),
    base: s => F.liquid(s) && F.accumulating(s),
    ma10: s => F.liquid(s) && F.crossedMa10(s),
    up: s => F.liquid(s) && F.uptrend(s),
    fars: s => {
      const f = fin.get(s.ticker);
      return strong.includes(s) && (f?.['ROE|TTM'] ?? 0) >= F.MIN_ROE && (f?.['Tăng trưởng LNST|TTM'] ?? 0) > 0;
    },
  };
  const order = (a: Stock, b: Stock) =>
    key === 'gain' ? (b.changePct ?? 0) - (a.changePct ?? 0)
    : key === 'loss' ? (a.changePct ?? 0) - (b.changePct ?? 0)
    : key === 'value' ? b.price * b.volume - a.price * a.volume
    : b.volume - a.volume;
  const rows = stocks.filter(match[key]).sort(order);
  const waiting = key === 'high' && !high.data && !high.failed;

  return (
    <div>
      <div className="mb-2 flex flex-wrap gap-1">
        {FILTERS.map(([id, label, hint]) => (
          <button key={id} title={hint} aria-pressed={key === id} onClick={() => { setKey(id); setAll(false); }}
            className={`whitespace-nowrap rounded-md border px-2 py-1 text-xs font-semibold ${key === id ? 'border-violet-500 bg-violet-600/30 text-violet-200' : 'border-slate-700 text-slate-300 hover:bg-slate-700'}`}>{label}</button>
        ))}
      </div>
      <p className="mb-1 text-xs text-slate-400">
        {FILTERS.find(f => f[0] === key)![2]}
        {key === 'fars' && loaded < strong.length && ` Đang tải báo cáo tài chính ${loaded}/${strong.length} mã...`}
      </p>
      {waiting && <p role="status" className="text-sm text-slate-400">Đang tải đỉnh 52 tuần...</p>}
      {key === 'high' && high.failed && <p className="text-sm text-rose-400">Không lấy được đỉnh 52 tuần.</p>}
      <table className="w-full text-sm tabular-nums">
        <thead className="text-xs text-slate-400">
          <tr><th className="py-1 text-left font-normal">Mã</th><th className="text-right font-normal">Giá</th><th className="text-right font-normal">Thay đổi</th><th className="text-right font-normal">Khối lượng</th></tr>
        </thead>
        <tbody>
          {rows.slice(0, all ? rows.length : LIMIT).map(s => (
            <tr key={s.ticker} onClick={() => onTickerClick(s.ticker)} className="cursor-pointer border-t border-slate-700 hover:bg-slate-700">
              <td className="max-w-0 w-2/5 py-1">
                <button className="font-bold text-violet-300">{s.ticker}</button>
                <div className="truncate text-[11px] text-slate-400">{info?.names[s.ticker]}</div>
              </td>
              <td className="text-right" style={{ color: tone(s.changePct ?? 0) }}>{vnd(s.price)}</td>
              <td className="text-right" style={{ color: tone(s.changePct ?? 0) }}>{(s.changePct ?? 0) > 0 && '+'}{(s.changePct ?? 0).toFixed(1)}%</td>
              <td className="text-right">{s.volume.toLocaleString('en-US')}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {!rows.length && !waiting && !high.failed && <p className="py-2 text-sm text-slate-400">Không có mã nào đạt điều kiện.</p>}
      {rows.length > LIMIT && <button onClick={() => setAll(!all)} className="mt-2 text-xs font-semibold text-violet-300">{all ? 'Thu gọn' : `Xem tất cả ${rows.length} mã`}</button>}
    </div>
  );
}
