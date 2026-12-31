'use client';
import { useState } from 'react';
import type { StockChartData } from '@/lib/stockApi';
import { annual, series, type Data } from '@/lib/fundamental';
import { WANTED } from '@/lib/vietcapFigures';
import { records, useSource } from './FundamentalExtras';
import { Grid, Picker, type Line } from './FundamentalGrid';

type N = number | null;
type Obj = Record<string, unknown>;

const op = (f: (...v: number[]) => number, ...a: N[][]): N[] => a[0].map((_, i) => {
  const v = a.map(x => x[i]);
  if (v.some(x => x == null)) return null;
  const out = f(...(v as number[]));
  return Number.isFinite(out) ? out : null;
});

/** Cuối quý dương lịch, tính bằng ms */
const quarterEnd = (year: number, quarter: number) => Date.UTC(year, quarter * 3, 1) - 1;

function build(data: Data, stats: Obj[], bars: StockChartData[], sharesNow: N, yearly: boolean) {
  const balance = yearly ? annual(data.balance, true) : data.balance;
  const income = yearly ? annual(data.income, false) : data.income;
  const cashFlow = yearly ? annual(data.cash, false) : data.cash;
  const q = income.rows;
  const is = (...re: RegExp[]) => series(income, re, q);
  const bs = (...re: RegExp[]) => series(balance, re, q);
  const end = q.map(r => ({ year: Number(r.yearReport), quarter: yearly ? 4 : Number(r.lengthReport) }));

  const ms = (b: StockChartData) => (b.time > 1e12 ? b.time : b.time * 1000);
  const price: N[] = end.map(p => {
    const to = quarterEnd(p.year, p.quarter), from = quarterEnd(p.year, p.quarter - 1);
    return bars.findLast(b => ms(b) <= to && ms(b) > from)?.close ?? null;
  });
  const stat = end.map(p => stats.find(s => Number(s.year ?? s.yearReport) === p.year && Number(s.quarter ?? s.lengthReport) === p.quarter));
  const pick = (key: string): N[] => stat.map(s => (typeof s?.[key] === 'number' && s[key] !== 0 ? (s[key] as number) : null));
  const shares = pick('shares').map(v => v ?? sharesNow);

  const revenue = is(...WANTED.revenue);
  const profit = is(...WANTED.profit, /sau thuế thu nhập doanh nghiệp/);
  const gross = is(/^lợi nhuận gộp|^lãi gộp/);
  const ebt = is(/^tổng (lợi nhuận|lãi).*trước thuế/, /(lợi nhuận|lãi).*trước thuế/);
  const ebit = op((p, i) => p + Math.abs(i), ebt, is(/lãi vay/));
  const ebitda = op((e, d) => e + Math.abs(d), ebit, series(cashFlow, [/khấu hao/], q));
  const eps = series(income, WANTED.eps, q, 1).map(v => v || null);
  const equity = bs(/^vốn chủ sở hữu/), assets = bs(/^tổng (cộng )?tài sản/), debt = bs(/^nợ phải trả/);
  const current = bs(/^(tài sản ngắn hạn|tài sản lưu động)/), shortDebt = bs(/^nợ ngắn hạn/), stockValue = bs(/^(tổng )?hàng tồn kho/);
  const money = bs(/^tiền và/);
  const shortLoan = bs(/^vay.*ngắn hạn/), longLoan = bs(/^vay.*dài hạn/);
  const loans = equity.map((_, i) => (shortLoan[i] == null && longLoan[i] == null ? null : (shortLoan[i] ?? 0) + (longLoan[i] ?? 0)));

  const bvps = op((e, s) => (e * 1e9) / s, equity, shares);
  const cap = op((p, s) => (p * s) / 1e9, price, shares);
  const ev = op((c, l, m) => c + l - m, cap, loans, money);

  const ttm = (a: N[]) => (yearly ? a : a.map((_, i) => {
    const part = a.slice(i - 3, i + 1);
    return i < 3 || part.some(v => v == null) ? null : (part as number[]).reduce((x, y) => x + y, 0);
  }));
  const growth = (a: N[]) => a.map((v, i) => {
    const j = q.findIndex(r => r.lengthReport === q[i].lengthReport && r.yearReport === Number(q[i].yearReport) - 1);
    const old = j < 0 ? null : a[j];
    return v == null || !old ? null : ((v - old) / Math.abs(old)) * 100;
  });
  const div = (a: N[], b: N[]) => op((x, y) => x / y, a, b);
  const pct = (a: N[], b: N[]) => op((x, y) => (x / y) * 100, a, b);

  const shown = yearly ? 10 : 20, years = yearly ? 5 : 20;
  const mean = (a: N[]) => { const v = a.slice(-years).filter((x): x is number => x != null); return v.length ? v.reduce((s, x) => s + x, 0) / v.length : null; };
  const line = (name: string, unit: string, values: N[], digits = 1): Line =>
    ({ key: name, name, unit, values: values.slice(-shown), average: mean(values), digits, suffix: unit === '%' && /^Biên|^RO/.test(name) ? '%' : '' });
  const section = (name: string): Line => ({ key: name, name, section: true, values: [] });
  const s = yearly ? '' : ' (Q)', t = yearly ? '' : ' (TTM)';

  const lines: Line[] = [
    section('Định giá'),
    line(`Giá thị trường${s}`, 'VNĐ', price, 0), line(`Vốn hóa${s}`, 'tỷ VNĐ', cap, 0), line(`Giá trị doanh nghiệp - EV${s}`, 'tỷ VNĐ', ev, 0),
    line(`EPS${s}`, 'VNĐ', eps), line(`Tăng trưởng EPS${s}`, '%', growth(eps)),
    line(`BVPS${s}`, 'VNĐ', bvps), line(`Tăng trưởng BVPS${s}`, '%', growth(bvps)),
    line(`PE${t}`, 'lần', pick('pe')), line(`PB${s}`, 'lần', pick('pb')),
    line(`EV/EBIT${t}`, 'lần', div(ev, ttm(ebit))), line(`EV/EBITDA${t}`, 'lần', div(ev, ttm(ebitda))),
    section('Doanh thu và Lợi nhuận'),
    line(`Doanh thu thuần${s}`, 'tỷ VNĐ', revenue, 0), line(`Tăng trưởng Doanh thu thuần${s}`, '%', growth(revenue)),
    line(`Lợi nhuận gộp${s}`, 'tỷ VNĐ', gross, 0), line(`EBIT${s}`, 'tỷ VNĐ', ebit, 0), line(`EBITDA${s}`, 'tỷ VNĐ', ebitda, 0),
    line(`Lợi nhuận trước thuế - EBT${s}`, 'tỷ VNĐ', ebt, 0), line(`Lợi nhuận sau thuế${s}`, 'tỷ VNĐ', profit, 0),
    line(`Tăng trưởng Lợi nhuận sau thuế${s}`, '%', growth(profit)),
    section('Chỉ tiêu Hiệu quả'),
    line(`Biên lợi nhuận gộp${s}`, '%', pct(gross, revenue)), line(`Biên EBIT${s}`, '%', pct(ebit, revenue)),
    line(`Biên EBITDA${s}`, '%', pct(ebitda, revenue)), line(`Biên EBT${s}`, '%', pct(ebt, revenue)),
    line(`Biên lợi nhuận ròng${s}`, '%', pct(profit, revenue)),
    line(`ROE${t}`, '%', pct(ttm(profit), equity)), line(`ROA${t}`, '%', pct(ttm(profit), assets)),
    section('Sức khỏe tài chính'),
    line(`Thanh toán hiện hành${s}`, 'lần', div(current, shortDebt), 2),
    line(`Thanh toán nhanh${s}`, 'lần', div(op((c, i) => c - i, current, stockValue), shortDebt), 2),
    line(`Nợ / Vốn chủ${s}`, 'lần', div(debt, equity), 2),
    line(`Vay / Vốn chủ${s}`, 'lần', div(loans, equity), 2),
  ];
  return {
    periods: q.slice(-shown).map(r => ({ year: Number(r.yearReport), quarter: yearly ? 0 : Number(r.lengthReport) })),
    lines: lines.filter(l => l.section || l.values.some(v => v != null)),
  };
}

export default function FundamentalRatios({ ticker, data, bars }: { ticker: string; data: Data; bars: StockChartData[] }) {
  const [period, setPeriod] = useState('Quý');
  const stats = records(useSource(ticker, 'valuation').data);
  const profile = useSource(ticker, 'profile').data as Obj | undefined;
  const shares = typeof profile?.numberOfSharesMktCap === 'number' ? profile.numberOfSharesMktCap : null;
  const { periods, lines } = build(data, stats, bars, shares, period === 'Năm');
  return (
    <div className="space-y-1">
      <div className="flex justify-end"><Picker label="Kỳ báo cáo" value={period} options={['Quý', 'Năm']} onChange={setPeriod} /></div>
      <Grid key={period} periods={periods} lines={lines} extras />
    </div>
  );
}
