// Các thiết lập MUA (long) trên nến ngày: điểm kích hoạt, cắt lỗ, mục tiêu, trạng thái
import { findPivots, type Pivot } from '@/lib/patternRecognition';
import { runAiTrades } from '@/lib/aiTrades';
import type { StockIndicatorResult } from '@/types';

export const SETUPS = { base: 'Bứt phá nền giá', ai: 'AI Mua/Bán', wyckoff: 'Wyckoff ngày', choch: 'Đảo chiều cấu trúc', hl: 'CHoCH → HL', bos: 'SMC BOS', double: 'Hai đáy', triple: 'Ba đáy', round: 'Đáy tròn', triangle: 'Tam giác giảm', wedge: 'Nêm giảm' };
/** Chú thích hiển thị khi rê chuột: phải khớp với quy tắc trong detect(). */
export const SETUP_INFO: Record<keyof typeof SETUPS, string> = {
  base: 'Bứt phá nền giá: giá đi ngang 25–60 phiên, biên độ giá đóng cửa 8–25%; chưa vượt thì chỉ hiện khi giá cách đỉnh nền không quá 5%. Đóng cửa vượt đỉnh nền với khối lượng từ 1,5 lần trung bình 20 phiên thì kích hoạt; cắt lỗ 7%, mục tiêu bằng đỉnh nền cộng chiều cao nền.',
  ai: 'AI Mua/Bán: vị thế đang mở theo bộ quy tắc ở tab AI Mua/Bán (vượt đỉnh 20 phiên, trên MA50, khối lượng lớn). Điểm mua là giá vốn; cắt lỗ 7%, mục tiêu 15%. Vị thế đã bán thì không còn hiện.',
  wyckoff: 'Wyckoff ngày (tích lũy): sau đợt giảm có đáy bán tháo (SC) và nhịp hồi tự nhiên (AR), tìm đáy LPS cao hơn SC với khối lượng cạn. Đóng cửa vượt đỉnh nến LPS thì mua thăm dò; giá vượt đỉnh nền (AR) là SOS. Cắt lỗ ở đáy LPS, mục tiêu là đỉnh chân sóng.',
  choch: 'SMC Mua - CHoCH (Change of Character, đổi tính chất): giá đóng cửa phá đỉnh thấp dần. Trong 20 phiên, giá về chạm vùng mua (order block) rồi đóng cửa trên đỉnh vùng thì kích hoạt, mua ở giá đóng cửa; cắt lỗ ở đáy vùng, chốt lời ở kháng cự gần nhất (không có thì gấp 3 lần rủi ro).',
  hl: 'CHoCH → HL: đang giảm, giá vượt đỉnh thấp dần rồi lùi về tạo đáy cao hơn (HL). Đóng cửa vượt đỉnh ngay trước HL thì kích hoạt; cắt lỗ ở đáy HL, chốt lời gấp 3 lần rủi ro.',
  bos: 'SMC Mua - BOS (Break of Structure, phá cấu trúc): xu hướng tăng với đỉnh và đáy cùng cao dần. Đóng cửa vượt đỉnh trước thì kích hoạt; cắt lỗ ở đáy gần nhất, chốt lời gấp 3 lần rủi ro.',
  double: 'Hai đáy (W): hai đáy lệch không quá 3,5%, cách nhau ít nhất 10 phiên. Đóng cửa vượt đỉnh giữa (neckline) thì kích hoạt; cắt lỗ dưới đáy, mục tiêu bằng neckline cộng chiều cao mẫu hình.',
  triple: 'Ba đáy: ba đáy lệch không quá 3,5%, trải dài ít nhất 20 phiên. Đóng cửa vượt neckline thì kích hoạt; cắt lỗ dưới đáy, mục tiêu bằng neckline cộng chiều cao mẫu hình.',
  round: 'Đáy tròn: giá giảm 10–45%, tích lũy quanh đáy rồi hồi lại hơn nửa đoạn giảm. Đóng cửa vượt miệng trái thì kích hoạt; cắt lỗ ở đáy, mục tiêu bằng miệng cộng độ sâu.',
  triangle: 'Tam giác giảm: cạnh trên đi xuống, ba đáy gần ngang, hai cạnh chụm lại. Đóng cửa vượt Đỉnh 2 thì kích hoạt (quá 10 phiên sau khi hai cạnh chụm mà chưa vượt thì loại); cắt lỗ ở đáy thấp nhất, mục tiêu bằng điểm mua cộng chiều cao tam giác (Đỉnh 1 trừ đáy).',
  wedge: 'Nêm giảm: đỉnh và đáy cùng thấp dần, biên độ co hẹp. Đóng cửa vượt đỉnh gần nhất thì kích hoạt; cắt lỗ ở đáy gần nhất, mục tiêu là đỉnh đầu của nêm.',
};
export const STATUSES = { forming: 'Đang hình thành', near: 'Sát điểm kích hoạt', fired: 'Đã kích hoạt', retest: 'Kiểm tra lại', ran: 'Đã chạy xa' };
export const BADGE: Record<Status, string> = {
  forming: 'bg-blue-500/15 text-blue-400', near: 'bg-amber-500/15 text-amber-400', fired: 'bg-emerald-500/15 text-emerald-400',
  retest: 'bg-violet-500/15 text-violet-400', ran: 'bg-rose-500/15 text-rose-400',
};
export type SetupType = keyof typeof SETUPS;
export type Status = keyof typeof STATUSES;

