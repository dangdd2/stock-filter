export type Bar = { time: number; open: number; high: number; low: number; close: number; volume: number };
export type Frame = '1H' | '2H' | '3H' | 'D' | 'W' | 'M';
export const isHourly = (f: Frame) => f.endsWith('H');
export type Values = (number | null)[];

/** Gộp nến ngày thành nến tuần (bắt đầu thứ Hai) hoặc tháng; nến 1 giờ thành 2, 3 giờ (không vắt qua ngày). */
export function group(bars: Bar[], frame: Frame) {
  if (frame === 'D' || frame === '1H') return bars;
  const out = new Map<string, Bar>();
  let day = 0, n = 0;
  for (const b of bars) {
    const d = new Date(b.time * 1000);
    const today = Math.floor(b.time / 86400);
    n = today === day ? n + 1 : 0;
    day = today;
    const key = isHourly(frame) ? `${today}-${Math.floor(n / parseInt(frame))}` : frame === 'M' ? `${d.getUTCFullYear()}-${d.getUTCMonth()}` : String(Math.floor((b.time / 86400 + 3) / 7));
    const g = out.get(key);
    if (!g) out.set(key, { ...b });
    else Object.assign(g, { high: Math.max(g.high, b.high), low: Math.min(g.low, b.low), close: b.close, volume: g.volume + b.volume });
  }
  return [...out.values()];
}

export const heikin = (bars: Bar[]) => bars.reduce<Bar[]>((out, b, i) => {
  const close = (b.open + b.high + b.low + b.close) / 4;
  const open = i ? (out[i - 1].open + out[i - 1].close) / 2 : (b.open + b.close) / 2;
  out.push({ ...b, open, close, high: Math.max(b.high, open, close), low: Math.min(b.low, open, close) });
  return out;
}, []);

const roll = (v: number[], n: number, f: (w: number[]) => number): Values => v.map((_, i) => (i < n - 1 ? null : f(v.slice(i - n + 1, i + 1))));
const mean = (w: number[]) => w.reduce((s, x) => s + x, 0) / w.length;
export const sma = (v: number[], n: number) => roll(v, n, mean);
export const ema = (v: number[], n: number) => v.reduce<number[]>((o, x, i) => { o.push(i ? o[i - 1] + (x - o[i - 1]) * 2 / (n + 1) : x); return o; }, []);
export const bollinger = (v: number[], k: number) => roll(v, 20, w => mean(w) + k * Math.sqrt(mean(w.map(x => (x - mean(w)) ** 2))));

export function rsi(v: number[], n = 14): Values {
  let up = 0, down = 0;
  return v.map((c, i) => {
    if (!i) return null;
    const d = c - v[i - 1], k = Math.min(i, n);
    up += (Math.max(d, 0) - up) / k; down += (Math.max(-d, 0) - down) / k;
    return i < n ? null : 100 - 100 / (1 + up / (down || 1e-9));
  });
}

export const stochastic = (bars: Bar[], n = 14): Values => bars.map((b, i) => {
  if (i < n - 1) return null;
  const w = bars.slice(i - n + 1, i + 1);
  const lo = Math.min(...w.map(x => x.low)), hi = Math.max(...w.map(x => x.high));
  return hi === lo ? 50 : (b.close - lo) / (hi - lo) * 100;
});

export const obv = (bars: Bar[]) => bars.reduce<number[]>((o, b, i) => { o.push(i ? o[i - 1] + Math.sign(b.close - bars[i - 1].close) * b.volume : 0); return o; }, []);

/** VWAP trượt n phiên (dữ liệu ngày nên không tính được VWAP trong phiên). */
export const vwap = (bars: Bar[], n = 20): Values => bars.map((_, i) => {
  if (i < n - 1) return null;
  const w = bars.slice(i - n + 1, i + 1), vol = w.reduce((s, b) => s + b.volume, 0);
  return vol ? w.reduce((s, b) => s + (b.high + b.low + b.close) / 3 * b.volume, 0) / vol : null;
});

export type Plot = { v: Values; color?: string; bar?: boolean; dots?: boolean };
export type Study = { name: string; pane?: boolean; run: (bars: Bar[]) => Plot[] };

const BLUE = '#38bdf8', ORANGE = '#f59e0b', PURPLE = '#c084fc', GRAY = '#64748b', GREEN = '#089981', RED = '#f23645';
type Series = (number | null)[];

/** Tính trên đoạn có số (bỏ các ô trống ở đầu) rồi trả về đúng vị trí. */
const after = (v: Series, f: (x: number[]) => Values): Values => {
  const i = v.findIndex(x => x != null);
  return i < 0 ? v.map(() => null) : [...v.slice(0, i).map(() => null), ...f(v.slice(i).map(x => x ?? 0))];
};
const zip = (a: Series, b: Series, f: (x: number, y: number) => number): Values =>
  a.map((x, i) => { const y = b[i]; if (x == null || y == null) return null; const r = f(x, y); return Number.isFinite(r) ? r : null; });
const sub = (a: Series, b: Series) => zip(a, b, (x, y) => x - y);
const div = (a: Series, b: Series, k = 1) => zip(a, b, (x, y) => (y ? x / y * k : 0));
const smooth = (v: Series, n: number) => after(v, x => sma(x, n));
const expo = (v: Series, n: number) => after(v, x => ema(x, n));
const sum = (v: Series, n: number) => after(v, x => roll(x, n, w => w.reduce((s, y) => s + y, 0)));
const highest = (v: number[], n: number) => roll(v, n, w => Math.max(...w));
const lowest = (v: number[], n: number) => roll(v, n, w => Math.min(...w));
const shift = (v: Series, k: number): Values => v.map((_, i) => v[i - k] ?? null);
/** Trung bình kiểu Wilder. */
const rma = (v: number[], n: number): Values => {
  let prev = 0;
  return v.map((x, i) => { prev += (x - prev) / Math.min(i + 1, n); return i < n - 1 ? null : prev; });
};
export const wma = (v: number[], n: number) => roll(v, n, w => w.reduce((s, x, i) => s + x * (i + 1), 0) / (n * (n + 1) / 2));
const stdev = (w: number[]) => { const m = mean(w); return Math.sqrt(mean(w.map(x => (x - m) ** 2))); };

