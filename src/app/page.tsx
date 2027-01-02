"use client";

import { useCallback, useEffect, useState, useMemo, useRef } from 'react';
import { type RsiFilter, type MacdFilter, type StochFilter, MASTER_ID } from '@/types';
export type { Watchlist, StockIndicatorResult } from '@/types';

import { useWatchlists } from '@/hooks/useWatchlists';
import { useStockData }  from '@/hooks/useStockData';
import { useAiAnalysis } from '@/hooks/useAiAnalysis';
import { useTickerSignals } from '@/hooks/useTickerSignals';
import { useBell } from '@/hooks/useBell';
import { useStockNotices } from '@/hooks/useStockNotices';

import { clearSignalHistory } from '@/lib/signalHistory';
import { saveAlerts, clearAlerts, type SmartAlert } from '@/lib/smartAlerts';

import Header, { type ActiveTab } from '@/components/layout/Header';
import HeaderTools from '@/components/layout/HeaderTools';
import type { BellEvent } from '@/lib/bell';
import WatchlistView from '@/components/watchlist/WatchlistView';
import SignalHistoryPanel from '@/components/SignalHistoryPanel';
import MarketStatusBar    from '@/components/MarketStatusBar';
import StockFilter        from '@/components/StockFilter';
import ManageModal        from '@/components/watchlist/ManageModal';
import AiPanel            from '@/components/AiPanel';
import MultiChart               from '@/components/MultiChart';
import SectorAnalysis            from '@/components/SectorAnalysis';
import MarketSentimentPanel       from '@/components/MarketSentimentPanel';
import MarketNewsPanel           from '@/components/MarketNewsPanel';
import OverviewDashboard        from '@/components/OverviewDashboard';
import OpportunityPanel          from '@/components/OpportunityPanel';
import MoneyStrength              from '@/components/MoneyStrength';
import CompanyEventsPanel         from '@/components/CompanyEventsPanel';
import ChatbotWidget              from '@/components/ChatbotWidget';
import MacroBoard                from '@/components/MacroBoard';
import FundamentalPanel from '@/components/FundamentalPanel';
import GoldBoard                 from '@/components/GoldBoard';
import DinhGia from '@/components/DinhGia';
import RankingBoard              from '@/components/RankingBoard';
import MarketBulletin            from '@/components/MarketBulletin';
import ProChart                  from '@/components/ProChart';
import { BarChart2, X } from 'lucide-react';

// Các tab đọc dữ liệu cả rổ (allData): Refresh / tự làm mới phải tải lại cả rổ, không chỉ watchlist đang chọn
const MASTER_TABS: ActiveTab[] = ['ranking', 'sentiment', 'multicharts', 'screener', 'overview', 'opportunity', 'strength', 'chart'];

