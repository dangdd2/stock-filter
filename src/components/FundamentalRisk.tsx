'use client';
import { CartesianGrid, Legend, Line, LineChart, ReferenceArea, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { label, series, type Data } from '@/lib/fundamental';
import { WANTED } from '@/lib/vietcapFigures';
import type { StockChartData } from '@/lib/stockApi';
import ChartTip, { type TipProps } from './ChartTip';

type N = number | null;
const SHOWN = 11;
const div = (a: N, b: N, k = 1) => (a == null || b == null || b <= 0 ? null : (a / b) * k);
const name = (q: Data['income']['rows'][number]) => label(q).replace('/20', '.');

function Frame({ title, children }: { title: string; children: React.ReactElement }) {
  return (
    <figure className="min-w-0 bg-[#140c2c] p-2">
      <figcaption className="text-center font-bold">{title}</figcaption>
      <ResponsiveContainer width="100%" height={288}>{children}</ResponsiveContainer>
    </figure>
  );
}

function RedTip({ limit, safeBelow, ...tip }: TipProps & { limit: number; safeBelow: boolean }) {
  if (!tip.active) return null;
  return (
    <div className="rounded-lg bg-white shadow-xl">
      <ChartTip {...tip} unit=" lần" />
      <p className="px-3 pb-2 text-[13px] text-slate-600">Lằn ranh đỏ: <b>{limit}</b> lần. An toàn khi {safeBelow ? 'dưới' : 'trên'} mức này.</p>
    </div>
  );
}

export function RedLines({ data: { balance, income } }: { data: Data }) {
  const q = income.rows;
  const bs = (re: RegExp) => series(balance, [re], q);
  const assets = bs(/^tổng (cộng )?tài sản/), debt = bs(/^nợ phải trả/), equity = bs(/^vốn chủ sở hữu/);
  const current = bs(/^(tài sản ngắn hạn|tài sản lưu động)/), short = bs(/^nợ ngắn hạn/);
  const cards = [
    { title: '3 lằn ranh đỏ (Nợ / Tổng tài sản)', key: 'Nợ/TTS', values: debt.map((v, i) => div(v, assets[i])), limit: 0.7, safeBelow: true },
    { title: '3 lằn ranh đỏ (Nợ / Vốn chủ)', key: 'Nợ/VCSH', values: debt.map((v, i) => div(v, equity[i])), limit: 1, safeBelow: true },
    { title: '3 lằn ranh đỏ (Khả năng thanh toán)', key: 'Thanh toán hiện hành', values: current.map((v, i) => div(v, short[i])), limit: 1, safeBelow: false },
  ];
  return cards.map(c => {
    const rows = q.map((r, i) => ({ q: name(r), [c.key]: c.values[i] })).slice(-SHOWN);
    const seen = c.values.slice(-SHOWN).filter((v): v is number => v != null);
    const top = Math.ceil(Math.max(c.limit * 2, ...seen) * 1.1 * 10) / 10;
    if (!seen.length) return <figure key={c.key} className="bg-[#140c2c] p-2 text-center"><figcaption className="font-bold">{c.title}</figcaption><p className="py-28 text-sm text-slate-400">Báo cáo của mã này không có số liệu để tính.</p></figure>;
    return (
      <Frame key={c.key} title={c.title}>
        <LineChart data={rows}>
          <ReferenceArea y1={0} y2={c.limit} fill={c.safeBelow ? '#4caf50' : '#ef5350'} fillOpacity={0.6} />
          <ReferenceArea y1={c.limit} y2={top} fill={c.safeBelow ? '#ef5350' : '#4caf50'} fillOpacity={0.6} />
          <XAxis dataKey="q" fontSize={10} angle={-60} textAnchor="end" height={48} />
          <YAxis domain={[0, top]} fontSize={10} />
          <ReferenceLine y={c.limit} stroke="#ff1f1f" strokeDasharray="6 4" strokeWidth={2} />
          <Tooltip content={<RedTip limit={c.limit} safeBelow={c.safeBelow} />} wrapperStyle={{ zIndex: 20 }} />
          <Line dataKey={c.key} type="monotone" stroke="#e6ee2e" strokeWidth={2} dot={{ r: 2 }} />
        </LineChart>
      </Frame>
    );
  });
}

/** P/E, P/B tại giá đóng cửa cuối quý. Số cổ phiếu = vốn góp / mệnh giá 10.000 đ. */
export function Valuation({ data: { balance, income }, bars }: { data: Data; bars: StockChartData[] }) {
  const q = income.rows;
  const eps = series(income, WANTED.eps, q, 1).map(v => v || null);
  const equity = series(balance, [/^vốn chủ sở hữu/], q);
  const capital = series(balance, [/^vốn góp của chủ sở hữu|^vốn điều lệ/, /^cổ phiếu phổ thông/], q);
  const rows = q.map((r, i) => {
    const year = Number(r.yearReport), quarter = Number(r.lengthReport);
    const from = Date.UTC(year, quarter * 3 - 3, 1), to = Date.UTC(year, quarter * 3, 1);
    const price = bars.findLast(b => { const t = b.time > 1e12 ? b.time : b.time * 1000; return t >= from && t < to; })?.close ?? null;
    const four = eps.slice(i - 3, i + 1);
    const ttm = i >= 3 && four.every(v => v != null) ? four.reduce<number>((s, v) => s + v!, 0) : null;
    return { q: name(r), PE: div(price, ttm), PB: div(price, div(equity[i], capital[i], 10_000)) };
  }).slice(-SHOWN);
  return (
    <Frame title="Định giá">
      <LineChart data={rows}>
        <CartesianGrid stroke="#3a3356" vertical={false} />
        <XAxis dataKey="q" fontSize={10} angle={-60} textAnchor="end" height={48} />
        <YAxis yAxisId="pe" fontSize={10} />
        <YAxis yAxisId="pb" orientation="right" fontSize={10} />
        <Tooltip content={<ChartTip unit=" lần" />} wrapperStyle={{ zIndex: 20 }} />
        <Legend verticalAlign="top" wrapperStyle={{ fontSize: 10 }} />
        <Line yAxisId="pe" dataKey="PE" stroke="#5b8cff" dot={{ r: 2 }} />
        <Line yAxisId="pb" dataKey="PB" stroke="#7dffb0" dot={{ r: 2 }} />
      </LineChart>
    </Frame>
  );
}