const C = (b: Bar[]) => b.map(x => x.close);
const H = (b: Bar[]) => b.map(x => x.high);
const L = (b: Bar[]) => b.map(x => x.low);
const V = (b: Bar[]) => b.map(x => x.volume);
const median = (b: Bar[]) => b.map(x => (x.high + x.low) / 2);
const typical = (b: Bar[]) => b.map(x => (x.high + x.low + x.close) / 3);
const trueRange = (b: Bar[]) => b.map((x, i) => (i ? Math.max(x.high - x.low, Math.abs(x.high - b[i - 1].close), Math.abs(x.low - b[i - 1].close)) : x.high - x.low));
const atr = (b: Bar[], n: number) => rma(trueRange(b), n);
const flow = (b: Bar[]) => b.map(x => (x.high === x.low ? 0 : ((x.close - x.low) - (x.high - x.close)) / (x.high - x.low) * x.volume));
const cumulate = (v: number[]) => v.reduce<number[]>((o, x, i) => { o.push((o[i - 1] ?? 0) + x); return o; }, []);
const change = (v: number[], n = 1) => v.map((x, i) => (i < n ? 0 : x - v[i - n]));

const bands = (mid: Values, width: Values, k: number): Plot[] => [
  { v: zip(mid, width, (m, w) => m + k * w), color: GRAY }, { v: mid, color: ORANGE }, { v: zip(mid, width, (m, w) => m - k * w), color: GRAY },
];
const channel = (b: Bar[], n: number): Plot[] => {
  const hi = highest(H(b), n), lo = lowest(L(b), n);
  return [{ v: hi, color: GREEN }, { v: zip(hi, lo, (x, y) => (x + y) / 2), color: GRAY }, { v: lo, color: RED }];
};
const oscillator = (v: Values): Plot[] => [{ v, bar: true }];

function parabolic(b: Bar[], step = 0.02, max = 0.2): Values {
  let up = true, sar = b[0]?.low ?? 0, ep = b[0]?.high ?? 0, af = step;
  return b.map((x, i) => {
    if (!i) return null;
    sar += af * (ep - sar);
    sar = up ? Math.min(sar, b[i - 1].low, b[i - 2]?.low ?? b[i - 1].low) : Math.max(sar, b[i - 1].high, b[i - 2]?.high ?? b[i - 1].high);
    if (up ? x.low < sar : x.high > sar) { up = !up; sar = ep; ep = up ? x.high : x.low; af = step; }
    else if (up ? x.high > ep : x.low < ep) { ep = up ? x.high : x.low; af = Math.min(max, af + step); }
    return sar;
  });
}

function superTrend(b: Bar[], n = 10, k = 3): Plot[] {
  const a = atr(b, n), mid = median(b);
  const up: Values = [], down: Values = [];
  let upper = Infinity, lower = -Infinity, trend = 1;
  b.forEach((x, i) => {
    const r = a[i];
    if (r == null) { up.push(null); down.push(null); return; }
    const prev = b[i - 1].close, nu = mid[i] + k * r, nl = mid[i] - k * r;
    const oldUpper = upper, oldLower = lower;
    upper = nu < upper || prev > upper ? nu : upper;
    lower = nl > lower || prev < lower ? nl : lower;
    if (x.close > oldUpper) trend = 1; else if (x.close < oldLower) trend = -1;
    up.push(trend > 0 ? lower : null); down.push(trend < 0 ? upper : null);
  });
  return [{ v: up, color: GREEN, dots: true }, { v: down, color: RED, dots: true }];
}

function directional(b: Bar[], n = 14): Plot[] {
  const plus = b.map((x, i) => { if (!i) return 0; const u = x.high - b[i - 1].high, d = b[i - 1].low - x.low; return u > d && u > 0 ? u : 0; });
  const minus = b.map((x, i) => { if (!i) return 0; const u = x.high - b[i - 1].high, d = b[i - 1].low - x.low; return d > u && d > 0 ? d : 0; });
  const tr = atr(b, n), pdi = div(rma(plus, n), tr, 100), mdi = div(rma(minus, n), tr, 100);
  const dx = zip(pdi, mdi, (p, m) => (p + m ? Math.abs(p - m) / (p + m) * 100 : 0));
  return [{ v: after(dx, x => rma(x, n)), color: ORANGE }, { v: pdi, color: GREEN }, { v: mdi, color: RED }];
}

const smi = (b: Bar[], long = 20, shortLen = 5) => {
  const d = change(C(b));
  const twice = (v: number[]) => ema(ema(v, long), shortLen);
  return div(twice(d), twice(d.map(Math.abs)));
};
/** Độ biến động năm hoá (%) của cửa sổ 20 phiên. */
const annual = (v: number[], f: (w: number[]) => number, n = 20) => roll(v, n, w => f(w) * Math.sqrt(252) * 100);
const logReturns = (b: Bar[]) => b.map((x, i) => (i ? Math.log(x.close / b[i - 1].close) : 0));

