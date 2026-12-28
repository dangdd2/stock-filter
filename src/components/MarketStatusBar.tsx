"use client";

import { useEffect, useRef, useState, useCallback } from 'react';
import { RefreshCw, Clock, Zap, ZapOff } from 'lucide-react';
import { getMarketStatus, shouldAutoRefresh, DATA_DELAY_MIN, type MarketStatus } from '@/lib/marketStatus';

const INTERVAL_OPTIONS = [
  { label: '5m',  value: 5  },
  { label: '10m', value: 10 },
  { label: '15m', value: 15 },
  { label: '30m', value: 30 },
];

const DEFAULT_AUTO_MIN = 5; // mặc định tự làm mới mỗi 5 phút (trong giờ giao dịch)

interface Props {
  loading: boolean;
  lastUpdated: Date | null;
  onRefresh: () => void;
  hidden?: boolean; // chỉ ẩn giao diện, bộ đếm tự làm mới vẫn chạy
}

export default function MarketStatusBar({ loading, lastUpdated, onRefresh, hidden }: Props) {
  const [status,       setStatus]       = useState<MarketStatus>(getMarketStatus());
  const [autoInterval, setAutoInterval] = useState<number | null>(DEFAULT_AUTO_MIN); // minutes, null = off
  const [countdown,    setCountdown]    = useState<number>(DEFAULT_AUTO_MIN * 60);     // seconds until next auto-refresh
  const [autoActive,   setAutoActive]   = useState<boolean>(() => shouldAutoRefresh()); // đang trong khung giờ tự làm mới?
  const [nowStr,       setNowStr]       = useState('');

  // Giữ onRefresh / loading mới nhất trong ref: bộ đếm không bị khởi động lại mỗi lần component cha render lại
  const onRefreshRef = useRef(onRefresh);
  const loadingRef   = useRef(loading);
  useEffect(() => { onRefreshRef.current = onRefresh; loadingRef.current = loading; });

  // Tick every second — update market status, countdown, clock
  useEffect(() => {
    const tick = () => {
      setStatus(getMarketStatus());
      setAutoActive(shouldAutoRefresh());
      setNowStr(new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit', timeZone: 'Asia/Ho_Chi_Minh' }));
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);

  // Tự làm mới. Đếm theo giờ thật (Date.now) nên không lệch khi tab nền bị trình duyệt làm chậm timer.
  // Chỉ làm mới trong giờ giao dịch (cộng DATA_DELAY_MIN phút vì dữ liệu Yahoo trễ) và khi lần tải trước đã xong.
  useEffect(() => {
    if (autoInterval === null) return;
    const periodMs = autoInterval * 60_000;
    let nextAt = Date.now() + periodMs;
    const id = setInterval(() => {
      if (Date.now() >= nextAt) {
        nextAt = Date.now() + periodMs;
        if (shouldAutoRefresh() && !loadingRef.current) onRefreshRef.current();
      }
      setCountdown(Math.max(0, Math.ceil((nextAt - Date.now()) / 1000)));
    }, 1000);
    return () => clearInterval(id);
  }, [autoInterval]);

  const toggleAuto = useCallback((mins: number) => {
    setAutoInterval(prev => prev === mins ? null : mins);
    setCountdown(mins * 60);
  }, []);

  const fmtCountdown = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  };

  const fmtLastUpdate = (d: Date | null) => {
    if (!d) return null;
    return d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit', timeZone: 'Asia/Ho_Chi_Minh' });
  };

  const dotPulse = status.isTrading ? 'animate-pulse' : '';

  if (hidden) return null;

  return (
    <div className="bg-slate-800/80 border border-slate-700 rounded-xl px-4 py-2.5 flex flex-wrap items-center gap-3 text-xs">

      {/* ── Market status indicator ── */}
      <div className="flex items-center gap-2">
        <span className={`w-2 h-2 rounded-full shrink-0 ${status.dot} ${dotPulse}`} />
        <span className={`font-semibold ${
          status.color === 'green'  ? 'text-emerald-400' :
          status.color === 'yellow' ? 'text-yellow-400'  :
          status.color === 'orange' ? 'text-orange-400'  :
                                      'text-rose-400'
        }`}>
          {status.label}
        </span>
        {status.minutesUntilNext !== null && status.minutesUntilNext > 0 && (
          <span className="text-slate-500">
            · {status.nextEvent} ({status.minutesUntilNext}p nữa)
          </span>
        )}
        {status.minutesUntilNext === null && (
          <span className="text-slate-600">· {status.nextEvent}</span>
        )}
      </div>

      <div className="w-px h-4 bg-slate-700 hidden sm:block" />

      {/* ── Live clock (VN time) ── */}
      <div className="flex items-center gap-1.5 text-slate-400 font-mono">
        <Clock size={11} className="text-slate-500" />
        {nowStr}
        <span className="text-slate-600 font-sans">ICT</span>
      </div>

      {/* ── Last updated ── */}
      {lastUpdated && (
        <>
          <div className="w-px h-4 bg-slate-700 hidden sm:block" />
          <span className="text-slate-500">
            Cập nhật lúc <span className="text-slate-300 font-mono">{fmtLastUpdate(lastUpdated)}</span>
          </span>
        </>
      )}

      {/* ── Auto-refresh controls ── */}
      <div className="ml-auto flex items-center gap-2">
        {/* Countdown badge */}
        {autoInterval !== null && (
          <div
            title={`Tự làm mới mỗi ${autoInterval} phút trong giờ giao dịch (và ${DATA_DELAY_MIN} phút sau phiên vì dữ liệu Yahoo trễ ~15 phút)`}
            className={`flex items-center gap-1.5 px-2 py-1 rounded-md border ${autoActive ? 'bg-blue-500/10 border-blue-500/20 text-blue-300' : 'bg-slate-700/40 border-slate-600/40 text-slate-500'}`}>
            <Zap size={10} className={autoActive ? 'animate-pulse' : ''} />
            <span className="font-mono text-[11px]">{autoActive ? fmtCountdown(countdown) : 'Nghỉ'}</span>
          </div>
        )}

        {/* Interval selector */}
        <div className="flex items-center gap-1">
          <span className="text-slate-500 mr-1 hidden sm:inline">Auto:</span>
          {INTERVAL_OPTIONS.map(opt => (
            <button
              key={opt.value}
              onClick={() => toggleAuto(opt.value)}
              className={`px-2 py-1 rounded text-[11px] font-medium transition-colors border ${
                autoInterval === opt.value
                  ? 'bg-blue-500/20 text-blue-300 border-blue-500/30'
                  : 'text-slate-500 border-slate-700 hover:bg-slate-700 hover:text-slate-300'
              }`}
            >
              {opt.label}
            </button>
          ))}
          {autoInterval !== null && (
            <button
              onClick={() => setAutoInterval(null)}
              className="p-1 text-slate-500 hover:text-rose-400 transition-colors ml-0.5"
              title="Tắt auto-refresh"
            >
              <ZapOff size={13} />
            </button>
          )}
        </div>

        {/* Manual refresh */}
        <button
          onClick={onRefresh}
          disabled={loading}
          className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-700 hover:bg-slate-600 rounded-md transition-colors disabled:opacity-50 text-slate-300"
        >
          <RefreshCw size={12} className={loading ? 'animate-spin' : ''} />
          Refresh
        </button>
      </div>
    </div>
  );
}
