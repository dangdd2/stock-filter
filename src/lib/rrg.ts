// Sức mạnh dòng tiền: RRG (sức mạnh & đà tương đối so với mốc tham chiếu) và đường RS.
// Công thức là bản xấp xỉ công khai của JdK RS-Ratio/RS-Momentum, không phải công thức bản quyền.

export type Series = { day: string; close: number }[];
export interface RrgPoint { day: string; x: number; y: number }
export interface Strength { rrg: RrgPoint[]; rs: { day: string; value: number }[] }
export type Status = 'Dẫn dắt' | 'Suy yếu' | 'Đội sổ' | 'Phục hồi';

export const STATUS_COLOR: Record<Status, string> = {
  'Dẫn dắt': '#16c964', 'Suy yếu': '#ffa53a', 'Đội sổ': '#f31260', 'Phục hồi': '#0ea5ff',
};

export function statusOf(p: { x: number; y: number }): Status {
  if (p.x >= 100) return p.y >= 100 ? 'Dẫn dắt' : 'Suy yếu';
  return p.y >= 100 ? 'Phục hồi' : 'Đội sổ';
}

/** Ngày giao dịch theo giờ Việt Nam (UTC+7). */
export const dayOf = (unix: number) => new Date((unix + 7 * 3600) * 1000).toISOString().slice(0, 10);

/** Trung bình trượt; phần tử đầu ra thứ i ứng với đầu vào i + n - 1. */
const sma = (v: number[], n: number) =>
  v.slice(n - 1).map((_, i) => v.slice(i, i + n).reduce((s, x) => s + x, 0) / n);

export function strength(stock: Series, bench: Series): Strength {
  const benchBy = new Map(bench.map(p => [p.day, p.close]));
  const joined = stock.filter(p => (benchBy.get(p.day) ?? 0) > 0 && p.close > 0);
  const days = joined.map(p => p.day);
  const rel = joined.map(p => p.close / benchBy.get(p.day)!);

  // Sức mạnh = RS so với trung bình 20 phiên, làm mượt 5 phiên. Đà = sức mạnh so với trung bình 10 phiên.
  const base = sma(rel, 20);
  const ratio = sma(base.map((m, i) => (rel[i + 19] / m) * 100), 5); // bắt đầu tại phiên 23
  const mom = sma(ratio, 10);                                        // bắt đầu tại phiên 32
  const rrg = mom.map((m, i) => ({ day: days[i + 32], x: ratio[i + 9], y: (ratio[i + 9] / m) * 100 }));

  // RS 0–100: RSI14 (làm mượt Wilder) của tỷ số giá / mốc tham chiếu
  const rs: Strength['rs'] = [];
  let gain = 0, loss = 0;
  for (let i = 1; i < rel.length; i++) {
    const d = rel[i] - rel[i - 1];
    const k = Math.min(i, 14);
    gain += (Math.max(d, 0) - gain) / k;
    loss += (Math.max(-d, 0) - loss) / k;
    if (i >= 14) rs.push({ day: days[i], value: gain + loss ? (gain / (gain + loss)) * 100 : 50 });
  }
  return { rrg, rs };
}

/** Chỉ số bình quân đều (ngành, hoặc cả rổ khi không lấy được VN-Index). Gốc 100. */
export function equalWeight(members: Series[]): Series {
  const sums = new Map<string, { total: number; n: number }>();
  for (const s of members) {
    for (let i = 1; i < s.length; i++) {
      const g = sums.get(s[i].day) ?? { total: 0, n: 0 };
      g.total += s[i].close / s[i - 1].close - 1;
      g.n++;
      sums.set(s[i].day, g);
    }
  }
  // Bỏ các ngày quá ít mã có dữ liệu để một mã lẻ không kéo lệch chỉ số
  const min = Math.max(1, Math.floor(members.length / 3));
  let level = 100;
  return [...sums].filter(([, g]) => g.n >= min).sort(([a], [b]) => a.localeCompare(b))
    .map(([day, g]) => ({ day, close: (level *= 1 + g.total / g.n) }));
}
