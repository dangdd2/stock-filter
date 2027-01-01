import { series, type Data } from '@/lib/fundamental';
import { WANTED } from '@/lib/vietcapFigures';

type Num = number | null;
/** Điểm 0–100: 0 tại `zero`, 100 tại `full` (full < zero nghĩa là càng thấp càng tốt). */
type Criterion = { name: string; unit: '%' | 'lần' | 'năm'; zero: number; full: number; values: Num[] };
export type Board = { title: string; criteria: Criterion[] };

const ratio = (a: Num, b: Num, k = 1) => (a == null || b == null || b <= 0 ? null : (a / b) * k);

export const points = (c: Criterion, i: number) => {
  const v = c.values[i];
  return v == null ? null : Math.max(0, Math.min(100, ((v - c.zero) / (c.full - c.zero)) * 100));
};

/** Trung bình các tiêu chí có dữ liệu; thiếu quá nửa thì không chấm. */
export const total = (b: Board, i: number) => {
  const p = b.criteria.map(c => points(c, i)).filter((v): v is number => v != null);
  return p.length * 2 < b.criteria.length ? null : p.reduce((s, v) => s + v, 0) / p.length;
};

export function scorecards({ balance, income, cash }: Data): Board[] {
  const q = income.rows;
  const at = (r: (typeof q)[number]) => Number(r.yearReport) * 4 + Number(r.lengthReport);
  const index = new Map(q.map((r, i) => [at(r), i]));
  /** Giá trị của n quý trước (theo lịch, không theo vị trí). */
  const back = (a: Num[], i: number, n: number) => {
    const j = index.get(at(q[i]) - n);
    return j == null ? null : a[j];
  };
  const ttm = (a: Num[]) => a.map((_, i) => {
    const part = [0, 1, 2, 3].map(n => back(a, i, n));
    return part.every(v => v != null) ? part.reduce<number>((s, v) => s + v!, 0) : null;
  });
  const growth = (a: Num[]) => a.map((v, i) => {
    const old = back(a, i, 4);
    return v == null || !old ? null : ((v - old) / Math.abs(old)) * 100;
  });
  const prev = (a: Num[]) => a.map((_, i) => back(a, i, 1));

  const revenue = series(income, WANTED.revenue, q), profit = series(income, WANTED.profit, q);
  const eps = series(income, WANTED.eps, q, 1).map(v => v || null);
  const assets = series(balance, [/^tổng (cộng )?tài sản/], q);
  const equity = series(balance, [/^vốn chủ sở hữu/], q);
  const capital = series(balance, [/^vốn góp của chủ sở hữu|^vốn điều lệ/, /^cổ phiếu phổ thông/], q);
  const longDebt = series(balance, [/^(vay và nợ( thuê tài chính)? dài hạn|vay dài hạn)/, /^nợ dài hạn/], q);
  const shortDebt = series(balance, [/^(vay và nợ( thuê tài chính)? ngắn hạn|vay ngắn hạn)/], q);
  const ocf = series(cash, [/lưu chuyển tiền (thuần )?từ.*hoạt động (sản xuất )?kinh doanh/], q);

  const revTtm = ttm(revenue), profitTtm = ttm(profit), epsTtm = ttm(eps), ocfTtm = ttm(ocf);
  // số cổ phiếu (tỷ cp) = vốn góp (tỷ đ) / mệnh giá 10.000 đ
  const bvps = equity.map((v, i) => ratio(v, capital[i], 10_000));
  const roe = profitTtm.map((v, i) => ratio(v, equity[i], 100));
  const invested = equity.map((v, i) => (v == null ? null : v + (longDebt[i] ?? 0) + (shortDebt[i] ?? 0)));

  const pct = (name: string, values: Num[], full: number): Criterion => ({ name, unit: '%', zero: 0, full, values });
  return [
    { title: '4M', criteria: [
      pct('%G Doanh thu', growth(revTtm), 15),
      pct('%G EPS', growth(epsTtm), 15),
      pct('%G BVPS', growth(bvps), 15),
      pct('%G OCF', growth(ocfTtm), 15),
      { name: 'Nợ dài hạn', unit: 'năm', zero: 6, full: 3, values: longDebt.map((v, i) => (v === 0 ? 0 : v != null && profitTtm[i] != null && profitTtm[i]! <= 0 ? 6 : ratio(v, profitTtm[i]))) },
      { name: 'Vòng quay tài sản', unit: 'lần', zero: 0, full: 1.5, values: revTtm.map((v, i) => ratio(v, assets[i])) },
      pct('Biên lợi nhuận', profitTtm.map((v, i) => ratio(v, revTtm[i], 100)), 20),
      { name: 'Chất lượng lợi nhuận', unit: 'lần', zero: 0, full: 1, values: ocfTtm.map((v, i) => ratio(v, profitTtm[i])) },
      pct('ROA', profitTtm.map((v, i) => ratio(v, assets[i], 100)), 10),
      pct('ROE', roe, 15),
      pct('ROIC', profitTtm.map((v, i) => ratio(v, invested[i], 100)), 15),
    ] },
    { title: 'CANSLIM', criteria: [
      pct('%G Doanh thu Q', growth(revenue), 25),
      pct('%G Doanh thu Q-1', prev(growth(revenue)), 25),
      pct('%G Doanh thu TTM', growth(revTtm), 25),
      pct('%G Doanh thu TTM-1', prev(growth(revTtm)), 25),
      pct('%G EPS Q', growth(eps), 25),
      pct('%G EPS Q-1', prev(growth(eps)), 25),
      pct('%G EPS TTM', growth(epsTtm), 25),
      pct('%G EPS TTM-1', prev(growth(epsTtm)), 25),
      pct('ROE TTM', roe, 17),
      pct('ROE TTM-1', prev(roe), 17),
    ] },
  ];
}
