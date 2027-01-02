import { RSI, MACD, StochasticRSI, BollingerBands, MFI, OBV } from 'technicalindicators';
import { yahooSymbolCandidates, rememberSymbol } from '@/lib/yahooSymbol';
import YahooFinance from 'yahoo-finance2';
import { tradingBars } from '@/lib/sessions';
import { fetchVietcapBars, fetchVietcapMany, sessionTime, type RawBar } from '@/lib/vietcapChart';
import type { PrevSessionMetrics } from '@/types';

const yf = new YahooFinance({ suppressNotices: ['yahooSurvey'] });

/** Lấy dữ liệu chart 6 tháng từ Yahoo; thử lần lượt các mã (.VN, và .HN cho nhóm HNX chuyển sàn). */
export async function fetchYahooChart(ticker: string, range: '6mo' | '2y' | '5y' | '10y' = '6mo') {
  let lastError: Error = new Error(`No data for ${ticker}`);
  for (const symbol of yahooSymbolCandidates(ticker)) {
    try {
      const res = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${symbol}?interval=1d&range=${range}`,
        { headers: { 'User-Agent': 'Mozilla/5.0' }, cache: 'no-store', signal: AbortSignal.timeout(8_000) });
      if (!res.ok) { lastError = new Error(`Failed to fetch chart for ${ticker}`); continue; }
      const result = (await res.json()).chart?.result?.[0];
      if (!result?.timestamp?.length) { lastError = new Error(`No data for ${ticker}`); continue; }
      rememberSymbol(ticker, symbol);
      return { symbol, result };
    } catch (e) {
      lastError = e instanceof Error ? e : new Error(String(e));
    }
  }
  throw lastError;
}

export interface StockIndicatorResult {
  ticker: string;
  price: number;
  rsi: number | null;
  stochK: number | null;
  stochD: number | null;
  macd: number | null;
  macdSignal: number | null;
  macdHistogram: number | null;
  volume: number;
  timestamp: number;
  // Fundamental data
  pe?: number | null;
  eps?: number | null;
  beta?: number | null;
  marketCap?: number | null;
  bookValue?: number | null;
  // Bollinger Bands (20, 2)
  bbUpper?: number | null;
  bbMiddle?: number | null;
  bbLower?: number | null;
  // Last 7 daily closes for sparkline
  closes7d?: number[];
  closes60d?: number[];
  volumes60d?: number[];
  closes6m?: number[];
  highs6m?: number[];
  lows6m?: number[];
  volumes6m?: number[];
  times6m?: number[];
  // Day change
  change?: number | null;
  changePct?: number | null;
  // Price stats (computed from 6mo history)
  change1w?: number | null;   // % vs 5 sessions ago
  change1m?: number | null;   // % vs ~21 sessions ago
  change3m?: number | null;   // % vs ~63 sessions ago
  change6m?: number | null;   // % vs first session in 6mo data
  high52w?: number | null;    // 6mo high (proxy)
  low52w?: number | null;     // 6mo low (proxy)
  distFromHigh?: number | null; // % below 6mo high
  distFromLow?: number | null;  // % above 6mo low
  consecutiveUp?: number | null;   // consecutive sessions closing up
  consecutiveDown?: number | null; // consecutive sessions closing down
  avgVolume20d?: number | null;    // 20-day avg volume
  relVolume?: number | null;       // today volume / avgVolume20d
  prev?: PrevSessionMetrics;       // chỉ báo tại phiên trước (cho ±Hạng)
  // MFI & OBV
  mfi?: number | null;
  mfiPrev?: number | null;
  obvTrend?: number | null;
  // Crossover / event flags
  macdBullishCross?: boolean;
  macdBearishCross?: boolean;
  macdAboveZero?: boolean;
  bbUpperBreakout?: boolean;
  bbLowerBreakout?: boolean;
  bbUpperReentry?: boolean;
  bbLowerReentry?: boolean;
  rsiBullishCross30?: boolean;
  rsiBearishCross70?: boolean;
  error?: string;
}

type SeriesPoint = { close: number; high: number; low: number; volume: number; time: number };
type SessionMetrics = Omit<StockIndicatorResult, 'ticker' | 'pe' | 'eps' | 'beta' | 'marketCap' | 'bookValue' | 'prev'>;

/** Tính toàn bộ chỉ báo của một chuỗi giá, tại phiên CUỐI của chuỗi đó. */
function computeSessionMetrics(validData: SeriesPoint[]): SessionMetrics {
  const closePrices  = validData.map(d => d.close);
  const highPrices   = validData.map(d => d.high);
  const lowPrices    = validData.map(d => d.low);
  const volumeSeries = validData.map(d => d.volume);
  const lastData = validData[validData.length - 1];

  const rsiValues = RSI.calculate({ values: closePrices, period: 14 });
  const macdValues = MACD.calculate({
    values: closePrices,
    fastPeriod: 12, slowPeriod: 26, signalPeriod: 9,
    SimpleMAOscillator: false, SimpleMASignal: false,
  });
  const stochRsiValues = StochasticRSI.calculate({
    values: closePrices, rsiPeriod: 14, stochasticPeriod: 14, kPeriod: 3, dPeriod: 3,
  });
  const lastStoch = stochRsiValues.length > 0 ? stochRsiValues[stochRsiValues.length - 1] : null;
  const bbValues  = BollingerBands.calculate({ values: closePrices, period: 20, stdDev: 2 });
  const lastBb    = bbValues.length > 0 ? bbValues[bbValues.length - 1] : null;

  // ── MFI (Money Flow Index, period 14) ────────────────────
  const mfiValues = MFI.calculate({
    high: highPrices, low: lowPrices, close: closePrices,
    volume: volumeSeries, period: 14,
  });
  const lastMfi  = mfiValues.length > 0 ? mfiValues[mfiValues.length - 1] : null;
  const prevMfi  = mfiValues.length > 1 ? mfiValues[mfiValues.length - 2] : null;

  // ── OBV (On-Balance Volume) ───────────────────────────────
  const obvValues = OBV.calculate({ close: closePrices, volume: volumeSeries });
  const lastObv  = obvValues.length > 0 ? obvValues[obvValues.length - 1] : null;
  // OBV trend: compare last 5 vs last 10 avg (rising = positive)
  const obvTrend = obvValues.length >= 10
    ? (obvValues.slice(-5).reduce((s,v)=>s+v,0)/5) - (obvValues.slice(-10,-5).reduce((s,v)=>s+v,0)/5)
    : null;

  // ── Previous candle data for crossover detection ──────────
  const prevMacd      = macdValues.length > 1 ? macdValues[macdValues.length - 2] : null;
  const prevBb        = bbValues.length    > 1 ? bbValues[bbValues.length - 2]     : null;
  const prevRsi       = rsiValues.length   > 1 ? rsiValues[rsiValues.length - 2]   : null;
  const lastMacdVal   = macdValues.length  > 0 ? macdValues[macdValues.length - 1] : null;

  // ── Price stats from 6mo history ─────────────────────────
  const last   = closePrices[closePrices.length - 1];
  const pctChg = (base: number | undefined) =>
    base && base > 0 ? ((last - base) / base) * 100 : null;

  const change1w = pctChg(closePrices[closePrices.length - 6]);   // ~5 sessions
  const change1m = pctChg(closePrices[closePrices.length - 22]);  // ~21 sessions
  const change3m = pctChg(closePrices[closePrices.length - 64]);  // ~63 sessions
  const change6m = pctChg(closePrices[0]);

  const high52w = Math.max(...closePrices);
  const low52w  = Math.min(...closePrices);
  const distFromHigh = ((last - high52w) / high52w) * 100; // negative = below high
  const distFromLow  = ((last - low52w)  / low52w)  * 100; // positive = above low

  // Consecutive up/down sessions
  let consecutiveUp = 0;
  let consecutiveDown = 0;
  for (let i = closePrices.length - 1; i > 0; i--) {
    if (closePrices[i] > closePrices[i - 1]) {
      if (consecutiveDown > 0) break;
      consecutiveUp++;
    } else if (closePrices[i] < closePrices[i - 1]) {
      if (consecutiveUp > 0) break;
      consecutiveDown++;
    } else break;
  }

  // 20-day avg volume + relative volume
  const volSeries = validData.map(d => d.volume);
  const avgVolume20d = volSeries.length >= 20
    ? volSeries.slice(-20).reduce((s, v) => s + v, 0) / 20
    : null;
  const relVolume = avgVolume20d && avgVolume20d > 0
    ? lastData.volume / avgVolume20d
    : null;

  return {
    price: lastData.close,
    volume: lastData.volume,
    timestamp: lastData.time,
    rsi: rsiValues.length > 0 ? rsiValues[rsiValues.length - 1] : null,
    stochK: lastStoch ? (lastStoch as { k: number }).k : null,
    stochD: lastStoch ? (lastStoch as { d: number }).d : null,
    macd: macdValues.length > 0 ? macdValues[macdValues.length - 1].MACD || null : null,
    macdSignal: macdValues.length > 0 ? macdValues[macdValues.length - 1].signal || null : null,
    macdHistogram: macdValues.length > 0 ? macdValues[macdValues.length - 1].histogram || null : null,
    bbUpper: lastBb?.upper ?? null,
    bbMiddle: lastBb?.middle ?? null,
    bbLower: lastBb?.lower ?? null,
    closes7d: closePrices.slice(-7),
    closes60d: closePrices.slice(-60),
    volumes60d: volSeries.slice(-60),
    closes6m: closePrices,
    highs6m: highPrices,
    lows6m:  lowPrices,
    volumes6m: volumeSeries,
    times6m: validData.map(d => d.time),
    change: closePrices.length >= 2 ? closePrices[closePrices.length - 1] - closePrices[closePrices.length - 2] : null,
    changePct: closePrices.length >= 2 ? ((closePrices[closePrices.length - 1] - closePrices[closePrices.length - 2]) / closePrices[closePrices.length - 2]) * 100 : null,
    change1w, change1m, change3m, change6m,
    high52w, low52w, distFromHigh, distFromLow,
    consecutiveUp, consecutiveDown,
    avgVolume20d, relVolume,
    // MFI & OBV
    mfi: lastMfi, mfiPrev: prevMfi, obvTrend,
    // Crossover flags
    macdBullishCross: !!(prevMacd && lastMacdVal &&
      prevMacd.MACD != null && prevMacd.signal != null &&
      lastMacdVal.MACD != null && lastMacdVal.signal != null &&
      prevMacd.MACD <= prevMacd.signal && lastMacdVal.MACD > lastMacdVal.signal),
    macdBearishCross: !!(prevMacd && lastMacdVal &&
      prevMacd.MACD != null && prevMacd.signal != null &&
      lastMacdVal.MACD != null && lastMacdVal.signal != null &&
      prevMacd.MACD >= prevMacd.signal && lastMacdVal.MACD < lastMacdVal.signal),
    macdAboveZero: !!(lastMacdVal?.histogram != null && lastMacdVal.histogram > 0),
    bbUpperBreakout: !!(prevBb && lastBb &&
      closePrices[closePrices.length - 2] <= prevBb.upper &&
      lastData.close > lastBb.upper),
    bbLowerBreakout: !!(prevBb && lastBb &&
      closePrices[closePrices.length - 2] >= prevBb.lower &&
      lastData.close < lastBb.lower),
    bbUpperReentry: !!(prevBb && lastBb &&
      closePrices[closePrices.length - 2] > prevBb.upper &&
      lastData.close <= lastBb.upper),
    bbLowerReentry: !!(prevBb && lastBb &&
      closePrices[closePrices.length - 2] < prevBb.lower &&
      lastData.close >= lastBb.lower),
    rsiBullishCross30: !!(prevRsi != null && rsiValues.length > 0 &&
      prevRsi <= 30 && rsiValues[rsiValues.length - 1] > 30),
    rsiBearishCross70: !!(prevRsi != null && rsiValues.length > 0 &&
      prevRsi >= 70 && rsiValues[rsiValues.length - 1] < 70),
  };
}

/** Chỉ giữ các trường Bảng xếp hạng cần để dựng lại điểm của phiên trước. */
function toPrevSession(m: SessionMetrics): PrevSessionMetrics {
  return {
    timestamp: m.timestamp, price: m.price, rsi: m.rsi, macdHistogram: m.macdHistogram,
    bbUpper: m.bbUpper ?? null, bbLower: m.bbLower ?? null, bbUpperBreakout: !!m.bbUpperBreakout,
    changePct: m.changePct ?? null, change1w: m.change1w ?? null, change1m: m.change1m ?? null,
    change3m: m.change3m ?? null, distFromHigh: m.distFromHigh ?? null,
    avgVolume20d: m.avgVolume20d ?? null, relVolume: m.relVolume ?? null,
    mfi: m.mfi ?? null, obvTrend: m.obvTrend ?? null,
  };
}

/** `vietcapBars`: có thì tính từ nến Vietcap, không thì lấy nến Yahoo. */
export async function fetchStockData(ticker: string, vietcapBars?: RawBar[]): Promise<StockIndicatorResult> {
  try {
    // Fetch chart data (essential)
    const yahoo = vietcapBars ? null : await fetchYahooChart(ticker);
    const symbol = yahoo?.symbol ?? yahooSymbolCandidates(ticker)[0];

    // Fetch fundamental data (optional)
    let pe: number | null = null;
    let eps: number | null = null;
    let beta: number | null = null;
    let marketCap: number | null = null;
    let bookValue: number | null = null;
    try {
      // Yahoo bị chặn thì không được làm treo phần giá đã lấy từ nguồn khác
      const summary = await Promise.race([
        yf.quoteSummary(symbol, { modules: ['defaultKeyStatistics', 'summaryDetail'] }),
        new Promise<never>((_, reject) => setTimeout(() => reject(new Error('timeout')), 5_000).unref()),
      ]);
      pe = summary.summaryDetail?.trailingPE ?? summary.summaryDetail?.forwardPE ?? null;
      eps = summary.defaultKeyStatistics?.trailingEps ?? summary.defaultKeyStatistics?.forwardEps ?? null;
      beta = summary.defaultKeyStatistics?.beta ?? summary.summaryDetail?.beta ?? null;
      marketCap = summary.summaryDetail?.marketCap ?? null;
      bookValue = summary.defaultKeyStatistics?.bookValue ?? null;
    } catch (e) {
      console.warn(`Fundamental data fetch failed for ${ticker}`, e);
    }

    const validData = tradingBars(vietcapBars ?? yahooRows(yahoo!.result));


    if (validData.length < (vietcapBars ? 2 : 30)) {
      throw new Error(`Not enough data for ${ticker}`);
    }

    const metrics = computeSessionMetrics(validData);
    // Phiên trước = cùng công thức trên chuỗi bỏ phiên cuối (dùng cho ±Hạng ở Bảng xếp hạng)
    const prev = validData.length - 1 >= 30
      ? toPrevSession(computeSessionMetrics(validData.slice(0, -1)))
      : undefined;

    return {
      ticker,
      ...metrics,
      prev,
      pe, eps, beta, marketCap, bookValue,
    };
  } catch (error: unknown) {
    return {
      ticker,
      price: 0,
      volume: 0,
      timestamp: 0,
      rsi: null,
      stochK: null,
      stochD: null,
      macd: null,
      macdSignal: null,
      macdHistogram: null,
      bbUpper: null,
      bbMiddle: null,
      bbLower: null,
      pe: null,
      eps: null,
      beta: null,
      marketCap: null,
      bookValue: null,
      error: error instanceof Error ? error.message : 'Unknown error'
    };
  }
}

export async function fetchTickersIndicators(tickers: string[], prefer: ChartSource = 'yahoo'): Promise<StockIndicatorResult[]> {
  const list = tickers.map(t => t.trim().toUpperCase());
  const vietcap = (wanted: string[]) => fetchVietcapMany(wanted, '6mo').catch(e => {
    console.warn('Vietcap lỗi khi tải danh sách', e);
    return new Map<string, RawBar[]>();
  });
  if (prefer === 'vietcap') {
    const bars = await vietcap(list);
    // mã Vietcap không trả về thì lấy từ Yahoo
    return Promise.all(list.map(t => fetchStockData(t, bars.get(t))));
  }
  const first = await Promise.all(list.map(t => fetchStockData(t)));
  const missing = first.filter(r => r.error).map(r => r.ticker);
  if (!missing.length) return first;
  const bars = await vietcap(missing);
  return Promise.all(first.map(r => (bars.has(r.ticker) ? fetchStockData(r.ticker, bars.get(r.ticker)) : r)));
}

export interface StockChartData {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  rsi: number | null;
  stochK: number | null;
  stochD: number | null;
  macd: number | null;
  macdSignal: number | null;
  macdHistogram: number | null;
  bbUpper: number | null;
  bbMiddle: number | null;
  bbLower: number | null;
  mfi: number | null;
  obv: number | null;
}

function yahooRows(result: Awaited<ReturnType<typeof fetchYahooChart>>['result']): RawBar[] {
  const q = result.indicators.quote[0];
  const bars: RawBar[] = [];
  for (const [i, time] of ((result.timestamp || []) as number[]).entries()) {
    const open = q.open?.[i], high = q.high?.[i], low = q.low?.[i], close = q.close?.[i];
    if (high == null || low == null || close == null) continue;
    bars.push({ time, open: open ?? close, high, low, close, volume: q.volume?.[i] ?? 0 });
  }
  return bars;
}

const yahooBars = async (ticker: string, range: '6mo' | '2y' | '5y' | '10y') => yahooRows((await fetchYahooChart(ticker, range)).result);

export type ChartSource = 'vietcap' | 'yahoo';

export async function fetchStockChartData(ticker: string, range: '6mo' | '2y' | '5y' | '10y' = '6mo', prefer: ChartSource = 'yahoo'): Promise<{ data: StockChartData[]; source: ChartSource }> {
  try {
    // Thử nguồn đã chọn trước; bị chặn, mất kết nối hoặc thiếu dữ liệu thì chuyển sang nguồn còn lại
    const order: ChartSource[] = prefer === 'vietcap' ? ['vietcap', 'yahoo'] : ['yahoo', 'vietcap'];
    let source = prefer;
    let validData: RawBar[] = [];
    let lastError: unknown;
    for (const candidate of order) {
      try {
        const bars = candidate === 'vietcap'
          ? await fetchVietcapBars(ticker, range)
          : (await yahooBars(ticker, range)).map(b => ({ ...b, time: sessionTime(b.time) }));
        const usable = tradingBars(bars);
        // Vietcap: mã mới lên sàn (ít phiên) vẫn vẽ được, chỉ báo thiếu dữ liệu để trống
        if (usable.length < (candidate === 'vietcap' ? 2 : 30)) throw new Error(`Not enough data for ${ticker}`);
        validData = usable;
        source = candidate;
        break;
      } catch (e) {
        lastError = e;
        console.warn(`${candidate} lỗi với ${ticker}`, e);
      }
    }
    if (!validData.length) throw lastError;

    const closePrices = validData.map(d => d.close);

    const rsiValues = RSI.calculate({ values: closePrices, period: 14 });
    const macdValues = MACD.calculate({
      values: closePrices,
      fastPeriod: 12,
      slowPeriod: 26,
      signalPeriod: 9,
      SimpleMAOscillator: false,
      SimpleMASignal: false
    });

    const stochRsiValues = StochasticRSI.calculate({
      values: closePrices,
      rsiPeriod: 14,
      stochasticPeriod: 14,
      kPeriod: 3,
      dPeriod: 3,
    });

    const bbValuesChart = BollingerBands.calculate({ values: closePrices, period: 20, stdDev: 2 });

    const highPrices = validData.map(d => d.high);
    const lowPrices = validData.map(d => d.low);
    const volumeSeriesChart = validData.map(d => d.volume);

    const mfiValues = MFI.calculate({
      high: highPrices, low: lowPrices, close: closePrices, volume: volumeSeriesChart, period: 14,
    });
    const obvValues = OBV.calculate({ close: closePrices, volume: volumeSeriesChart });

    const rsiOffset = validData.length - rsiValues.length;
    const macdOffset = validData.length - macdValues.length;
    const stochOffset = validData.length - stochRsiValues.length;
    const bbOffset = validData.length - bbValuesChart.length;
    const mfiOffset = validData.length - mfiValues.length;
    const obvOffset = validData.length - obvValues.length;

    const data = validData.map((d, index) => {
      const rsi = index >= rsiOffset ? rsiValues[index - rsiOffset] : null;
      const macd = index >= macdOffset ? macdValues[index - macdOffset] : null;
      const stoch = index >= stochOffset ? stochRsiValues[index - stochOffset] : null;
      const bb = index >= bbOffset ? bbValuesChart[index - bbOffset] : null;
      const mfi = index >= mfiOffset ? mfiValues[index - mfiOffset] : null;
      const obv = index >= obvOffset ? obvValues[index - obvOffset] : null;

      return {
        time: d.time,
        open: d.open,
        high: d.high,
        low: d.low,
        close: d.close,
        volume: d.volume,
        rsi: rsi,
        stochK: stoch ? (stoch as { k: number }).k : null,
        stochD: stoch ? (stoch as { d: number }).d : null,
        macd: macd?.MACD ?? null,
        macdSignal: macd?.signal ?? null,
        macdHistogram: macd?.histogram ?? null,
        bbUpper: bb?.upper ?? null,
        bbMiddle: bb?.middle ?? null,
        bbLower: bb?.lower ?? null,
        mfi: mfi ?? null,
        obv: obv ?? null,
      };
    });
    return { data, source };
  } catch (error: unknown) {
    throw error instanceof Error ? error : new Error('Unknown error');
  }
}
