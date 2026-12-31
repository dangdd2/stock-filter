// Cổ tức theo năm từ sự kiện của Yahoo Finance (cổ tức tiền mặt và chia tách).
type Split = { date: number; numerator: number; denominator: number };
export type YahooEvents = { dividends?: Record<string, { date: number; amount: number }>; splits?: Record<string, Split> };
export type YearValue = [year: string, value: number];

const year = (seconds: number) => String(new Date((seconds + 7 * 3600) * 1000).getUTCFullYear());

function byYear(list: [string, number][]): YearValue[] {
  const sum = new Map<string, number>();
  for (const [y, v] of list) sum.set(y, (sum.get(y) ?? 0) + v);
  return [...sum].sort().map(([y, v]) => [y, Math.round(v * 100) / 100]);
}

/**
 * cash: đồng/CP đúng như lúc chi trả. Yahoo chia mức cổ tức theo các đợt chia tách về sau nên phải nhân ngược lại.
 * stock: tỷ lệ cổ phiếu nhận thêm (%), gồm cả cổ tức cổ phiếu và cổ phiếu thưởng.
 */
export function yahooDividends({ dividends = {}, splits = {} }: YahooEvents) {
  const ratios = Object.values(splits).filter(s => s.numerator > 0 && s.denominator > 0);
  const factor = (after: number) => ratios.filter(s => s.date > after).reduce((f, s) => f * (s.numerator / s.denominator), 1);
  return {
    cash: byYear(Object.values(dividends).map(d => [year(d.date), d.amount * factor(d.date)])),
    stock: byYear(ratios.filter(s => s.numerator > s.denominator).map(s => [year(s.date), (s.numerator / s.denominator - 1) * 100])),
  };
}