export const STUDIES: Record<string, Study> = {
  vol: { name: 'Khối lượng', run: () => [] }, // vẽ riêng ở đáy khung giá
  ma10: { name: 'MA 10', run: b => [{ v: sma(C(b), 10), color: '#22d3ee' }] },
  ma20: { name: 'MA 20', run: b => [{ v: sma(C(b), 20), color: ORANGE }] },
  ma50: { name: 'MA 50', run: b => [{ v: sma(C(b), 50), color: BLUE }] },
  ma100: { name: 'MA 100', run: b => [{ v: sma(C(b), 100), color: PURPLE }] },
  ma200: { name: 'MA 200', run: b => [{ v: sma(C(b), 200), color: '#f472b6' }] },
  ema9: { name: 'EMA 9', run: b => [{ v: ema(C(b), 9), color: '#a3e635' }] },
  ema21: { name: 'EMA 21', run: b => [{ v: ema(C(b), 21), color: '#fb923c' }] },
  ema50: { name: 'EMA 50', run: b => [{ v: ema(C(b), 50), color: '#60a5fa' }] },
  ema200: { name: 'EMA 200', run: b => [{ v: ema(C(b), 200), color: '#e879f9' }] },
  wma: { name: 'WMA 20 (trung bình trọng số)', run: b => [{ v: wma(C(b), 20), color: '#fde047' }] },
  hma: { name: 'Hull Moving Average', run: b => [{ v: after(sub(zip(wma(C(b), 10), wma(C(b), 10), x => 2 * x), wma(C(b), 20)), x => wma(x, 4)), color: '#4ade80' }] },
  vwma: { name: 'VWMA 20 (trung bình theo khối lượng)', run: b => [{ v: div(sum(b.map(x => x.close * x.volume), 20), sum(V(b), 20)), color: '#5eead4' }] },
  dema: { name: 'Double EMA', run: b => { const a = ema(C(b), 20); return [{ v: zip(a, ema(a, 20), (x, y) => 2 * x - y), color: '#fca5a5' }]; } },
  tema: { name: 'Triple EMA', run: b => { const a = ema(C(b), 20), c = ema(a, 20), d = ema(c, 20); return [{ v: a.map((x, i) => 3 * x - 3 * c[i] + d[i]), color: '#fdba74' }]; } },
  vwap: { name: 'VWAP 20 phiên', run: b => [{ v: vwap(b), color: '#2dd4bf' }] },
  bb: { name: 'Bollinger Bands', run: b => bands(sma(C(b), 20), roll(C(b), 20, stdev), 2) },
  keltner: { name: 'Kênh Keltner', run: b => bands(ema(C(b), 20), atr(b, 10), 2) },
  donchian: { name: 'Kênh Donchian', run: b => channel(b, 20) },
  hl52: { name: '52 Week High/Low', run: b => channel(b, Math.min(250, b.length)) },
  envelope: { name: 'Đường bao giá (Envelope)', run: b => { const m = sma(C(b), 20); return bands(m, m.map(x => (x == null ? null : x * 0.025)), 1); } },
  ichimoku: { name: 'Mây Ichimoku', run: b => {
    const mid = (n: number) => zip(highest(H(b), n), lowest(L(b), n), (x, y) => (x + y) / 2);
    const tenkan = mid(9), kijun = mid(26);
    return [{ v: tenkan, color: BLUE }, { v: kijun, color: RED }, { v: shift(zip(tenkan, kijun, (x, y) => (x + y) / 2), 26), color: GREEN }, { v: shift(mid(52), 26), color: ORANGE }, { v: C(b).map((_, i) => b[i + 26]?.close ?? null), color: PURPLE }];
  } },
  psar: { name: 'Parabolic SAR', run: b => [{ v: parabolic(b), color: BLUE, dots: true }] },
  supertrend: { name: 'SuperTrend', run: superTrend },
  kroll: { name: 'Chiến lược Chande Kroll Stop', run: b => {
    const a = atr(b, 10);
    const hi = zip(highest(H(b), 10), a, (h, r) => h - r), lo = zip(lowest(L(b), 10), a, (l, r) => l + r);
    return [{ v: after(hi, x => highest(x, 9)), color: ORANGE }, { v: after(lo, x => lowest(x, 9)), color: BLUE }];
  } },

  rsi: { name: 'RSI 14', pane: true, run: b => [{ v: rsi(C(b)), color: PURPLE }] },
  stochrsi: { name: 'Stochastic RSI', pane: true, run: b => {
    const r = rsi(C(b));
    const k = smooth(after(r, x => zip(sub(x, lowest(x, 14)), sub(highest(x, 14), lowest(x, 14)), (n, d) => (d ? n / d * 100 : 50))), 3);
    return [{ v: k, color: BLUE }, { v: smooth(k, 3), color: ORANGE }];
  } },
  macd: { name: 'MACD', pane: true, run: b => {
    const m = sub(ema(C(b), 12), ema(C(b), 26)), s = expo(m, 9);
    return [{ v: sub(m, s), bar: true }, { v: m, color: BLUE }, { v: s, color: ORANGE }];
  } },
  stoch: { name: 'Stochastic', pane: true, run: b => { const k = stochastic(b); return [{ v: k, color: BLUE }, { v: smooth(k, 3), color: ORANGE }]; } },
  adx: { name: 'ADX and DI', pane: true, run: b => directional(b) },
  dmi: { name: 'Chuyển động Định hướng', pane: true, run: b => directional(b).slice(1) },
  aroon: { name: 'Aroon', pane: true, run: b => {
    const since = (v: number[], pick: (...n: number[]) => number) => roll(v, 15, w => (w.lastIndexOf(pick(...w)) / 14) * 100);
    return [{ v: since(H(b), Math.max), color: ORANGE }, { v: since(L(b), Math.min), color: BLUE }];
  } },
  ao: { name: 'Awesome Oscillator', pane: true, run: b => oscillator(sub(sma(median(b), 5), sma(median(b), 34))) },
  ac: { name: 'Accelerator Oscillator', pane: true, run: b => { const a = sub(sma(median(b), 5), sma(median(b), 34)); return oscillator(sub(a, smooth(a, 5))); } },
  atr: { name: 'ATR (biên độ thực trung bình)', pane: true, run: b => [{ v: atr(b, 14), color: RED }] },
  chaikinvol: { name: 'Biến động Chaikin', pane: true, run: b => { const e = ema(b.map(x => x.high - x.low), 10); return [{ v: e.map((x, i) => (i < 10 || !e[i - 10] ? null : (x / e[i - 10] - 1) * 100)), color: BLUE }]; } },
  cmf: { name: 'Dòng tiền Chaikin (CMF)', pane: true, run: b => [{ v: div(sum(flow(b), 20), sum(V(b), 20)), color: GREEN }] },
  chaikinosc: { name: 'Dao động Chaikin', pane: true, run: b => { const a = cumulate(flow(b)); return [{ v: sub(ema(a, 3), ema(a, 10)), color: BLUE }]; } },
  adl: { name: 'Tích luỹ/Phân phối (A/D)', pane: true, run: b => [{ v: cumulate(flow(b)), color: BLUE }] },
  volcc: { name: 'Biến động Close-to-Close', pane: true, run: b => [{ v: annual(logReturns(b), stdev), color: BLUE }] },
  volzero: { name: 'Biến động không theo xu hướng Close-to-Close', pane: true, run: b => [{ v: annual(logReturns(b), w => Math.sqrt(mean(w.map(x => x * x)))), color: ORANGE }] },
  volohlc: { name: 'Biến động O-H-L-C', pane: true, run: b => {
    const gk = b.map(x => 0.5 * Math.log(x.high / x.low) ** 2 - (2 * Math.LN2 - 1) * Math.log(x.close / x.open) ** 2);
    return [{ v: annual(gk, w => Math.sqrt(Math.max(0, mean(w)))), color: PURPLE }];
  } },
  klinger: { name: 'Biến động giá Klinger', pane: true, run: b => {
    const tp = typical(b), signed = b.map((x, i) => (i && tp[i] >= tp[i - 1] ? x.volume : -x.volume));
    const k = sub(ema(signed, 34), ema(signed, 55));
    return [{ v: k, color: BLUE }, { v: expo(k, 13), color: GREEN }];
  } },
  smi: { name: 'Chỉ báo / Dao động SMI Ergodic', pane: true, run: b => { const s = smi(b), sig = expo(s, 5); return [{ v: sub(s, sig), bar: true }, { v: s, color: BLUE }, { v: sig, color: ORANGE }]; } },
  bbw: { name: 'Chỉ báo Bollinger Bands Width', pane: true, run: b => [{ v: div(roll(C(b), 20, stdev), sma(C(b), 20), 4), color: BLUE }] },
  percentb: { name: 'Bollinger %B', pane: true, run: b => [{ v: zip(sub(C(b), bollinger(C(b), -2)), sub(bollinger(C(b), 2), bollinger(C(b), -2)), (n, d) => (d ? n / d : 0.5)), color: BLUE }] },
  uo: { name: 'Chỉ báo Dao động cuối cùng UO', pane: true, run: b => {
    const low = b.map((x, i) => Math.min(x.low, b[i - 1]?.close ?? x.low));
    const bp = b.map((x, i) => x.close - low[i]), tr = trueRange(b);
    const avg = (n: number) => div(sum(bp, n), sum(tr, n));
    const a = avg(7), c = avg(14), d = avg(28);
    return [{ v: d.map((z, i) => (z == null ? null : (4 * a[i]! + 2 * c[i]! + z) / 7 * 100)), color: RED }];
  } },
  cci: { name: 'CCI (chỉ số kênh hàng hoá)', pane: true, run: b => [{ v: roll(typical(b), 20, w => { const m = mean(w), d = mean(w.map(x => Math.abs(x - m))); return d ? (w[w.length - 1] - m) / (0.015 * d) : 0; }), color: BLUE }] },
  willr: { name: 'Williams %R', pane: true, run: b => [{ v: zip(sub(highest(H(b), 14), C(b)), sub(highest(H(b), 14), lowest(L(b), 14)), (n, d) => (d ? -100 * n / d : -50)), color: PURPLE }] },
  mfi: { name: 'MFI (chỉ số dòng tiền)', pane: true, run: b => {
    const tp = typical(b);
    const side = (s: number) => sum(b.map((x, i) => (i && Math.sign(tp[i] - tp[i - 1]) === s ? tp[i] * x.volume : 0)), 14);
    return [{ v: zip(side(1), side(-1), (p, n) => (p + n ? 100 * p / (p + n) : 50)), color: PURPLE }];
  } },
  roc: { name: 'ROC (tốc độ thay đổi)', pane: true, run: b => [{ v: C(b).map((x, i, a) => (i < 9 ? null : (x / a[i - 9] - 1) * 100)), color: BLUE }] },
  mom: { name: 'Momentum', pane: true, run: b => [{ v: change(C(b), 10).map((x, i) => (i < 10 ? null : x)), color: BLUE }] },
  cmo: { name: 'Chande Momentum Oscillator', pane: true, run: b => { const d = change(C(b)); return [{ v: div(sum(d, 9), sum(d.map(Math.abs), 9), 100), color: BLUE }]; } },
  ppo: { name: 'PPO (dao động giá %)', pane: true, run: b => [{ v: div(sub(ema(C(b), 12), ema(C(b), 26)), ema(C(b), 26), 100), color: BLUE }] },
  trix: { name: 'TRIX', pane: true, run: b => { const t = ema(ema(ema(C(b).map(Math.log), 18), 18), 18); return [{ v: change(t).map(x => x * 10000), color: RED }]; } },
  dpo: { name: 'DPO (dao động khử xu hướng)', pane: true, run: b => [{ v: sub(C(b), shift(sma(C(b), 21), 11)), color: GREEN }] },
  obv: { name: 'OBV', pane: true, run: b => [{ v: obv(b), color: '#2dd4bf' }] },
  pvt: { name: 'Price Volume Trend', pane: true, run: b => [{ v: cumulate(b.map((x, i) => (i ? (x.close / b[i - 1].close - 1) * x.volume : 0))), color: BLUE }] },
  force: { name: 'Elder Force Index', pane: true, run: b => [{ v: ema(change(C(b)).map((x, i) => x * b[i].volume), 13), color: RED }] },
  chop: { name: 'Choppiness Index', pane: true, run: b => [{ v: zip(sum(trueRange(b), 14), sub(highest(H(b), 14), lowest(L(b), 14)), (s, r) => (r ? 100 * Math.log10(s / r) / Math.log10(14) : 0)), color: BLUE }] },
};