export default function Home() {
  const wl = useWatchlists();
  const sd = useStockData(wl.activeWatchlist, wl.activeWatchlistId, wl.masterWatchlist, wl.preventFetch);
  const ai = useAiAnalysis();

  const [rsiFilter,    setRsiFilter]    = useState<RsiFilter>('ALL');
  const [macdFilter,   setMacdFilter]   = useState<MacdFilter>('ALL');
  const [stochFilter,  setStochFilter]  = useState<StochFilter>('ALL');
  const [expandedTicker, setExpandedTicker] = useState<string | null>(null);
  const [activeTab,    setActiveTab]    = useState<ActiveTab>('overview');
  const [showBulletin, setShowBulletin] = useState(false);
  const [rankFocus,   setRankFocus]    = useState<{ ticker: string; nonce: number } | null>(null);

  // Close ticker detail / AI modal on Escape
  useEffect(() => {
    if (!expandedTicker) return;
    const onEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { setExpandedTicker(null); ai.closeAi(); }
    };
    document.addEventListener('keydown', onEscape);
    return () => document.removeEventListener('keydown', onEscape);
  }, [expandedTicker, ai]);

  const [rowData,      setRowData]      = useState(sd.data);
  const [tableDragIdx, setTableDragIdx] = useState<number | null>(null);
  const [tableDragOverIdx, setTableDragOverIdx] = useState<number | null>(null);
  const pendingExpandTicker = useRef<string | null>(null);

  const { buySignals, sellSignals, setIgnoredSignalTickers } = useTickerSignals(sd.data);

  const filteredData = useMemo(() => sd.data.filter(item => {
    if (item.error) return false;
    const passRsi =
      rsiFilter === 'OVERSOLD'   ? (item.rsi != null && item.rsi < 30) :
      rsiFilter === 'OVERBOUGHT' ? (item.rsi != null && item.rsi > 70) :
      rsiFilter === 'NEUTRAL'    ? (item.rsi != null && item.rsi >= 30 && item.rsi <= 70) : true;
    const passMacd =
      macdFilter === 'BULLISH' ? (item.macd != null && item.macdSignal != null && item.macd > item.macdSignal) :
      macdFilter === 'BEARISH' ? (item.macd != null && item.macdSignal != null && item.macd < item.macdSignal) : true;
    const passStoch =
      stochFilter === 'OVERSOLD'      ? (item.stochK != null && item.stochK < 20) :
      stochFilter === 'OVERBOUGHT'    ? (item.stochK != null && item.stochK > 80) :
      stochFilter === 'BULLISH_CROSS' ? (item.stochK != null && item.stochD != null && item.stochK > item.stochD) :
      stochFilter === 'BEARISH_CROSS' ? (item.stochK != null && item.stochD != null && item.stochK < item.stochD) : true;
    return passRsi && passMacd && passStoch;
  }), [sd.data, rsiFilter, macdFilter, stochFilter]);

  useEffect(() => {
    setRowData(filteredData);
    if (pendingExpandTicker.current) {
      const t = pendingExpandTicker.current;
      if (filteredData.some(d => d.ticker === t)) {
        pendingExpandTicker.current = null;
        setExpandedTicker(t);
        setTimeout(() => document.getElementById(`row-${t}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 100);
      }
    }
  }, [filteredData]);

  const handleSignalTickerClick = (ticker: string) => {
    if (sd.data.some(d => d.ticker === ticker)) {
      setExpandedTicker(p => p === ticker ? null : ticker);
      setTimeout(() => document.getElementById(`row-${ticker}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 50);
    } else {
      pendingExpandTicker.current = ticker;
      wl.setActiveWatchlistId(MASTER_ID);
    }
  };

  const handleTableDrop = (toIdx: number) => {
    if (tableDragIdx === null || tableDragIdx === toIdx) { setTableDragIdx(null); setTableDragOverIdx(null); return; }
    const reordered = [...rowData];
    const [moved] = reordered.splice(tableDragIdx, 1);
    reordered.splice(toIdx, 0, moved);
    setRowData(reordered);
    wl.reorderTickers(tableDragIdx, toIdx, rowData.map(r => r.ticker));
    setTableDragIdx(null); setTableDragOverIdx(null);
  };

  const allData = sd.masterData.length > 0 ? sd.masterData : sd.data;
  // Biểu đồ: cột watchlist cần cả mã của list đang chọn, kể cả khi cả rổ chưa tải xong hoặc chưa có mã đó
  const chartData = useMemo(() => {
    const map = new Map(allData.map(d => [d.ticker, d]));
    sd.data.forEach(d => { if (d.price > 0) map.set(d.ticker, d); });
    return [...map.values()];
  }, [allData, sd.data]);
  const bell = useBell(allData, sd.masterData.length > 0);
  const notices = useStockNotices(wl.watchlists);
  const changeTab = (tab: ActiveTab) => { setRankFocus(null); setActiveTab(tab); };
  const [oppFocus, setOppFocus] = useState<{ ticker: string; nonce: number } | null>(null);
  // thông báo kích hoạt mở tab Cơ hội, các thông báo khác mở Bảng xếp hạng
  const onBellPick = (e: BellEvent) => {
    const focus = { ticker: e.ticker, nonce: Date.now() };
    if (e.kind === 'fired') { setOppFocus(focus); setActiveTab('opportunity'); }
    else { setRankFocus(focus); setActiveTab('ranking'); }
  };
  const liveAlerts = (sd.smartAlerts ?? []).filter(a => !a.dismissed);
  const updateAlerts = (change: (a: SmartAlert) => SmartAlert) =>
    sd.setSmartAlerts(prev => { const next = prev.map(change); saveAlerts(next); return next; });
  const alerts = {
    items: liveAlerts,
    unread: liveAlerts.filter(a => !a.read).length,
    markRead: (ids: string[]) => updateAlerts(a => (ids.includes(a.id) ? { ...a, read: true } : a)),
    dismiss: (id: string) => updateAlerts(a => (a.id === id ? { ...a, dismissed: true } : a)),
    clear: () => { clearAlerts(); sd.setSmartAlerts([]); },
  };
  const [chartTicker, setChartTicker] = useState<string | null>(null); // pop-up biểu đồ từ ô tìm kiếm
  const [fund, setFund] = useState<{ ticker?: string; nonce: number }>({ nonce: 0 }); // mã mở sang từ chi tiết cổ phiếu
  const openFundamental = (t: string) => { setFund({ ticker: t, nonce: Date.now() }); setChartTicker(null); changeTab('fundamental'); window.scrollTo(0, 0); };
  const needsMaster = MASTER_TABS.includes(activeTab);
  // Giờ 'Cập nhật' phải là của dữ liệu đang hiển thị (cả rổ hay watchlist), không phải của lần tải khác
  const viewUpdated = needsMaster && sd.masterData.length > 0 ? (sd.masterUpdated ?? sd.lastUpdated) : sd.lastUpdated;
  const { refresh: refreshData } = sd;
  const handleRefresh = useCallback(() => refreshData(needsMaster), [refreshData, needsMaster]);
  const onWatchlistTickerClick = (t: string) => { setActiveTab('watchlist'); handleSignalTickerClick(t); };

  return (
    <div className={`text-slate-100 font-sans ${activeTab === 'chart' ? 'flex min-h-dvh flex-col bg-[var(--chart-page)] lg:h-dvh lg:overflow-hidden' : `min-h-screen bg-slate-900 pb-24 ${activeTab === 'overview' ? 'dash-bg xl:flex xl:h-dvh xl:min-h-0 xl:flex-col xl:overflow-hidden xl:!pb-0' : ''} ${activeTab === 'fundamental' ? 'flex min-h-dvh flex-col !bg-[#1a1b29] !pb-0' : ''} ${activeTab === 'screener' ? 'xl:flex xl:h-dvh xl:min-h-0 xl:flex-col xl:overflow-hidden xl:!pb-0' : ''}`}`}>
      <Header
        activeTab={activeTab} setActiveTab={t => { if (t === 'bulletin') { setShowBulletin(true); return; } setOppFocus(null); changeTab(t); }}
        onSearch={setChartTicker}
        tools={<HeaderTools bell={bell} notices={notices} alerts={alerts} onPickTicker={onBellPick} onPickAlert={setChartTicker} />}
      />

      <main className={activeTab === 'chart' ? 'min-h-0 w-full flex-1 p-1' : activeTab === 'fundamental' ? 'flex w-full flex-1 flex-col' : `w-full px-4 py-4 space-y-3 ${activeTab === 'screener' ? 'xl:flex xl:min-h-0 xl:flex-1 xl:flex-col' : ''} ${activeTab === 'overview' ? 'xl:min-h-0 xl:flex-1' : ''}`}>
        <MarketStatusBar loading={sd.loading || (needsMaster && sd.masterLoading)} lastUpdated={viewUpdated} onRefresh={handleRefresh} hidden={activeTab !== 'watchlist'}/>

        {activeTab === 'ranking' && <RankingBoard data={allData} watchlists={wl.watchlists} onTickerClick={onWatchlistTickerClick} lastUpdated={viewUpdated} focus={rankFocus} />}
        {activeTab === 'macro' && <MacroBoard />}
        {activeTab === 'fundamental' && <FundamentalPanel key={fund.nonce} initialTicker={fund.ticker} />}
        {activeTab === 'chart' && !chartTicker && <ProChart data={chartData} wl={wl} onFundamental={openFundamental} />}
        {activeTab === 'gold' && <GoldBoard />}
        {activeTab === 'valuation' && <DinhGia />}
        {activeTab === 'events' && <CompanyEventsPanel />}
        {activeTab === 'opportunity' && <OpportunityPanel key={oppFocus?.nonce ?? 0} initialQuery={oppFocus?.ticker} data={allData} onTickerClick={onWatchlistTickerClick} />}
        {activeTab === 'strength' && <MoneyStrength data={allData} watchlists={wl.watchlists} onTickerClick={onWatchlistTickerClick} />}
        {activeTab === 'overview' && <OverviewDashboard watchlists={wl.watchlists} data={allData} onTickerClick={setChartTicker}
          myTickers={wl.watchlists.filter(w => w.id !== MASTER_ID).flatMap(w => w.tickers)}
          onOpenOpportunity={() => { setOppFocus(null); changeTab('opportunity'); }} />}
        {activeTab === 'sentiment' && <MarketSentimentPanel data={allData} />}
        {activeTab === 'news' && <MarketNewsPanel />}
        {activeTab === 'sector' && <SectorAnalysis onTickerClick={onWatchlistTickerClick} />}
        {activeTab === 'multicharts' && <MultiChart data={allData} watchlists={wl.watchlists} onTickerClick={onWatchlistTickerClick} />}
        {activeTab === 'history' && <SignalHistoryPanel logs={sd.signalHistory} onClear={() => { clearSignalHistory(); sd.setSignalHistory([]); }}/>}
        {activeTab === 'screener' && <StockFilter data={allData} wl={wl} onFundamental={openFundamental} />}

        {activeTab === 'watchlist' && (
          <WatchlistView
            wl={wl}
            rowData={rowData}
            loading={sd.loading}
            error={sd.error}
            filteredCount={filteredData.length}
            rsiFilter={rsiFilter} setRsiFilter={setRsiFilter}
            macdFilter={macdFilter} setMacdFilter={setMacdFilter}
            stochFilter={stochFilter} setStochFilter={setStochFilter}
            buySignals={buySignals}
            sellSignals={sellSignals}
            onIgnoreTicker={(t) => setIgnoredSignalTickers(p => [...p, t])}
            expandedTicker={expandedTicker}
            onTickerClick={handleSignalTickerClick}
            tableDragIdx={tableDragIdx}
            tableDragOverIdx={tableDragOverIdx}
            onTableDragStart={setTableDragIdx}
            onTableDragOver={setTableDragOverIdx}
            onTableDrop={handleTableDrop}
            onTableDragEnd={() => { setTableDragIdx(null); setTableDragOverIdx(null); }}
          />
        )}
      </main>

      {chartTicker && (
        <div role="dialog" aria-modal="true" aria-label={`Biểu đồ ${chartTicker}`} className="fixed inset-0 z-50 flex flex-col bg-black/70 p-2 sm:p-5">
          <div className="flex items-center justify-between rounded-t-xl border border-slate-700 bg-slate-900 px-4 py-2">
            <b>Biểu đồ {chartTicker}</b>
            <button onClick={() => setChartTicker(null)} aria-label="Đóng" className="rounded-lg p-1 text-slate-400 hover:bg-slate-700"><X size={18} /></button>
          </div>
          <div className="min-h-0 flex-1 overflow-auto rounded-b-xl bg-[var(--chart-page)] p-1">
            <ProChart key={chartTicker} data={chartData} wl={wl} initialSymbol={chartTicker} onFundamental={openFundamental} />
          </div>
        </div>
      )}

      {showBulletin && <MarketBulletin data={allData} onClose={() => setShowBulletin(false)} />}

      <ManageModal
        show={wl.showManageModal} manageWatchlists={wl.manageWatchlists} setManageWatchlists={wl.setManageWatchlists}
        activeWatchlistId={wl.activeWatchlistId} setActiveWatchlistId={wl.setActiveWatchlistId}
        renamingId={wl.renamingId} setRenamingId={wl.setRenamingId}
        renamingValue={wl.renamingValue} setRenamingValue={wl.setRenamingValue}
        dragIndex={wl.dragIndex} dragOverIndex={wl.dragOverIndex}
        commitRename={wl.commitRename} saveManageModal={wl.saveManageModal}
        handleModalDragStart={wl.handleModalDragStart} handleModalDragOver={wl.handleModalDragOver}
        handleModalDrop={wl.handleModalDrop} handleModalDragEnd={wl.handleModalDragEnd}
      />

      <ChatbotWidget watchlistTickers={wl.activeWatchlist?.tickers ?? []} activeTicker={expandedTicker ?? undefined} />

      {/* Ticker Detail Modal — full-screen, tabs: Chart / AI Analysis / Entry-Exit / News */}
      {expandedTicker && (() => {
        const detailItem = rowData.find(d => d.ticker === expandedTicker) ?? sd.data.find(d => d.ticker === expandedTicker);
        const closeModal = () => { setExpandedTicker(null); ai.closeAi(); };
        if (!detailItem) return null;
        return (
          <div className="fixed inset-0 z-50 flex flex-col bg-slate-950" onClick={e => { if (e.target === e.currentTarget) closeModal(); }}>
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-700 bg-slate-900 shrink-0">
              <div className="flex items-center gap-2.5">
                <BarChart2 size={16} className="text-blue-400" />
                <span className="font-bold text-slate-100">{expandedTicker}</span>
                <span className="text-xs text-slate-500">Chi tiết & Phân tích AI</span>
              </div>
              <button onClick={closeModal} className="p-1.5 bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-slate-200 rounded-lg transition-colors border border-slate-700">
                <X size={16} />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto">
              <AiPanel
                key={expandedTicker}
                ticker={expandedTicker}
                content={ai.aiTicker === expandedTicker ? ai.aiContent : ''}
                loading={ai.aiLoading && ai.aiTicker === expandedTicker}
                error={ai.aiTicker === expandedTicker ? ai.aiError : null}
                onClose={closeModal}
                item={detailItem}
                onRunAnalysis={() => ai.runAnalysis(detailItem)}
              />
            </div>
          </div>
        );
      })()}
    </div>
  );
}
