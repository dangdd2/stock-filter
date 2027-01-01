'use client';
import type { StockChartData } from '@/lib/stockApi';
import { dayOf, type Series } from '@/lib/rrg';
import { useJson } from '@/components/dashboard/useJson';
import { records, useSource } from './FundamentalExtras';

type Obj = Record<string, unknown>;
// Giả định CAPM: lãi suất phi rủi ro và phần bù rủi ro thị trường (%/năm)
export const RISK_FREE = 4, PREMIUM = 12.3;
const fmt = (v: number | null, d = 0) => (v == null || !Number.isFinite(v) ? null : v.toLocaleString('en-US', { maximumFractionDigits: d }));

/** Beta và độ lệch chuẩn lợi suất ngày trong khoảng 1 năm so với VN-Index. */
export function risk(bars: StockChartData[], index?: Series) {
  const market = new Map((index ?? []).map(p => [p.day, p.close]));
  const own = bars.slice(-253).map(b => ({ c: b.close, m: market.get(dayOf(b.time > 1e12 ? b.time / 1000 : b.time)) }));
  const pairs = own.slice(1).flatMap((p, i) => (p.m && own[i].m ? [[p.c / own[i].c - 1, p.m / own[i].m! - 1]] : []));
  if (pairs.length < 60) return { beta: null, vol: null };
  const mean = (k: 0 | 1) => pairs.reduce((s, p) => s + p[k], 0) / pairs.length;
  const a = mean(0), b = mean(1);
  const cov = pairs.reduce((s, p) => s + (p[0] - a) * (p[1] - b), 0);
  const varM = pairs.reduce((s, p) => s + (p[1] - b) ** 2, 0);
  const varS = pairs.reduce((s, p) => s + (p[0] - a) ** 2, 0);
  return { beta: varM ? cov / varM : null, vol: Math.sqrt(varS / (pairs.length - 1)) * 100 };
}

export default function Info({ ticker, bars, eps, profit, equity }: { ticker: string; bars: StockChartData[]; eps: number | null; profit: number | null; equity: number | null }) {
  const profile = useSource(ticker, 'profile').data as Obj | undefined;
  const company = records(useSource(ticker, 'company').data)[0];
  const stats = records(useSource(ticker, 'valuation').data);
  const index = useJson<{ series?: Series }>('/api/index-history').data?.series;
  const order = (r: Obj) => Number(r.year ?? r.yearReport) * 10 + Number(r.quarter ?? r.lengthReport);
  const latest = [...stats].sort((a, b) => order(a) - order(b)).at(-1);

  // các nguồn đặt tên trường khác nhau: lấy giá trị đầu tiên có dữ liệu
  const pick = (...keys: string[]) => {
    for (const source of [profile, company, latest]) for (const k of keys) {
      const v = source?.[k];
      if (v != null && v !== '') return v;
    }
    return null;
  };
  const number = (...keys: string[]) => { const v = Number(pick(...keys) ?? NaN); return Number.isFinite(v) ? v : null; };
  const text = (...keys: string[]) => { const v = pick(...keys); return v == null ? null : String(v); };

  const shares = number('numberOfSharesMktCap', 'issueShare', 'listedShare', 'outstandingShare');
  const charter = number('charterCapital') ?? (shares && shares * 10_000);
  const cap = shares && bars.length ? shares * bars[bars.length - 1].close : number('marketCap');
  const level = [4, 3, 2, 1].find(n => pick(`icbCode${n}`, `icbCodeLv${n}`) != null);
  const float = number('freeFloatPercentage', 'freeFloatRate', 'freeFloat');
  const { beta, vol } = risk(bars, index);
  const web = text('website', 'webUrl');
  const url = web && (/^https?:\/\//.test(web) ? web : `http://${web}`);
  const unit = (v: string | null, suffix: string) => v && `${v}${suffix}`;

  const rows: [string, string | null][] = [
    ['Mã', ticker],
    ['Tên công ty', text('viOrganName', 'organName', 'vnName', 'companyName')],
    ['Trang web', url],
    ['Sàn niêm yết', text('comGroupCode', 'exchange', 'floor')?.replace('HSX', 'HOSE') ?? null],
    ['Địa chỉ trụ sở', text('address', 'vnAddress')],
    ['Vốn điều lệ', unit(fmt(charter && charter / 1e9), ' tỷ VNĐ')],
    ['Vốn hóa thị trường', unit(fmt(cap && cap / 1e9), ' tỷ VNĐ')],
    ['Số lượng nhân sự', fmt(number('numberOfEmployee', 'numberOfEmployees', 'noEmployees', 'employees'))],
    ['Mã ngành ICB', level ? text(`icbCode${level}`, `icbCodeLv${level}`) : null],
    ['Tên ngành ICB', level ? text(`icbName${level}`, `icbNameLv${level}`, 'sectorVn', 'sector') : text('sectorVn', 'sector')],
    ['Cấp ngành ICB', level ? String(level) : null],
    ['Số lượng cổ phiếu', fmt(shares)],
    ['FreeFloat', unit(fmt(float != null && float <= 1 ? float * 100 : float, 2), '%')],
    ['EPS điều chỉnh', fmt(eps ?? (profit != null && shares ? (profit * 1e9) / shares : null))],
    ['BVPS điều chỉnh', fmt(number('bvps') ?? (equity != null && shares ? (equity * 1e9) / shares : null))],
    ['Beta', fmt(beta, 2)],
    ['Mức độ biến động', unit(fmt(vol, 2), '%')],
    ['Lợi nhuận kỳ vọng (CAPM)', unit(beta == null ? null : fmt(RISK_FREE + beta * PREMIUM, 1), '%')],
  ];
  return (
    <div className="border border-[#33374a] text-sm">
      <h3 className="border-b border-[#33374a] bg-[#222434] px-3 py-2 font-bold">Thông tin chung</h3>
      <dl>{rows.map(([k, v]) => (
        <div key={k} className="grid grid-cols-[minmax(0,200px)_1fr] px-3 py-1.5 even:bg-[#222434]">
          <dt>{k}</dt>
          <dd className="break-words font-bold">{k === 'Trang web' && v ? <a href={v} target="_blank" rel="noreferrer" className="font-normal text-[#8b7cf6]">{v}</a> : v ?? '—'}</dd>
        </div>
      ))}</dl>
    </div>
  );
}
