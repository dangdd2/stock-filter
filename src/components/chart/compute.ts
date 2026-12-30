import { STUDIES, TUNES, series, sma, ema, wma, type Bar, type Plot, type Values } from './indicators';
import type { IndConfig } from './IndicatorLegend';

export const SMOOTHS = { sma, ema, wma };
export type Smooth = keyof typeof SMOOTHS;
export type Line = Plot & { name: string; i: number; off?: boolean };

const smoothed = (v: Values, c: IndConfig): Values => {
  const start = v.findIndex(x => x != null);
  if (start < 0) return v;
  const out = SMOOTHS[c.smooth ?? 'sma'](v.slice(start).map(x => x ?? 0), c.smoothLen ?? 9);
  return [...v.slice(0, start), ...out];
};

/** Mọi đường của một chỉ báo theo cấu hình. `i` là chỉ số để lưu định dạng. */
export function linesOf(id: string, bars: Bar[], c: IndConfig = {}): Line[] {
  if (id === 'vol') {
    const v = bars.map(b => b.volume), ma = sma(v, c.maLen ?? 20);
    return [
      { i: 2, name: 'Volume MA', v: ma, color: '#4294f5' },
      ...(c.smoothed ? [{ i: 3, name: 'Smoothed MA', v: smoothed(ma, c), color: '#f59e0b' }] : []),
    ].map(l => ({ ...l, off: c.lines?.[l.i]?.off }));
  }
  const tune = TUNES[id];
  const plots = (tune ? tune.run(bars, tune.params.map(([, v], i) => c.p?.[i] ?? v), series(bars, c.src)) : STUDIES[id]?.run(bars)) ?? [];
  const out = plots.map((p, i) => ({ ...p, i, name: tune?.lines[i] ?? STUDIES[id].name, off: c.lines?.[i]?.off }));
  if (c.smoothed && out.length === 1) out.push({ i: 1, name: 'Smoothed MA', v: smoothed(out[0].v, c), color: '#2962ff', off: c.lines?.[1]?.off });
  return out;
}

/** Biểu đồ chỉ có 1D, 1W, 1M nên chỉ báo hiện khi khung được bật và khoảng chọn có chứa 1. */
export const shownIn = (c: IndConfig | undefined, frame: string) => !c?.noFrames?.includes(frame) && (c?.minPeriod?.[frame] ?? 1) <= 1;

/** Khối lượng của mã khác xếp theo nến của mã chính (gộp đủ cho khung tuần, tháng). */
export function align(main: Bar[], other: Bar[]): Bar[] {
  let j = 0;
  return main.map((b, i) => {
    const end = main[i + 1]?.time ?? Infinity;
    while (j < other.length && other[j].time < b.time) j++;
    let out: Bar = { ...b, open: 0, close: 0, volume: 0 };
    for (; j < other.length && other[j].time < end; j++) {
      const o = other[j];
      out = { ...out, open: out.open || o.open, close: o.close, volume: out.volume + o.volume };
    }
    return out;
  });
}
