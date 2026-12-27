'use client';

import type { ReactNode } from 'react';
import { Bar, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { UPDATED, cpi, fed, gdp, iip, retail, stats, trade, type Stat } from '@/data/macro';

const card = 'rounded-xl border border-slate-700 bg-slate-800 p-4';

function Stats({ items }: { items: Stat[] }) {
  return (
    <dl className="grid grid-cols-2 sm:grid-cols-[repeat(auto-fit,minmax(10rem,1fr))] gap-x-4 gap-y-3">
      {items.map(s => (
        <div key={s.label} className="border-l-2 border-slate-700 pl-3">
          <dt className="text-xs text-slate-400">{s.label}</dt>
          <dd className="text-lg font-bold tabular-nums">{s.value}</dd>
          {s.change != null && (
            // Màu theo tốt/xấu: số doanh nghiệp giải thể tăng là màu đỏ
            <dd className={`text-xs tabular-nums ${(s.change > 0) !== !!s.bad ? 'text-emerald-400' : 'text-rose-400'}`}>
              {s.change > 0 ? '+' : ''}{s.change}%
            </dd>
          )}
        </div>
      ))}
    </dl>
  );
}

type Series = { key: string; name: string; color: string; bar?: boolean; right?: boolean; step?: boolean };

function Chart({ title, data, series }: { title: string; data: object[]; series: Series[] }) {
  const axis = { stroke: '#64748b', fontSize: 11, tickLine: false };
  return (
    <figure className="min-w-0">
      <figcaption className="text-xs text-slate-400 mb-2 flex flex-wrap gap-x-3">
        <span>{title}</span>
        {series.length > 1 && series.map(s => <span key={s.key} style={{ color: s.color }}>● {s.name}</span>)}
      </figcaption>
      <ResponsiveContainer width="100%" height={220}>
        <ComposedChart data={data}>
          <CartesianGrid stroke="#64748b" strokeOpacity={0.2} vertical={false} />
          <XAxis dataKey="m" {...axis} />
          <YAxis yAxisId="l" width={44} {...axis} />
          {series.some(s => s.right) && <YAxis yAxisId="r" orientation="right" width={36} {...axis} />}
          <Tooltip contentStyle={{ background: '#0f172a', border: '1px solid #334155', borderRadius: 8, fontSize: 12, color: '#f1f5f9' }} />
          {series.map(s => s.bar
            ? <Bar key={s.key} yAxisId={s.right ? 'r' : 'l'} dataKey={s.key} name={s.name} fill={s.color} radius={[3, 3, 0, 0]} maxBarSize={36} />
            : <Line key={s.key} yAxisId={s.right ? 'r' : 'l'} dataKey={s.key} name={s.name} stroke={s.color} strokeWidth={2} type={s.step ? 'stepAfter' : 'linear'} />)}
        </ComposedChart>
      </ResponsiveContainer>
    </figure>
  );
}

function Section({ id, title, source, children }: { id: string; title: string; source: string; children: ReactNode }) {
  return (
    <section id={`vimo-${id}`} className={`${card} space-y-4 scroll-mt-32`}>
      <header className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-base font-bold text-sky-300">{title}</h3>
        <p className="text-[11px] text-slate-500">{source}</p>
      </header>
      {children}
    </section>
  );
}

const NAV = [
  ['rates', 'Lãi suất'], ['credit', 'Tín dụng'], ['gdp', 'GDP'], ['iip', 'IIP'], ['cpi', 'CPI'],
  ['retail', 'Bán lẻ & dịch vụ'], ['trade', 'Xuất nhập khẩu'], ['invest', 'FDI & đầu tư công'],
  ['business', 'Doanh nghiệp'], ['tourism', 'Du lịch'], ['labor', 'Dân số & lao động'],
];
const NSO = 'Cục Thống kê, 11 tháng 2026';

export default function MacroBoard() {
  return (
    <div className="space-y-3">
      <div className={`${card} space-y-4`}>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-lg font-bold">Kinh tế vĩ mô Việt Nam</h2>
          <p className="text-xs text-slate-500">Cập nhật {UPDATED}</p>
        </div>
        <Stats items={stats.overview} />
        <nav aria-label="Nhóm chỉ tiêu" className="flex gap-1.5 overflow-x-auto">
          {NAV.map(([id, label]) => (
            <button key={id} onClick={() => document.getElementById(`vimo-${id}`)?.scrollIntoView({ behavior: 'smooth' })}
              className="shrink-0 rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-300 hover:bg-slate-700">
              {label}
            </button>
          ))}
        </nav>
      </div>

      <div className="grid gap-3 xl:grid-cols-2">
        <Section id="rates" title="Lãi suất trong nước và Fed" source="NHNN, Federal Reserve (09/12/2026)">
          <Stats items={stats.rates} />
          <p className="text-xs text-slate-400">NHNN giữ nguyên lãi suất điều hành trong năm 2026. Fed tăng 2 lần (tháng 9 và 12), lên 4.00–4.25%.</p>
          <Chart title="Lãi suất Fed, cận trên (%), theo các lần thay đổi" data={fed} series={[{ key: 'rate', name: 'Fed', color: '#38bdf8', step: true }]} />
        </Section>
        <Section id="credit" title="Tín dụng" source="NHNN, họp báo 23/12/2026">
          <Stats items={stats.credit} />
          <p className="text-xs text-slate-400">NHNN yêu cầu giảm lãi suất cho vay 1.5–2 điểm %/năm với sản xuất kinh doanh và lĩnh vực ưu tiên.</p>
        </Section>
        <Section id="gdp" title="GDP" source="Cục Thống kê, quý III/2026">
          <Chart title="Tăng trưởng GDP theo quý 2026 (%)" data={gdp} series={[{ key: 'gdp', name: 'GDP', color: '#a78bfa', bar: true }]} />
          <Stats items={stats.gdpShare} />
        </Section>
        <Section id="iip" title="Sản xuất công nghiệp (IIP)" source={NSO}>
          <Chart title="IIP luỹ kế so cùng kỳ (%)" data={iip} series={[{ key: 'iip', name: 'IIP', color: '#c084fc', bar: true }]} />
          <Stats items={stats.iipSector} />
        </Section>
        <Section id="cpi" title="Giá cả (CPI)" source={NSO}>
          <Chart title="CPI bình quân luỹ kế so cùng kỳ (%)" data={cpi} series={[{ key: 'cpi', name: 'CPI', color: '#fb7185' }]} />
          <Stats items={stats.price} />
        </Section>
        <Section id="retail" title="Bán lẻ và dịch vụ" source={NSO}>
          <Chart title="Luỹ kế (nghìn tỷ đồng, % so cùng kỳ)" data={retail} series={[
            { key: 'value', name: 'Doanh thu', color: '#3b82f6', bar: true }, { key: 'growth', name: 'Tăng trưởng %', color: '#f59e0b', right: true }]} />
          <Stats items={stats.retailSector} />
        </Section>
        <Section id="trade" title="Xuất nhập khẩu" source={NSO}>
          <Chart title="Luỹ kế (tỷ USD)" data={trade} series={[
            { key: 'export', name: 'Xuất khẩu', color: '#2dd4bf', bar: true }, { key: 'import', name: 'Nhập khẩu', color: '#0e7490', bar: true },
            { key: 'balance', name: 'Cán cân (trục phải)', color: '#f59e0b', right: true }]} />
        </Section>
        <Section id="invest" title="FDI và chi đầu tư công" source={NSO}><Stats items={stats.invest} /></Section>
        <Section id="business" title="Doanh nghiệp" source={NSO}><Stats items={stats.business} /></Section>
        <Section id="tourism" title="Khách quốc tế và vận tải hành khách" source={NSO}>
          <h4 className="text-xs text-slate-400">Lượt khách quốc tế theo châu lục</h4>
          <Stats items={stats.tourism} />
          <h4 className="text-xs text-slate-400">Vận chuyển hành khách (nghìn người)</h4>
          <Stats items={stats.transport} />
        </Section>
        <Section id="labor" title="Dân số và lao động" source="Cục Thống kê, 2025 và quý III/2026">
          <Stats items={stats.population} />
          <Stats items={stats.labor} />
        </Section>
      </div>
    </div>
  );
}
