type Tick = { price: number; side: 'M' | 'B' | '' };

/**
 * Lệnh nguồn không gắn mua/bán chủ động (ATO, ATC...) được ước tính theo giá:
 * cao hơn lệnh trước là mua, thấp hơn là bán, bằng nhau thì theo lệnh trước. Lệnh đầu so với giá tham chiếu.
 */
export function fillSides<T extends Tick>(ticks: T[], ref: number): T[] {
  let last = ref, side: 'M' | 'B' = 'M';
  return ticks.map(t => {
    side = t.side || (last && t.price !== last ? (t.price > last ? 'M' : 'B') : side);
    last = t.price;
    return { ...t, side };
  });
}
