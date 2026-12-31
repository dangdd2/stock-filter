"use client";

import { useState, useCallback, useEffect, useRef } from 'react';
import React from 'react';
import { type StockIndicatorResult, type Watchlist, MASTER_ID } from '@/types';
import { loadSignalHistory, saveSignalHistory, addNewSignals, fillSignalPrices, type SignalLog, type SignalInput } from '@/lib/signalHistory';
import { loadAlerts, saveAlerts, detectAlerts, type SmartAlert } from '@/lib/smartAlerts';
import { fetchStocksChunked } from '@/lib/fetchStocks';
import { useFeed } from '@/lib/feed';

export function useStockData(
  activeWatchlist: Watchlist | undefined,
  activeWatchlistId: string,
  masterWatchlist: Watchlist | undefined,
  preventFetch: React.MutableRefObject<boolean>,
) {
  const feed = useFeed(); // đổi nguồn thì tải lại
  const [data,          setData]          = useState<StockIndicatorResult[]>([]);
  const [loading,       setLoading]       = useState(false);
  const [error,         setError]         = useState<string | null>(null);
  const [masterData,    setMasterData]    = useState<StockIndicatorResult[]>([]);
  const [masterLoading, setMasterLoading] = useState(false);
  const [lastUpdated,   setLastUpdated]   = useState<Date | null>(null);
  const [masterUpdated, setMasterUpdated] = useState<Date | null>(null); // lần tải gần nhất của dữ liệu cả rổ
  const [dataWatchlistId, setDataWatchlistId] = useState<string | null>(null); // `data` đang thuộc watchlist nào
  const [signalHistory, setSignalHistory] = useState<SignalLog[]>([]);
  const [smartAlerts,   setSmartAlerts]   = useState<SmartAlert[]>([]);
  // Keep a ref to always have latest masterData prices for fillSignalPrices
  const masterPriceMapRef = React.useRef<Map<string, number>>(new Map());

  useEffect(() => {
    setSignalHistory(loadSignalHistory());
    setSmartAlerts(loadAlerts());
  }, []);

  // Update master price map whenever masterData changes
  useEffect(() => {
    const entries: [string, number][] = masterData
      .filter(d => !d.error && d.price > 0)
      .map(d => [d.ticker, d.price]);
    masterPriceMapRef.current = new Map(entries);
  }, [masterData]);

  const run = React.useRef(0); // bỏ kết quả của lượt tải cũ khi đã đổi watchlist / nguồn
  const fetchData = useCallback(async () => {
    const id = ++run.current;
    if (!activeWatchlist || activeWatchlist.tickers.length === 0) { setData([]); return; }
    setLoading(true); setError(null);
    try {
      const { data: json, total, failed, firstError } = await fetchStocksChunked(activeWatchlist.tickers, {
        onProgress: soFar => { if (id === run.current) setData(soFar); }, // hiện dần, không chờ đủ cả danh sách
      });
      if (id !== run.current) return;
      if (total > 0 && failed === total) {
        throw new Error(`Không tải được dữ liệu (${firstError ?? 'lỗi không xác định'}). Bấm Refresh để thử lại.`);
      }
      setData(json);
      const stamp = new Date();
      setLastUpdated(stamp);
      setDataWatchlistId(activeWatchlist.id);
      if (activeWatchlist.id === MASTER_ID) setMasterUpdated(stamp);

      const today = new Date().toISOString().split('T')[0];

      // Build price map: merge current watchlist prices INTO master price map
      // so fillSignalPrices can resolve signals for ALL tickers, not just active watchlist
      const combinedMap = new Map(masterPriceMapRef.current);
      json.filter(d => !d.error && d.price > 0).forEach(d => combinedMap.set(d.ticker, d.price));

      setSignalHistory(prev => {
        let updated = fillSignalPrices(prev, combinedMap);
        const newInputs: SignalInput[] = [];
        json.forEach(item => {
          if (item.error) return;
          const buy: string[] = []; const sell: string[] = [];
          if (item.rsi != null && item.rsi < 30)  buy.push(`RSI ${item.rsi.toFixed(0)}`);
          if (item.rsi != null && item.rsi > 70)  sell.push(`RSI ${item.rsi.toFixed(0)}`);
          if (item.stochK != null && item.stochK < 20) buy.push(`Stoch ${item.stochK.toFixed(0)}`);
          if (item.stochK != null && item.stochK > 80) sell.push(`Stoch ${item.stochK.toFixed(0)}`);
          if (item.bbLower != null && item.price < item.bbLower) buy.push('BB↓');
          if (item.bbUpper != null && item.price > item.bbUpper) sell.push('BB↑');
          if (buy.length)  newInputs.push({ ticker: item.ticker, direction: 'BUY',  reasons: buy,  entry: item.price, target: item.bbMiddle ?? null });
          if (sell.length) newInputs.push({ ticker: item.ticker, direction: 'SELL', reasons: sell, entry: item.price, target: item.bbMiddle ?? null });
        });
        updated = addNewSignals(updated, newInputs, today);
        saveSignalHistory(updated);
        return updated;
      });

      // ── Smart Alert detection ──────────────────────────────
      setSmartAlerts(prev => {
        const newAlerts = detectAlerts(json, prev);
        if (!newAlerts.length) return prev;
        const merged = [...prev, ...newAlerts];
        saveAlerts(merged);
        // Browser notification for high-priority alerts
        if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
          newAlerts
            .filter(a => {
              const cfg = (smartAlerts: typeof prev) => import('@/lib/smartAlerts').then(m => m.ALERT_CONFIG[a.type]);
              return true; // fire all for now, config checked in component
            })
            .slice(0, 3) // max 3 notifications per refresh
            .forEach(a => {
              const { ALERT_CONFIG: cfg } = require('@/lib/smartAlerts');
              const c = cfg[a.type];
              new Notification(`${c.emoji} ${a.ticker} — ${c.label}`, {
                body: `${c.description}\nGiá: ${a.price.toLocaleString()} VND`,
                icon: '/favicon.ico',
              });
            });
        }
        return merged;
      });

      // Một phần dữ liệu chưa tải được: vẫn hiện phần đã có, kèm thông báo rõ lý do
      if (failed > 0) {
        setError(`Chưa tải được ${failed}/${total} mã (${firstError ?? 'lỗi không xác định'}). Dữ liệu còn lại vẫn hiển thị, bấm Refresh để thử lại.`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unknown error');
    } finally { setLoading(false); }
  }, [activeWatchlist, feed]);

  const fetchMasterData = useCallback(async () => {
    const tickers = masterWatchlist?.tickers ?? [];
    if (!tickers.length) { setMasterData([]); return; }
    setMasterLoading(true);
    try {
      const { data: json } = await fetchStocksChunked(tickers);
      if (json.length === 0) return; // lỗi toàn bộ: giữ dữ liệu cũ, không báo lỗi (như trước)
      setMasterData(json);
      setMasterUpdated(new Date());

      // Also fill signal prices using master data prices right after fetch
      const masterEntries: [string, number][] = json
        .filter(d => !d.error && d.price > 0)
        .map(d => [d.ticker, d.price]);
      const masterMap = new Map(masterEntries);
      setSignalHistory(prev => {
        const updated = fillSignalPrices(prev, masterMap);
        saveSignalHistory(updated);
        return updated;
      });
    } catch { /* silent */ } finally { setMasterLoading(false); }
  }, [masterWatchlist, feed]);

  useEffect(() => {
    if (preventFetch.current) { preventFetch.current = false; return; }
    if (activeWatchlistId) fetchData();
  }, [activeWatchlistId, fetchData, preventFetch]);

  useEffect(() => {
    if (activeWatchlistId === MASTER_ID && dataWatchlistId === MASTER_ID) setMasterData(data);
  }, [data, activeWatchlistId, dataWatchlistId]);
  useEffect(() => { if (activeWatchlistId !== MASTER_ID) fetchMasterData(); }, [fetchMasterData, activeWatchlistId]);

  /**
   * Làm mới dữ liệu đang xem. `includeMaster`: tab hiện tại dùng dữ liệu cả rổ (Xếp hạng, Heatmap...)
   * thì làm mới luôn cả rổ khi đang đứng ở watchlist khác ★ All Tickers.
   */
  const refresh = useCallback((includeMaster: boolean) => {
    fetchData();
    if (includeMaster && activeWatchlistId !== MASTER_ID) fetchMasterData();
  }, [fetchData, fetchMasterData, activeWatchlistId]);

  return {
    data, loading, error,
    masterData, masterLoading, masterUpdated,
    lastUpdated, signalHistory, setSignalHistory,
    smartAlerts, setSmartAlerts,
    fetchData, refresh,
  };
}
