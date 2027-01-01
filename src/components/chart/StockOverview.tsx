'use client';

import { Link2 } from 'lucide-react';
import { records, useSource } from '@/components/FundamentalExtras';
import { PREMIUM, RISK_FREE, risk } from '@/components/FundamentalInfo';
import { useBars } from '@/components/FundamentalSide';
import { useJson } from '@/components/dashboard/useJson';
import { series, type Data } from '@/lib/fundamental';
import type { Series } from '@/lib/rrg';
import { WANTED } from '@/lib/vietcapFigures';

type Obj = Record<string, unknown>;
type N = number | null;
const fmt = (v: N, d = 0) => (v == null || !Number.isFinite(v) ? '—' : v.toLocaleString('en-US', { maximumFractionDigits: d }));
const unit = (v: N, suffix: string, d = 0) => (v == null || !Number.isFinite(v) ? '—' : `${fmt(v, d)}${suffix}`);
const div = (a: N, b: N) => (a == null || !b ? null : a / b);

export function Row({ k, children }: { k: string; children: React.ReactNode }) {
  return <p className="flex justify-between gap-3 border-b border-slate-700/60 py-1.5 text-sm"><span className="shrink-0 text-slate-400">{k}</span><b className="text-right tabular-nums">{children}</b></p>;
}

/** Hồ sơ và chỉ số tài chính của mã. `price` tính bằng đồng. */
export default function StockOverview({ symbol, price, listed, onFundamental }: { symbol: string; price: number; listed: number; onFundamental: (t: string) => void }) {
  const profile = useSource(symbol, 'profile').data as Obj | undefined;
  const company = records(useSource(symbol, 'company').data)[0];
  const stats = records(useSource(symbol, 'valuation').data);
  const reports = useJson<Data>(`/api/fundamental/${symbol}`).data;
  const index = useJson<{ series?: Series }>('/api/index-history').data?.series;
  const bars = useBars(symbol);

  const order = (r: Obj) => Number(r.year ?? r.yearReport) * 10 + Number(r.quarter ?? r.lengthReport);
  const latest = [...stats].sort((a, b) => order(a) - order(b)).at(-1);
  const pick = (...keys: string[]) => {
    for (const source of [profile, company, latest]) for (const k of keys) {
      const v = source?.[k];
      if (v != null && v !== '') return v;
    }
    return null;
  };
  const number = (...keys: string[]) => { const v = Number(pick(...keys) ?? NaN); return Number.isFinite(v) ? v : null; };
  const text = (...keys: string[]) => { const v = pick(...keys); return v == null ? '—' : String(v); };
  const percent = (v: N) => (v != null && Math.abs(v) <= 1 ? v * 100 : v);

  // BCTC: đơn vị tỷ đồng, tính theo 4 quý gần nhất
  const q = reports?.income?.rows ?? [];
  const four = (v: N[]) => { const part = v.slice(-4); return part.length === 4 && part.every(x => x != null) ? (part as number[]).reduce((a, b) => a + b, 0) : null; };
  const profit = reports ? four(series(reports.income, [...WANTED.profit, /sau thuế thu nhập doanh nghiệp/], q)) : null;
  const reported = reports ? four(series(reports.income, WANTED.eps, q, 1).map(v => v || null)) : null;
  const balance = (re: RegExp) => (reports ? series(reports.balance, [re], q) : []);
  const equity = balance(/^vốn chủ sở hữu/), assets = balance(/^tổng (cộng )?tài sản/);
  const average = (v: N[]) => { const now = v.at(-1), old = v.at(-5); return now == null ? null : (now + (old ?? now)) / 2; };

  const shares = number('numberOfSharesMktCap', 'issueShare', 'listedShare', 'outstandingShare') ?? (listed || null);
  const dong = (v: N) => (v == null ? null : v * 1e9);
  const epsAdjusted = div(dong(profit), shares);
  const eps = reported ?? epsAdjusted;
  const bvpsAdjusted = div(dong(equity.at(-1) ?? null), shares);
  const bvps = number('bvps') ?? bvpsAdjusted;
  const charter = number('charterCapital') ?? (shares && shares * 10_000);
  const level = [4, 3, 2, 1].find(n => pick(`icbCode${n}`, `icbCodeLv${n}`) != null);
  const { beta, vol } = risk(bars, index);
  const roa = div(profit, average(assets)), roe = div(profit, average(equity));

  return (
    <>
      <div className="mt-3 flex items-center justify-between">
        <h3 className="font-bold">Hồ sơ</h3>
        <button onClick={() => onFundamental(symbol)} className="flex items-center gap-1 rounded bg-slate-700/60 px-2 py-0.5 text-xs text-violet-300 hover:underline">Xem thêm thông tin FA <Link2 size={12} /></button>
      </div>
      <Row k="Số lượng cổ phiếu">{fmt(shares)}</Row>
      <Row k="Vốn hóa">{unit(shares && price ? shares * price / 1e9 : null, ' tỷ VNĐ')}</Row>
      <Row k="FreeFloat">{unit(percent(number('freeFloatPercentage', 'freeFloatRate', 'freeFloat')), '%', 2)}</Row>
      <h3 className="mt-3 font-bold">Chỉ số tài chính</h3>
      <Row k="EPS TTM">{unit(eps, ' VNĐ')}</Row>
      <Row k="EPS điều chỉnh">{unit(epsAdjusted, ' VNĐ')}</Row>
      <Row k="BVPS">{unit(bvps, ' VNĐ', 1)}</Row>
      <Row k="BVPS điều chỉnh">{unit(bvpsAdjusted, ' VNĐ')}</Row>
      <Row k="PE">{unit(eps && eps > 0 && price ? price / eps : null, ' lần', 1)}</Row>
      <Row k="PB">{unit(bvps && bvps > 0 && price ? price / bvps : null, ' lần', 1)}</Row>
      <Row k="Beta">{fmt(beta, 2)}</Row>
      <Row k="Mức độ biến động">{unit(vol, '%', 2)}</Row>
      <Row k="Lợi nhuận kỳ vọng (CAPM)">{unit(beta == null ? null : RISK_FREE + beta * PREMIUM, '%', 2)}</Row>
      <Row k="Địa chỉ trụ sở">{text('address', 'vnAddress')}</Row>
      <Row k="Số lượng nhân sự">{fmt(number('numberOfEmployee', 'numberOfEmployees', 'noEmployees', 'employees'))}</Row>
      <Row k="Mã ngành ICB">{level ? text(`icbCode${level}`, `icbCodeLv${level}`) : '—'}</Row>
      <Row k="Tên ngành ICB">{level ? text(`icbName${level}`, `icbNameLv${level}`, 'sectorVn', 'sector') : text('sectorVn', 'sector')}</Row>
      <Row k="Cấp ngành ICB">{level ?? '—'}</Row>
      <Row k="Vốn điều lệ">{unit(charter ? charter / 1e9 : null, ' tỷ VNĐ')}</Row>
      <Row k="ROAA">{unit(roa == null ? null : roa * 100, '%', 2)}</Row>
      <Row k="ROEA">{unit(roe == null ? null : roe * 100, '%', 2)}</Row>
      {number('nim', 'netInterestMargin') != null && <Row k="NIM">{unit(percent(number('nim', 'netInterestMargin')), '%', 2)}</Row>}
    </>
  );
}
