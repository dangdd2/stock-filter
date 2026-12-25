// Các thiết lập MUA (long) trên nến ngày: điểm kích hoạt, cắt lỗ, mục tiêu, trạng thái
import { findPivots, type Pivot } from '@/lib/patternRecognition';
import type { StockIndicatorResult } from '@/types';

export const SETUPS = { choch: 'SMC CHoCH', hl: 'CHoCH → HL', bos: 'SMC BOS', double: 'Hai đáy', triple: 'Ba đáy', round: 'Đáy tròn', triangle: 'Tam giác giảm', wedge: 'Nêm giảm' };
/** Chú thích hiển thị khi rê chuột: phải khớp với quy tắc trong detect(). */
export const SETUP_INFO: Record<keyof typeof SETUPS, string> = {
  choch: 'SMC Mua - CHoCH (Change of Character, đổi tính chất): giá đóng cửa phá đỉnh thấp dần. Trong 20 phiên, giá về chạm vùng mua (order block) rồi đóng cửa trên đỉnh vùng thì kích hoạt, mua ở giá đóng cửa; cắt lỗ ở đáy vùng, chốt lời ở kháng cự gần nhất (không có thì gấp 3 lần rủi ro).',
  hl: 'CHoCH → HL: đang giảm, giá vượt đỉnh thấp dần rồi lùi về tạo đáy cao hơn (HL). Đóng cửa vượt đỉnh ngay trước HL thì kích hoạt; cắt lỗ ở đáy HL, chốt lời gấp 3 lần rủi ro.',
  bos: 'SMC Mua - BOS (Break of Structure, phá cấu trúc): xu hướng tăng với đỉnh và đáy cùng cao dần. Đóng cửa vượt đỉnh trước thì kích hoạt; cắt lỗ ở đáy gần nhất, chốt lời gấp 3 lần rủi ro.',
  double: 'Hai đáy (W): hai đáy lệch không quá 3,5%, cách nhau ít nhất 10 phiên. Đóng cửa vượt đỉnh giữa (neckline) thì kích hoạt; cắt lỗ dưới đáy, mục tiêu bằng neckline cộng chiều cao mẫu hình.',
  triple: 'Ba đáy: ba đáy lệch không quá 3,5%, trải dài ít nhất 20 phiên. Đóng cửa vượt neckline thì kích hoạt; cắt lỗ dưới đáy, mục tiêu bằng neckline cộng chiều cao mẫu hình.',
  round: 'Đáy tròn: giá giảm 10–45%, tích lũy quanh đáy rồi hồi lại hơn nửa đoạn giảm. Đóng cửa vượt miệng trái thì kích hoạt; cắt lỗ ở đáy, mục tiêu bằng miệng cộng độ sâu.',
  triangle: 'Tam giác giảm: cạnh trên đi xuống, ba đáy gần ngang, hai cạnh chụm lại. Đóng cửa vượt Đỉnh 2 thì kích hoạt (quá 10 phiên sau khi hai cạnh chụm mà chưa vượt thì loại); cắt lỗ ở đáy thấp nhất, mục tiêu bằng điểm mua cộng chiều cao tam giác (Đỉnh 1 trừ đáy).',
  wedge: 'Nêm giảm: đỉnh và đáy cùng thấp dần, biên độ co hẹp. Đóng cửa vượt đỉnh gần nhất thì kích hoạt; cắt lỗ ở đáy gần nhất, mục tiêu là đỉnh đầu của nêm.',
};
export const STATUSES = { forming: 'Đang hình thành', near: 'Sát điểm kích hoạt', fired: 'Vừa kích hoạt', retest: 'Kiểm tra lại', ran: 'Đã chạy xa' };
export type SetupType = keyof typeof SETUPS;
export type Status = keyof typeof STATUSES;

interface Raw { type: SetupType; entry: number; stop: number; target: number; from: number; points: (Pivot & { label?: string })[]; fired?: number /* phiên kích hoạt, -1 = chưa */ }
export interface Opportunity extends Raw {
  ticker: string; item: StockIndicatorResult; status: Status; isNew: boolean;
  lossPct: number; gainPct: number; rr: number; remainPct: number;
}

