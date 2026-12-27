export const tone = (n: number) => (n > 0 ? "#19c964" : n < 0 ? "#f0384a" : "#e8c20c");

type Rect = { x: number; y: number; w: number; h: number };

/** Treemap chia đôi theo giá trị, đơn vị %. */
export function layout<T extends { value: number }>(items: T[], r: Rect): (Rect & { s: T })[] {
  if (items.length <= 1) return items.map((s) => ({ ...r, s }));
  const total = items.reduce((sum, s) => sum + s.value, 0);
  let i = 1, acc = items[0].value;
  while (i < items.length - 1 && acc < total / 2) acc += items[i++].value;
  const k = acc / total, wide = r.w >= r.h;
  const a = wide ? { ...r, w: r.w * k } : { ...r, h: r.h * k };
  const b = wide ? { ...r, x: r.x + a.w, w: r.w - a.w } : { ...r, y: r.y + a.h, h: r.h - a.h };
  return [...layout(items.slice(0, i), a), ...layout(items.slice(i), b)];
}
