// Công thức định giá, đối chiếu với số liệu trong ảnh mẫu (VCI, VPB).
export type Inputs = { eps: number; growth: number; years: number; pe: number; required: number; fcfps: number };
export const PAYBACK_YEARS = 8;
export const ALARM = 1.2;

/** Tổng dòng tiền trên mỗi cổ phiếu sau `years` năm, tăng đều `growth` %. */
export function cumulative(base: number, growth: number, years: number) {
  let sum = 0;
  for (let i = 1; i <= years; i++) sum += base * (1 + growth / 100) ** i;
  return sum;
}

/** Số năm trọn vẹn mà tổng dòng tiền chưa vượt giá mua. */
export function payback(price: number, base: number, growth: number) {
  if (!(base > 0 && price > 0)) return 0;
  let years = 0;
  while (years < 50 && cumulative(base, growth, years + 1) <= price) years++;
  return years;
}

export function valuate(v: Inputs, price: number) {
  const futureEps = v.eps * (1 + v.growth / 100) ** v.years;
  const futureValue = futureEps * v.pe;
  const value = futureValue / (1 + v.required / 100) ** v.years;
  return {
    futureEps, futureValue, value, alarm: value * ALARM,
    fcfPayback: payback(price, v.fcfps, v.growth), epsPayback: payback(price, v.eps, v.growth),
    pe: v.eps > 0 ? price / v.eps : null,
    peg: v.eps > 0 && v.growth > 0 ? price / v.eps / v.growth : null,
  };
}