function detect(c: number[], h: number[], l: number[]): Raw[] {
  const pv = findPivots(h, l, 4);
  const H = pv.filter(p => p.type === 'high'), L = pv.filter(p => p.type === 'low');
  const out: Raw[] = [];
  const add = (type: SetupType, entry: number, stop: number, target: number, from: number, points: Raw['points']) => {
    if (stop < entry && target > entry) out.push({ type, entry, stop, target, from, points });
  };
  const [h1, h2] = H.slice(-2), [l1, l2] = L.slice(-2);

  // BOS: đỉnh và đáy cùng cao dần, giá phá đỉnh trước
  if (h2 && l2 && h2.price > h1.price && l2.price > l1.price)
    add('bos', h1.price, l2.price, h1.price + 3 * (h1.price - l2.price), l2.index, [h1, l2]);

  // CHoCH: giá đóng cửa phá đỉnh thấp dần → vùng mua (order block) là nến đáy trước cú phá →
  // trong 20 phiên giá về chạm vùng rồi đóng cửa trên đỉnh vùng thì kích hoạt
  for (let i = H.length - 1; i > 0; i--) {
    const lh = H[i];
    if (lh.price >= H[i - 1].price) continue;
    const brk = c.findIndex((v, j) => j > lh.index && v > lh.price);
    if (brk < 0) continue;
    let ob = lh.index + 1;
    for (let j = ob + 1; j <= brk; j++) if (l[j] < l[ob]) ob = j;
    const top = h[ob], stop = l[ob];
    let touched = false, fired = -1;
    for (let j = brk + 1; j < c.length && j <= brk + 20 && fired < 0; j++) {
      touched ||= l[j] <= top;
      if (touched && c[j] > top) fired = j;
    }
    if (fired < 0 && c.length - 1 > brk + 20) continue; // hết hạn, xét cú phá trước đó
    const entry = fired < 0 ? top : c[fired];
    // chốt lời ở kháng cự gần nhất, không có thì gấp 3 rủi ro
    const res = H.map(p => p.price).filter(v => v >= entry + (entry - stop)); // bỏ kháng cự quá gần (R:R < 1)
    const target = res.length ? Math.min(...res) : entry + 3 * (entry - stop);
    if (stop < entry) out.push({ type: 'choch', entry, stop, target, from: brk, fired,
      points: [{ ...lh, label: 'LH' }, { index: ob, price: stop, type: 'low', label: 'Vùng mua' }] });
    break;
  }

  // CHoCH → HL: phá đỉnh thấp dần rồi tạo đáy cao hơn
  if (l2 && l2.price > l1.price) {
    const before = H.filter(p => p.index < l1.index).slice(-2);
    const top = H.filter(p => p.index > l1.index && p.index < l2.index).pop();
    if (before.length === 2 && top && before[1].price < before[0].price && top.price > before[1].price)
      add('hl', top.price, l2.price, top.price + 3 * (top.price - l2.price), l2.index,
        [{ ...l1, label: 'Đáy' }, { ...top, label: 'Đỉnh CHoCH' }, { ...l2, label: 'HL' }]);
  }

  // Hai đáy / Ba đáy: các đáy ngang nhau, neckline là đỉnh cao nhất ở giữa
  const bottoms = (type: 'double' | 'triple', n: number) => {
    const b = L.slice(-n);
    if (b.length < n) return false;
    const min = Math.min(...b.map(p => p.price)), max = Math.max(...b.map(p => p.price));
    if ((max - min) / min > 0.035 || b[n - 1].index - b[0].index < 10 * (n - 1)) return false;
    const neck = Math.max(...h.slice(b[0].index, b[n - 1].index + 1));
    if ((neck - min) / neck < 0.05) return false;
    // Chân sóng → Đáy 1 → Đỉnh giữa → Đáy 2 (→ Đỉnh giữa → Đáy 3)
    const highest = (a: number, z: number): Pivot => {
      let i = a;
      for (let j = a + 1; j <= z; j++) if (h[j] > h[i]) i = j;
      return { index: i, price: h[i], type: 'high' };
    };
    const path = [{ ...highest(Math.max(0, b[0].index - 60), b[0].index), label: 'Chân sóng' },
      ...b.flatMap((p, i) => [...(i ? [{ ...highest(b[i - 1].index, p.index), label: 'Đỉnh giữa' }] : []), { ...p, label: `Đáy ${i + 1}` }])];
    add(type, neck, min, 2 * neck - min, b[n - 1].index, path);
    return true;
  };
  // Tam giác giảm: Chân sóng → Đáy 1 → Đỉnh 1 → Đáy 2 → Đỉnh 2 (thấp hơn) → Đáy 3, ba đáy gần ngang
  const triangle = () => {
    const b = L.slice(-3);
    if (b.length < 3) return false;
    const lows = b.map(p => p.price), min = Math.min(...lows);
    if ((Math.max(...lows) - min) / min > 0.04) return false;
    const top = (a: number, z: number): Pivot => {
      let i = a;
      for (let j = a + 1; j <= z; j++) if (h[j] > h[i]) i = j;
      return { index: i, price: h[i], type: 'high' };
    };
    const t1 = top(b[0].index, b[1].index), t2 = top(b[1].index, b[2].index);
    if (t2.price > t1.price * 0.98 || (t1.price - min) / t1.price < 0.05) return false;
    // quá 10 phiên sau điểm hai cạnh gặp nhau mà giá chưa phá lên thì mẫu hết hiệu lực
    const apex = t2.index + (t2.price - min) * (t2.index - t1.index) / (t1.price - t2.price);
    if (c.length - 1 > apex + 10 && c[c.length - 1] <= t2.price) return false;
    add('triangle', t2.price, min, t2.price + (t1.price - min), b[2].index, [
      { ...top(Math.max(0, b[0].index - 60), b[0].index), label: 'Chân sóng' },
      { ...b[0], label: 'Đáy 1' }, { ...t1, label: 'Đỉnh 1' }, { ...b[1], label: 'Đáy 2' },
      { ...t2, label: 'Đỉnh 2' }, { ...b[2], label: 'Đáy 3' },
    ]);
    return true;
  };
  if (!triangle() && !bottoms('triple', 3)) bottoms('double', 2);

  // Đáy tròn: miệng trái → đáy rộng ở giữa → hồi ít nhất nửa độ sâu
  const n = c.length;
  if (n >= 60) {
    const rim = Math.max(...h.slice(0, Math.floor(n * 0.35)));
    const rimAt = h.indexOf(rim);
    const low = Math.min(...l.slice(rimAt));
    const lowAt = l.indexOf(low, rimAt);
    const depth = (rim - low) / rim, pos = (lowAt - rimAt) / (n - rimAt);
    const nearLow = c.slice(rimAt).filter(v => v < low + (rim - low) * 0.3).length / (n - rimAt);
    if (depth >= 0.1 && depth <= 0.45 && pos > 0.3 && pos < 0.75 && nearLow >= 0.25 && c[n - 1] > (rim + low) / 2)
      add('round', rim, low, 2 * rim - low, lowAt, [{ index: rimAt, price: rim, type: 'high' }, { index: lowAt, price: low, type: 'low' }]);
  }

  const hs = H.slice(-3), ls = L.slice(-3);
  if (hs.length === 3 && ls.length === 3 && hs[0].price > hs[1].price && hs[1].price > hs[2].price) {
    const lows = ls.map(p => p.price);
    {
      const slope = (a: Pivot, b: Pivot) => (b.price - a.price) / (b.index - a.index);
      if (lows[0] > lows[1] && lows[1] > lows[2] && slope(hs[0], hs[2]) < slope(ls[0], ls[2]))
        add('wedge', hs[2].price, lows[2], hs[0].price, Math.max(hs[2].index, ls[2].index), [...hs, ...ls]);
    }
  }
  return out;
}