interface Raw { type: SetupType; entry: number; stop: number; target: number; from: number; points: (Pivot & { label?: string })[]; fired?: number /* phiên kích hoạt, -1 = chưa */; box?: { from: number; to: number; hi: number; lo: number; label: string } }
export interface Opportunity extends Raw {
  ticker: string; item: StockIndicatorResult; status: Status; isNew: boolean;
  lossPct: number; gainPct: number; rr: number; remainPct: number;
}

const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / (v.length || 1);

/** Nền giá kết thúc ngay trước phiên `end`: lấy đoạn dài nhất còn đủ hẹp. */
function baseBefore(c: number[], end: number) {
  for (let len = Math.min(60, end); len >= 25; len--) {
    const part = c.slice(end - len, end);
    const hi = Math.max(...part), lo = Math.min(...part), depth = (hi - lo) / lo;
    // đi ngang: trung bình hai nửa nền lệch không quá 5% (loại đoạn đang dốc lên/xuống)
    const flat = Math.abs(mean(part.slice(len >> 1)) / mean(part.slice(0, len >> 1)) - 1) <= 0.05;
    if (depth >= 0.08 && depth <= 0.25 && flat) return { from: end - len, to: end - 1, hi, lo, label: 'Nền giá' };
  }
  return null;
}

function breakout(c: number[], h: number[], l: number[], v: number[]): Raw | null {
  const n = c.length;
  const make = (box: NonNullable<Raw['box']>, from: number, fired: number): Raw => ({
    type: 'base', entry: box.hi, stop: box.hi * 0.93, target: 2 * box.hi - box.lo, from, fired, box,
    points: [{ index: box.from + c.slice(box.from, box.to + 1).indexOf(box.lo), price: box.lo, type: 'low', label: 'Đáy nền' },
      { index: box.from + c.slice(box.from, box.to + 1).indexOf(box.hi), price: box.hi, type: 'high', label: 'Đỉnh nền' }],
  });
  for (let j = n - 1; j >= Math.max(25, n - 20); j--) {
    const box = baseBefore(c, j);
    if (box && c[j] > box.hi && c[j - 1] <= box.hi && v[j] >= 1.5 * mean(v.slice(Math.max(0, j - 20), j)))
      return make(box, j - 1, j);
  }
  const box = baseBefore(c, n);
  return box && c[n - 1] >= box.hi * 0.95 ? make(box, n - 1, -1) : null; // còn xa đỉnh nền thì chưa đáng theo dõi
}

/** Khối lượng lớn nhất của các phiên giảm trong 10 phiên trước phiên `i`: ngưỡng phải vượt để có pocket pivot. */
export function pocketVolume(c: number[], v: number[], i: number) {
  let max = 0;
  for (let j = Math.max(1, i - 10); j < i; j++) if (c[j] < c[j - 1]) max = Math.max(max, v[j]);
  return max;
}

/** Pocket pivot: phiên tăng, đóng cửa không dưới MA10 và MA50, khối lượng hơn mọi phiên giảm trong 10 phiên trước. */
export function isPocketPivot(c: number[], v: number[], i: number) {
  if (i < 49) return false;
  const max = pocketVolume(c, v, i);
  return max > 0 && v[i] > max && c[i] > c[i - 1] && c[i] >= mean(c.slice(i - 9, i + 1)) && c[i] >= mean(c.slice(i - 49, i + 1));
}

function aiSetup(c: number[], h: number[], v: number[]): Raw | null {
  const open = runAiTrades(c, h, v, c.map((_, i) => i)).find(t => !t.exit);
  if (!open) return null;
  const last = open.buys[open.buys.length - 1].i;
  return { type: 'ai', entry: open.cost, stop: open.cost * 0.93, target: open.cost * 1.15, from: last - 1, fired: last,
    points: open.buys.map((b, n) => ({ index: b.i, price: b.price, type: 'low', label: n ? 'Mua thêm' : 'Mua mới' })) };
}