export const SOURCES = { close: 'Đóng cửa', open: 'Mở cửa', high: 'Cao nhất', low: 'Thấp nhất', hl2: '(Cao + Thấp) / 2', hlc3: '(C + T + Đ) / 3', ohlc4: '(M + C + T + Đ) / 4' };
export type Source = keyof typeof SOURCES;
export const series = (b: Bar[], s: Source = 'close') =>
  b.map(x => (s === 'hl2' ? (x.high + x.low) / 2 : s === 'hlc3' ? (x.high + x.low + x.close) / 3 : s === 'ohlc4' ? (x.open + x.high + x.low + x.close) / 4 : x[s]));

/** [tên, mặc định, bước]; không ghi bước nghĩa là số nguyên. */
type Param = [label: string, value: number, step?: number];
export type Tune = {
  short?: string;
  params: Param[];
  lines: string[];       // tên từng đường, theo đúng thứ tự vẽ
  source?: boolean;      // cho chọn nguồn giá
  levels?: number[];     // mức tham chiếu trên khung phụ
  run: (bars: Bar[], p: number[], v: number[]) => Plot[];
};

const len = (n: number, label = 'Số phiên'): Param => [label, n];
const one = (v: Values, color: string): Plot[] => [{ v, color }];
const average = (short: string, n: number, color: string, f: (v: number[], n: number) => Values): Tune =>
  ({ short, source: true, params: [len(n)], lines: [short], run: (_, [k], v) => one(f(v, k), color) });