function evaluate(c: number[], h: number[], l: number[]) {
  const price = c[c.length - 1];
  return detect(c, h, l).flatMap(s => {
    const after = c.slice(s.from + 1);
    // thủng cắt lỗ hoặc đã đạt mục tiêu thì bỏ
    if (after.some(v => v < s.stop || v >= s.target)) return [];
    const hit = s.fired === undefined ? after.findIndex(v => v > s.entry) : s.fired < 0 ? -1 : s.fired - s.from - 1;
    const status: Status =
      hit < 0 ? (price >= s.entry * 0.97 && price <= s.entry * 1.03 ? 'near' : 'forming')
      : price > s.entry * 1.07 ? 'ran'
      : after.length - hit <= 3 && price >= s.entry ? 'fired'
      : price <= s.entry * 1.03 ? 'retest' : 'ran';
    return [{ ...s, status }];
  });
}

export function findOpportunities(data: StockIndicatorResult[]): Opportunity[] {
  return data.flatMap(item => {
    const { closes6m: c, highs6m: h, lows6m: l, price } = item;
    if (item.error || !c || !h || !l || c.length < 40) return [];
    // so với phiên trước để biết mã nào mới vào trạng thái này
    const prev = new Set(evaluate(c.slice(0, -1), h.slice(0, -1), l.slice(0, -1)).map(s => s.type + s.status));
    return evaluate(c, h, l).map(s => {
      const lossPct = (s.stop / s.entry - 1) * 100, gainPct = (s.target / s.entry - 1) * 100;
      return { ...s, ticker: item.ticker, item, isNew: !prev.has(s.type + s.status), lossPct, gainPct, rr: gainPct / -lossPct, remainPct: (s.target / price - 1) * 100 };
    });
  });
}

/** Backtest trên chính mã này: các lần thiết lập từng kích hoạt đã chạm mục tiêu hay cắt lỗ trước (theo giá đóng cửa). */
export function hitRate(type: SetupType, c: number[], h: number[], l: number[], window = 125) {
  const seen = new Set<number>();
  let win = 0, loss = 0;
  for (let end = window; end < c.length; end++) {
    const a = end - window;
    for (const s of evaluate(c.slice(a, end), h.slice(a, end), l.slice(a, end))) {
      if (s.type !== type || s.status !== 'fired' || seen.has(a + s.from)) continue;
      seen.add(a + s.from);
      const out = c.slice(end).find(v => v >= s.target || v <= s.stop);
      if (out !== undefined) { if (out >= s.target) win++; else loss++; }
    }
  }
  return { win, total: win + loss };
}
