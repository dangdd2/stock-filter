export type Bar = { time: number; open: number; high: number; low: number; close: number; volume: number };
export type Frame = 'D' | 'W' | 'M';
export type Values = (number | null)[];

/** Gộp nến ngày thành nến tuần (bắt đầu thứ Hai) hoặc tháng. */
export function group(bars: Bar[], frame: Frame) {
  if (frame === 'D') return bars;
  const out = new Map<string, Bar>();
  for (const b of bars) {
    const d = new Date(b.time * 1000);
    const key = frame === 'M' ? `${d.getUTCFullYear()}-${d.getUTCMonth()}` : String(Math.floor((b.time / 86400 + 3) / 7));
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
