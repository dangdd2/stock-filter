// Yahoo có thể trả thêm nến cho ngày nghỉ (giá đứng yên, khối lượng 0), khiến "phiên mới nhất" không có giá trị.
type Bar = { time: number; volume: number; high: number; low: number };

const isWeekend = (time: number) => {
  const day = new Date((time + 7 * 3600) * 1000).getUTCDay(); // theo giờ VN
  return day === 0 || day === 6;
};

/** Bỏ nến cuối tuần và các nến rỗng ở cuối chuỗi, để phiên cuối là phiên giao dịch gần nhất. */
export function tradingBars<T extends Bar>(bars: T[]): T[] {
  const out = bars.filter(b => !isWeekend(b.time));
  while (out.length && out[out.length - 1].volume === 0 && out[out.length - 1].high === out[out.length - 1].low) out.pop();
  return out;
}
