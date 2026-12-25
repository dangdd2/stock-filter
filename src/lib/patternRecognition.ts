// Tìm đỉnh / đáy cục bộ, dùng cho biểu đồ thiết lập và bộ lọc cơ hội.
export interface Pivot {
  index: number;
  price: number;
  type: 'high' | 'low';
}

export function findPivots(
  highs: number[],
  lows: number[],
  lookback = 5,
): Pivot[] {
  const pivots: Pivot[] = [];
  const n = Math.min(highs.length, lows.length);
  // Minimum lookback 4 to reduce noise
  const lb = Math.max(4, lookback);

  for (let i = lb; i < n - lb; i++) {
    let isHigh = true;
    for (let j = i - lb; j <= i + lb; j++) {
      if (j !== i && highs[j] >= highs[i]) { isHigh = false; break; }
    }
    if (isHigh) pivots.push({ index: i, price: highs[i], type: 'high' });

    let isLow = true;
    for (let j = i - lb; j <= i + lb; j++) {
      if (j !== i && lows[j] <= lows[i]) { isLow = false; break; }
    }
    if (isLow) pivots.push({ index: i, price: lows[i], type: 'low' });
  }

  return pivots.sort((a, b) => a.index - b.index);
}
