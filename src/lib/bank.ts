import { series, type Data, type Statement } from './fundamental';
import { WANTED } from './vietcapFigures';

type N = number | null;
export const op = (f: (...v: number[]) => number, ...a: N[][]): N[] => a[0].map((_, i) => {
  const v = a.map(x => x[i]);
  if (v.some(x => x == null)) return null;
  const out = f(...(v as number[]));
  return Number.isFinite(out) ? out : null;
});

/** Chỉ số ngân hàng theo quý (tiền: tỷ đồng, tỷ lệ: %). */
export function bankMetrics({ balance, income, notes }: Data) {
  const q = income.rows;
  const empty: Statement = { fields: [], rows: [] };
  const bs = (...re: RegExp[]) => series(balance, re, q), is = (...re: RegExp[]) => series(income, re, q);
  const note = (re: RegExp) => series(notes ?? empty, [re], q);
  const at = (i: number, back: number) => q.findIndex(r => Number(r.yearReport) * 4 + Number(r.lengthReport) === Number(q[i].yearReport) * 4 + Number(q[i].lengthReport) - back);
  const lag = (a: N[], n: number) => a.map((_, i) => a[at(i, n)] ?? null);
  const ttm = (a: N[]) => op((w, x, y, z) => w + x + y + z, a, lag(a, 1), lag(a, 2), lag(a, 3));
  const avg = (a: N[]) => op((x, y) => (x + y) / 2, a, lag(a, 4));
  const yoy = (a: N[]) => op((v, p) => ((v - p) / Math.abs(p)) * 100, a, lag(a, 4));
  const pct = (a: N[], b: N[]) => op((x, y) => (x / y) * 100, a, b);
  const sum = (...a: N[][]) => a[0].map((_, i) => (a.every(x => x[i] == null) ? null : a.reduce((s, x) => s + (x[i] ?? 0), 0)));

  const assets = bs(/^tổng (cộng )?tài sản/), equity = bs(/^vốn chủ sở hữu/);
  const loans = bs(/^cho vay khách hàng/, /^cho vay và cho thuê tài chính khách hàng/), deposits = bs(/^tiền gửi (của )?khách hàng/);
  const reserve = bs(/^dự phòng (rủi ro )?cho vay/).map(v => (v == null ? null : Math.abs(v)));
  const accrued = bs(/lãi.*phí phải thu/);
  const earning = sum(bs(/^tiền gửi tại ngân hàng nhà nước/), bs(/^tiền.*gửi.*(tổ chức tín dụng|tctd) khác/), loans, bs(/^chứng khoán đầu tư/));
  const nii = is(/^thu nhập lãi thuần/), profit = is(...WANTED.profit);
  const toi = is(/^tổng thu nhập hoạt động/), cost = is(/^(tổng )?chi phí hoạt động/).map(v => (v == null ? null : Math.abs(v)));
  const fee = is(/^lãi.*thuần từ hoạt động dịch vụ/), invest = is(/thuần từ mua bán chứng khoán đầu tư/);

  const g3 = note(/dưới (tiêu )?chuẩn/), g4 = note(/nghi ngờ/), g5 = note(/khả năng mất vốn/);
  const npl = op((a, b, c) => a + b + c, g3, g4, g5);
  const niiTtm = ttm(nii), profitTtm = ttm(profit), toiTtm = ttm(toi);
  return {
    assets, equity, loans, deposits, g3, g4, g5, npl, niiTtm, profitTtm,
    debtRatio: pct(op((a, e) => a - e, assets, equity), assets),
    depositGrowth: yoy(deposits), loanGrowth: yoy(loans), niiGrowth: yoy(niiTtm), profitGrowth: yoy(profitTtm),
    roe: pct(profitTtm, avg(equity)), roa: pct(profitTtm, avg(assets)), nim: pct(niiTtm, avg(earning)),
    nplRatio: pct(npl, loans), llr: pct(reserve, npl), ldr: pct(loans, deposits),
    cir: pct(ttm(cost), toiTtm), fee: pct(ttm(fee), toiTtm), invest: pct(ttm(invest), toiTtm), accrued: pct(accrued, assets),
  };
}
export type BankMetrics = ReturnType<typeof bankMetrics>;

// [trục radar, chỉ số, càng thấp càng tốt]
export const RADAR = [['ROE', 'roe', false], ['NIM', 'nim', false], ['Nợ xấu', 'nplRatio', true], ['Dự phòng', 'llr', false], ['CIR', 'cir', true], ['Lãi thu phí', 'fee', false], ['Lãi đầu tư', 'invest', false], ['Lãi dự thu', 'accrued', true]] as const;