const band = ['Dải trên', 'Đường giữa', 'Dải dưới'];
const annualized = (color: string, input: (b: Bar[]) => number[], f: (w: number[]) => number): Tune =>
  ({ params: [len(20)], lines: ['Độ biến động'], run: (b, [n]) => one(annual(input(b), f, n), color) });

export const TUNES: Record<string, Tune> = {
  ma10: average('MA', 10, '#22d3ee', sma), ma20: average('MA', 20, ORANGE, sma), ma50: average('MA', 50, BLUE, sma),
  ma100: average('MA', 100, PURPLE, sma), ma200: average('MA', 200, '#f472b6', sma),
  ema9: average('EMA', 9, '#a3e635', ema), ema21: average('EMA', 21, '#fb923c', ema),
  ema50: average('EMA', 50, '#60a5fa', ema), ema200: average('EMA', 200, '#e879f9', ema),
  wma: average('WMA', 20, '#fde047', wma),
  hma: average('HMA', 20, '#4ade80', (v, n) => {
    const half = wma(v, Math.max(1, Math.floor(n / 2))), full = wma(v, n);
    return after(zip(half, full, (a, b) => 2 * a - b), x => wma(x, Math.max(1, Math.floor(Math.sqrt(n)))));
  }),
  vwma: { short: 'VWMA', source: true, params: [len(20)], lines: ['VWMA'], run: (b, [n], v) => one(div(sum(v.map((x, i) => x * b[i].volume), n), sum(V(b), n)), '#5eead4') },
  dema: average('DEMA', 20, '#fca5a5', (v, n) => { const a = ema(v, n); return zip(a, ema(a, n), (x, y) => 2 * x - y); }),
  tema: average('TEMA', 20, '#fdba74', (v, n) => { const a = ema(v, n), c = ema(a, n), d = ema(c, n); return a.map((x, i) => 3 * x - 3 * c[i] + d[i]); }),
  vwap: { short: 'VWAP', params: [len(20)], lines: ['VWAP'], run: (b, [n]) => one(vwap(b, n), '#2dd4bf') },

  bb: { short: 'BB', source: true, params: [len(20), ['Độ lệch chuẩn', 2, 0.1]], lines: band, run: (_, [n, k], v) => bands(sma(v, n), roll(v, n, stdev), k) },
  keltner: { short: 'KC', source: true, params: [len(20), len(10, 'Số phiên ATR'), ['Hệ số', 2, 0.1]], lines: band, run: (b, [n, a, k], v) => bands(ema(v, n), atr(b, a), k) },
  donchian: { short: 'DC', params: [len(20)], lines: band, run: (b, [n]) => channel(b, n) },
  hl52: { params: [len(250)], lines: ['Cao nhất', 'Đường giữa', 'Thấp nhất'], run: (b, [n]) => channel(b, Math.min(n, b.length)) },
  envelope: { short: 'ENV', source: true, params: [len(20), ['Phần trăm', 2.5, 0.1]], lines: band, run: (_, [n, pct], v) => { const m = sma(v, n); return bands(m, m.map(x => (x == null ? null : x * pct / 100)), 1); } },
  ichimoku: {
    short: 'Ichimoku', params: [len(9, 'Chuyển đổi (Tenkan)'), len(26, 'Cơ sở (Kijun)'), len(52, 'Span B'), len(26, 'Độ dịch chuyển')],
    lines: ['Tenkan-sen', 'Kijun-sen', 'Senkou Span A', 'Senkou Span B', 'Chikou Span'],
    run: (b, [t, k, s, d]) => {
      const mid = (n: number) => zip(highest(H(b), n), lowest(L(b), n), (x, y) => (x + y) / 2);
      const tenkan = mid(t), kijun = mid(k);
      return [{ v: tenkan, color: BLUE }, { v: kijun, color: RED }, { v: shift(zip(tenkan, kijun, (x, y) => (x + y) / 2), d), color: GREEN }, { v: shift(mid(s), d), color: ORANGE }, { v: C(b).map((_, i) => b[i + d]?.close ?? null), color: PURPLE }];
    },
  },
  psar: { short: 'SAR', params: [['Bước tăng', 0.02, 0.01], ['Tối đa', 0.2, 0.01]], lines: ['SAR'], run: (b, [a, m]) => [{ v: parabolic(b, a, m), color: BLUE, dots: true }] },
  supertrend: { params: [len(10, 'Số phiên ATR'), ['Hệ số', 3, 0.1]], lines: ['Xu hướng tăng', 'Xu hướng giảm'], run: (b, [n, k]) => superTrend(b, n, k) },
  kroll: { short: 'Chande Kroll', params: [len(10, 'Số phiên ATR'), ['Hệ số', 1, 0.1], len(9, 'Số phiên chốt')], lines: ['Stop bán', 'Stop mua'], run: (b, [n, k, q]) => {
    const a = atr(b, n);
    const hi = zip(highest(H(b), n), a, (h, r) => h - k * r), lo = zip(lowest(L(b), n), a, (l, r) => l + k * r);
    return [{ v: after(hi, x => highest(x, q)), color: ORANGE }, { v: after(lo, x => lowest(x, q)), color: BLUE }];
  } },

  rsi: { short: 'RSI', source: true, params: [len(14)], lines: ['RSI'], levels: [70, 30], run: (_, [n], v) => one(rsi(v, n), PURPLE) },
  stochrsi: { short: 'Stoch RSI', source: true, params: [len(14, 'Số phiên RSI'), len(14, 'Số phiên Stoch'), len(3, 'Làm mượt %K'), len(3, 'Làm mượt %D')], lines: ['%K', '%D'], levels: [80, 20], run: (_, [n, m, a, c], v) => {
    const k = smooth(after(rsi(v, n), x => zip(sub(x, lowest(x, m)), sub(highest(x, m), lowest(x, m)), (p, d) => (d ? p / d * 100 : 50))), a);
    return [{ v: k, color: BLUE }, { v: smooth(k, c), color: ORANGE }];
  } },
  macd: { short: 'MACD', source: true, params: [len(12, 'Nhanh'), len(26, 'Chậm'), len(9, 'Tín hiệu')], lines: ['Histogram', 'MACD', 'Tín hiệu'], run: (_, [f, s, g], v) => {
    const m = sub(ema(v, f), ema(v, s)), signal = expo(m, g);
    return [{ v: sub(m, signal), bar: true }, { v: m, color: BLUE }, { v: signal, color: ORANGE }];
  } },
  stoch: { short: 'Stoch', params: [len(14, '%K'), len(3, '%D')], lines: ['%K', '%D'], levels: [80, 20], run: (b, [n, d]) => { const k = stochastic(b, n); return [{ v: k, color: BLUE }, { v: smooth(k, d), color: ORANGE }]; } },
  adx: { short: 'ADX', params: [len(14)], lines: ['ADX', '+DI', '-DI'], run: (b, [n]) => directional(b, n) },
  dmi: { short: 'DMI', params: [len(14)], lines: ['+DI', '-DI'], run: (b, [n]) => directional(b, n).slice(1) },
  aroon: { params: [len(14)], lines: ['Aroon Up', 'Aroon Down'], run: (b, [n]) => {
    const since = (v: number[], pick: (...x: number[]) => number) => roll(v, n + 1, w => (w.lastIndexOf(pick(...w)) / n) * 100);
    return [{ v: since(H(b), Math.max), color: ORANGE }, { v: since(L(b), Math.min), color: BLUE }];
  } },
  ao: { short: 'AO', params: [len(5, 'Nhanh'), len(34, 'Chậm')], lines: ['Histogram'], run: (b, [f, s]) => oscillator(sub(sma(median(b), f), sma(median(b), s))) },
  ac: { short: 'AC', params: [len(5, 'Nhanh'), len(34, 'Chậm'), len(5, 'Làm mượt')], lines: ['Histogram'], run: (b, [f, s, g]) => { const a = sub(sma(median(b), f), sma(median(b), s)); return oscillator(sub(a, smooth(a, g))); } },
  atr: { short: 'ATR', params: [len(14)], lines: ['ATR'], run: (b, [n]) => one(atr(b, n), RED) },
  chaikinvol: { params: [len(10, 'Số phiên EMA'), len(10, 'Số phiên so sánh')], lines: ['Biến động'], run: (b, [n, m]) => { const e = ema(b.map(x => x.high - x.low), n); return one(e.map((x, i) => (i < m || !e[i - m] ? null : (x / e[i - m] - 1) * 100)), BLUE); } },
  cmf: { short: 'CMF', params: [len(20)], lines: ['CMF'], run: (b, [n]) => one(div(sum(flow(b), n), sum(V(b), n)), GREEN) },
  chaikinosc: { params: [len(3, 'Nhanh'), len(10, 'Chậm')], lines: ['Dao động'], run: (b, [f, s]) => { const a = cumulate(flow(b)); return one(sub(ema(a, f), ema(a, s)), BLUE); } },
  volcc: annualized(BLUE, logReturns, stdev),
  volzero: annualized(ORANGE, logReturns, w => Math.sqrt(mean(w.map(x => x * x)))),
  volohlc: annualized(PURPLE, b => b.map(x => 0.5 * Math.log(x.high / x.low) ** 2 - (2 * Math.LN2 - 1) * Math.log(x.close / x.open) ** 2), w => Math.sqrt(Math.max(0, mean(w)))),
  klinger: { params: [len(34, 'Nhanh'), len(55, 'Chậm'), len(13, 'Tín hiệu')], lines: ['Klinger', 'Tín hiệu'], run: (b, [f, s, g]) => {
    const tp = typical(b), signed = b.map((x, i) => (i && tp[i] >= tp[i - 1] ? x.volume : -x.volume));
    const k = sub(ema(signed, f), ema(signed, s));
    return [{ v: k, color: BLUE }, { v: expo(k, g), color: GREEN }];
  } },
  smi: { short: 'SMI', params: [len(20, 'Dài'), len(5, 'Ngắn'), len(5, 'Tín hiệu')], lines: ['Histogram', 'SMI', 'Tín hiệu'], run: (b, [l, sh, g]) => { const s = smi(b, l, sh), sig = expo(s, g); return [{ v: sub(s, sig), bar: true }, { v: s, color: BLUE }, { v: sig, color: ORANGE }]; } },
  bbw: { short: 'BBW', source: true, params: [len(20), ['Độ lệch chuẩn', 2, 0.1]], lines: ['Độ rộng'], run: (_, [n, k], v) => one(div(roll(v, n, stdev), sma(v, n), 2 * k), BLUE) },
  percentb: { short: '%B', source: true, params: [len(20), ['Độ lệch chuẩn', 2, 0.1]], lines: ['%B'], levels: [1, 0], run: (_, [n, k], v) => {
    const at = (m: number) => roll(v, n, w => mean(w) + m * stdev(w));
    return one(zip(sub(v, at(-k)), sub(at(k), at(-k)), (p, d) => (d ? p / d : 0.5)), BLUE);
  } },
  uo: { short: 'UO', params: [len(7, 'Ngắn'), len(14, 'Vừa'), len(28, 'Dài')], lines: ['UO'], levels: [70, 30], run: (b, [x1, x2, x3]) => {
    const low = b.map((x, i) => Math.min(x.low, b[i - 1]?.close ?? x.low));
    const bp = b.map((x, i) => x.close - low[i]), tr = trueRange(b);
    const avg = (n: number) => div(sum(bp, n), sum(tr, n));
    const a = avg(x1), c = avg(x2), d = avg(x3);
    return one(d.map((z, i) => (z == null || a[i] == null || c[i] == null ? null : (4 * a[i]! + 2 * c[i]! + z) / 7 * 100)), RED);
  } },
  cci: { short: 'CCI', params: [len(20)], lines: ['CCI'], levels: [100, -100], run: (b, [n]) => one(roll(typical(b), n, w => { const m = mean(w), d = mean(w.map(x => Math.abs(x - m))); return d ? (w[w.length - 1] - m) / (0.015 * d) : 0; }), BLUE) },
  willr: { short: '%R', params: [len(14)], lines: ['%R'], levels: [-20, -80], run: (b, [n]) => one(zip(sub(highest(H(b), n), C(b)), sub(highest(H(b), n), lowest(L(b), n)), (p, d) => (d ? -100 * p / d : -50)), PURPLE) },
  mfi: { short: 'MFI', params: [len(14)], lines: ['MFI'], levels: [80, 20], run: (b, [n]) => {
    const tp = typical(b);
    const side = (s: number) => sum(b.map((x, i) => (i && Math.sign(tp[i] - tp[i - 1]) === s ? tp[i] * x.volume : 0)), n);
    return one(zip(side(1), side(-1), (p, m) => (p + m ? 100 * p / (p + m) : 50)), PURPLE);
  } },
  roc: { short: 'ROC', source: true, params: [len(9)], lines: ['ROC'], run: (_, [n], v) => one(v.map((x, i) => (i < n ? null : (x / v[i - n] - 1) * 100)), BLUE) },
  mom: { short: 'MOM', source: true, params: [len(10)], lines: ['Momentum'], run: (_, [n], v) => one(change(v, n).map((x, i) => (i < n ? null : x)), BLUE) },
  cmo: { short: 'CMO', source: true, params: [len(9)], lines: ['CMO'], run: (_, [n], v) => { const d = change(v); return one(div(sum(d, n), sum(d.map(Math.abs), n), 100), BLUE); } },
  ppo: { short: 'PPO', source: true, params: [len(12, 'Nhanh'), len(26, 'Chậm')], lines: ['PPO'], run: (_, [f, s], v) => one(div(sub(ema(v, f), ema(v, s)), ema(v, s), 100), BLUE) },
  trix: { short: 'TRIX', source: true, params: [len(18)], lines: ['TRIX'], run: (_, [n], v) => { const t = ema(ema(ema(v.map(Math.log), n), n), n); return one(change(t).map(x => x * 10000), RED); } },
  dpo: { short: 'DPO', source: true, params: [len(21)], lines: ['DPO'], run: (_, [n], v) => one(sub(v, shift(sma(v, n), Math.floor(n / 2) + 1)), GREEN) },
  force: { short: 'EFI', params: [len(13)], lines: ['EFI'], run: (b, [n]) => one(ema(change(C(b)).map((x, i) => x * b[i].volume), n), RED) },
  chop: { short: 'CHOP', params: [len(14)], lines: ['CHOP'], run: (b, [n]) => one(zip(sum(trueRange(b), n), sub(highest(H(b), n), lowest(L(b), n)), (s, r) => (r && n > 1 ? 100 * Math.log10(s / r) / Math.log10(n) : 0)), BLUE) },
  obv: { params: [], lines: ['OBV'], run: b => one(obv(b), '#2dd4bf') },
  pvt: { params: [], lines: ['PVT'], run: b => STUDIES.pvt.run(b) },
  adl: { params: [], lines: ['A/D'], run: b => STUDIES.adl.run(b) },
};