/** Tích lũy Wyckoff: SC → AR → LPS (mua thăm dò) → SOS. */
function wyckoff(c: number[], h: number[], l: number[], v: number[]): Raw | null {
  const n = c.length;
  const sc = l.indexOf(Math.min(...l));
  if (sc < 10 || n - sc < 30) return null; // chưa có đoạn giảm trước đó hoặc nền còn quá ngắn
  const before = h.slice(Math.max(0, sc - 60), sc);
  const peak = Math.max(...before), peakAt = Math.max(0, sc - 60) + before.indexOf(peak);
  if (peak < l[sc] * 1.15) return null;
  const climax = Math.max(...v.slice(sc - 3, sc + 2));
  if (climax < 1.5 * mean(v.slice(Math.max(0, sc - 23), sc - 3))) return null;
  const rally = h.slice(sc + 1, sc + 26);
  const top = Math.max(...rally), ar = sc + 1 + rally.indexOf(top);
  if (top < l[sc] * 1.08) return null;
  const lows = findPivots(h, l, 4).filter(p => p.type === 'low' && p.index > ar);
  // LPS: đáy gần nhất, cao hơn SC, khối lượng cạn so với lúc bán tháo
  const lps = lows.filter(p => p.price > l[sc] && p.price < top && mean(v.slice(p.index - 2, p.index + 3)) < climax * 0.6).pop();
  if (!lps) return null;
  const hit = c.findIndex((x, i) => i > lps.index && x > h[lps.index]);
  const entry = hit < 0 ? h[lps.index] : c[hit];
  const target = peak >= entry * 1.1 ? peak : entry + (top - l[sc]);
  const st = lows.filter(p => p.index < lps.index && p.price < (top + l[sc]) / 2).slice(-2);
  return { type: 'wyckoff', entry, stop: lps.price * 0.99, target, from: lps.index, fired: hit,
    box: { from: sc, to: n - 1, hi: top, lo: l[sc], label: 'SOS khi vượt đỉnh nền' },
    points: [{ index: peakAt, price: peak, type: 'high', label: 'Chân sóng' }, { index: sc, price: l[sc], type: 'low', label: 'SC' },
      { index: ar, price: top, type: 'high', label: 'AR' }, ...st.map(p => ({ ...p, label: 'ST' })), { ...lps, label: 'LPS' }] };
}

function detect(c: number[], h: number[], l: number[], v: number[]): Raw[] {
  const pv = findPivots(h, l, 4);
  const H = pv.filter(p => p.type === 'high'), L = pv.filter(p => p.type === 'low');
  const out: Raw[] = [];
  const add = (type: SetupType, entry: number, stop: number, target: number, from: number, points: Raw['points']) => {
    if (stop < entry && target > entry) out.push({ type, entry, stop, target, from, points });
  };
  const [h1, h2] = H.slice(-2), [l1, l2] = L.slice(-2);

  for (const s of [breakout(c, h, l, v), aiSetup(c, h, v), wyckoff(c, h, l, v)])
    if (s && s.stop < s.entry && s.target > s.entry) out.push(s);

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

function evaluate(c: number[], h: number[], l: number[], v: number[]) {
  const price = c[c.length - 1];
  return detect(c, h, l, v).flatMap(s => {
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
    const { closes6m: c, highs6m: h, lows6m: l, volumes6m: v, price } = item;
    if (item.error || !c || !h || !l || !v || c.length < 40) return [];
    // so với phiên trước để biết mã nào mới vào trạng thái này
    const prev = new Set(evaluate(c.slice(0, -1), h.slice(0, -1), l.slice(0, -1), v.slice(0, -1)).map(s => s.type + s.status));
    return evaluate(c, h, l, v).map(s => {
      const lossPct = (s.stop / s.entry - 1) * 100, gainPct = (s.target / s.entry - 1) * 100;
      return { ...s, ticker: item.ticker, item, isNew: !prev.has(s.type + s.status), lossPct, gainPct, rr: gainPct / -lossPct, remainPct: (s.target / price - 1) * 100 };
    });
  });
}

/** Backtest trên chính mã này: các lần thiết lập từng kích hoạt đã chạm mục tiêu hay cắt lỗ trước (theo giá đóng cửa). */
export function hitRate(type: SetupType, c: number[], h: number[], l: number[], v: number[], window = 125) {
  const seen = new Set<number>();
  let win = 0, loss = 0;
  for (let end = window; end < c.length; end++) {
    const a = end - window;
    for (const s of evaluate(c.slice(a, end), h.slice(a, end), l.slice(a, end), v.slice(a, end))) {
      if (s.type !== type || s.status !== 'fired' || seen.has(a + s.from)) continue;
      seen.add(a + s.from);
      const out = c.slice(end).find(v => v >= s.target || v <= s.stop);
      if (out !== undefined) { if (out >= s.target) win++; else loss++; }
    }
  }
  return { win, total: win + loss };
}