// ---- Chỉ báo bổ sung ----
const line = (name: string, f: (b: Bar[]) => Values, pane = false, color = BLUE): Study => ({ name, pane, run: b => [{ v: f(b), color }] });
const multi = (name: string, f: (c: number[], b: Bar[]) => Values[], pane = false): Study =>
  ({ name, pane, run: b => f(C(b), b).map((v, i) => ({ v, color: [BLUE, ORANGE, PURPLE, GREEN][i % 4] })) });
const linreg = (v: number[], n: number) => roll(v, n, w => {
  const mx = (n - 1) / 2, my = mean(w);
  const k = w.reduce((s, y, i) => s + (i - mx) * (y - my), 0) / w.reduce((s, _, i) => s + (i - mx) ** 2, 0);
  return my + k * mx;
});
const smma = (v: number[], n: number) => rma(v, n);
const roc = (v: number[], n: number) => v.map((x, i) => (i < n ? 0 : (x / v[i - n] - 1) * 100));
const total = (v: number[], n: number) => sum(v, n);
const vortex = (b: Bar[], up: boolean) => div(total(b.map((x, i) => (i ? Math.abs(up ? x.high - b[i - 1].low : x.low - b[i - 1].high) : 0)), 14), total(trueRange(b), 14));
const fractal = (v: number[], f: (...a: number[]) => number): Values => v.map((x, i) => (i > 1 && i < v.length - 2 && f(...v.slice(i - 2, i + 3)) === x ? x : null));

Object.assign(STUDIES, {
  maema: multi('MA with EMA Cross - MA và EMA giao cắt', c => [sma(c, 9), ema(c, 9)]),
  ma2: multi('Moving Average Double - Cặp đường trung bình', c => [sma(c, 10), sma(c, 30)]),
  ma3: multi('Moving Average Triple - Bộ ba đường trung bình', c => [sma(c, 5), sma(c, 10), sma(c, 20)]),
  machan: multi('Moving Average Channel - Kênh trung bình trượt', (_, b) => [sma(H(b), 20), sma(L(b), 20)]),
  mtfma: multi('MA đa khung (tuần ≈ 50, tháng ≈ 200 phiên)', c => [sma(c, 50), sma(c, 200)]),
  smma: line('Smoothed Moving Average', b => smma(C(b), 14)),
  lsma: line('Least Squares Moving Average', b => linreg(C(b), 25)),
  alma: line('Arnaud Legoux Moving Average', b => roll(C(b), 9, w => { const g = w.map((_, i) => Math.exp(-((i - 6.8) ** 2) / 4.5)); return w.reduce((s, x, i) => s + x * g[i], 0) / g.reduce((s, x) => s + x, 0); })),
  mcginley: line('McGinley Dynamic - Năng động McGinley', b => C(b).reduce<number[]>((o, x, i) => { const p = o[i - 1] ?? x; o.push(p + (x - p) / (14 * (x / p) ** 4)); return o; }, [])),
  alligator: multi('Williams Alligator - Cá sấu', (_, b) => [shift(smma(median(b), 13), 8), shift(smma(median(b), 8), 5), shift(smma(median(b), 5), 3)]),
  fractal: { name: 'Williams Fractal', run: (b: Bar[]) => [{ v: fractal(H(b), Math.max), color: GREEN, dots: true }, { v: fractal(L(b), Math.min), color: RED, dots: true }] },
  pivot: multi('Pivot Points (P, R1, S1 theo phiên trước)', (_, b) => { const p = shift(typical(b), 1); return [p, zip(p, shift(L(b), 1), (x, l) => 2 * x - l), zip(p, shift(H(b), 1), (x, h) => 2 * x - h)]; }),
  median: line('Median Price (H+L)/2 - Giá trung vị', median),
  typical: line('Typical Price - Giá điển hình', typical),
  avgprice: line('Average Price - Giá trung bình', b => series(b, 'ohlc4')),
  linreg: line('Linear Regression Curve - Hồi quy tuyến tính', b => linreg(C(b), 50)),
  majority: line('Majority Rule - Nguyên tắc đa số (%)', b => smooth(change(C(b)).map(d => (d > 0 ? 100 : 0)), 14), true),
  mass: line('Mass Index - Chỉ số khối', b => { const r = ema(b.map(x => x.high - x.low), 9); return sum(div(r, ema(r, 9)), 25); }, true),
  netvol: { name: 'Net Volume - Khối lượng ròng', pane: true, run: (b: Bar[]) => oscillator(change(C(b)).map((d, i) => Math.sign(d) * b[i].volume)) },
  stddev: line('Standard Deviation - Độ lệch chuẩn', b => roll(C(b), 20, stdev), true),
  tsi: multi('True Strength Index', (_, b) => { const t = smi(b, 25, 13).map(x => (x == null ? 0 : x * 100)); return [t, ema(t, 13)]; }, true),
  kst: multi('Know Sure Thing', c => { const parts = [[10, 10], [15, 10], [20, 10], [30, 15]].map(([r, s]) => smooth(roc(c, r), s)); const k = parts.reduce((a, p, i) => zip(a, p, (x, y) => x + y * (i + 1)), c.map(() => 0) as Values); return [k, smooth(k, 9)]; }, true),
  coppock: line('Coppock Curve', b => wma(roc(C(b), 14).map((x, i) => x + roc(C(b), 11)[i]), 10), true),
  vortex: multi('Vortex Indicator', (_, b) => [vortex(b, true), vortex(b, false)], true),
  fisher: multi('Fisher Transform', (_, b) => { const m = median(b), hi = highest(m, 9), lo = lowest(m, 9); let v = 0, f = 0; const out = m.map((x, i) => { const h = hi[i], l = lo[i]; if (h == null || l == null) return null; v = Math.max(-0.999, Math.min(0.999, 0.66 * ((x - l) / (h - l || 1) - 0.5) + 0.67 * v)); f = 0.5 * Math.log((1 + v) / (1 - v)) + 0.5 * f; return f; }); return [out, shift(out, 1)]; }, true),
  bop: line('Balance of Power', b => smooth(b.map(x => (x.close - x.open) / (x.high - x.low || 1)), 14), true),
  eom: line('Ease of Movement', b => smooth(change(median(b)).map((d, i) => d * (b[i].high - b[i].low) / (b[i].volume || 1) * 1e6), 14), true),
  elderray: multi('Elder Ray (Bull / Bear Power)', (c, b) => { const e = ema(c, 13); return [sub(H(b), e), sub(L(b), e)]; }, true),
  rvi: multi('Relative Vigor Index', (_, b) => { const v = div(sum(b.map(x => x.close - x.open), 10), sum(b.map(x => x.high - x.low), 10)); return [v, smooth(v, 4)]; }, true),
});
