import { useEffect, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import {
  Activity, BarChart2, MessageSquare, PieChart, UserSearch, Columns2,
  SlidersHorizontal, Map as MapIcon, Bell, Waves, Layers, GitFork,
  LayoutGrid, History, Coins, CalendarDays, MoreVertical, ChevronDown, HelpCircle, Newspaper, Radar, Trophy,
} from 'lucide-react';

// Màu theo tab: viết đủ chuỗi class (Tailwind không sinh được class ghép động kiểu `bg-${cls}-500/20`)
type Tone = 'blue' | 'emerald' | 'orange' | 'rose' | 'teal' | 'sky' | 'amber' | 'cyan' | 'indigo' | 'violet';
const TONE: Record<Tone, { active: string; badge: string }> = {
  blue:    { active: 'bg-blue-500/20 text-blue-300 border-blue-500/30',          badge: 'bg-blue-500/30 text-blue-300' },
  emerald: { active: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30', badge: 'bg-emerald-500/30 text-emerald-300' },
  orange:  { active: 'bg-orange-500/20 text-orange-300 border-orange-500/30',    badge: 'bg-orange-500/30 text-orange-300' },
  rose:    { active: 'bg-rose-500/20 text-rose-300 border-rose-500/30',          badge: 'bg-rose-500/30 text-rose-300' },
  teal:    { active: 'bg-teal-500/20 text-teal-300 border-teal-500/30',          badge: 'bg-teal-500/30 text-teal-300' },
  sky:     { active: 'bg-sky-500/20 text-sky-300 border-sky-500/30',             badge: 'bg-sky-500/30 text-sky-300' },
  amber:   { active: 'bg-amber-500/20 text-amber-300 border-amber-500/30',       badge: 'bg-amber-500/30 text-amber-300' },
  cyan:    { active: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/30',          badge: 'bg-cyan-500/30 text-cyan-300' },
  indigo:  { active: 'bg-indigo-500/20 text-indigo-300 border-indigo-500/30',    badge: 'bg-indigo-500/30 text-indigo-300' },
  violet:  { active: 'bg-violet-500/20 text-violet-300 border-violet-500/30',    badge: 'bg-violet-500/30 text-violet-300' },
};

interface TabDef { id: ActiveTab; label: string; icon: ReactNode; tone: Tone; badge?: number }
interface TabGroup { title: string; tabs: TabDef[] }

export type ActiveTab =
  | 'watchlist' | 'history' | 'heatmap' | 'screener' | 'alerts' | 'multicharts'
  | 'patterns' | 'mtf' | 'correlation' | 'compare' | 'sector' | 'aichat'
  | 'insider' | 'smartmoney' | 'earnings' | 'news' | 'sentiment' | 'ranking' | 'moneyflow' | 'overview' | 'opportunity' | 'gold' | 'strength' | 'events';

interface Props {
  activeTab: ActiveTab;
  setActiveTab: (tab: ActiveTab) => void;
  unreadAlerts: number;
  signalHistoryCount: number;
  /** Góc phải header: chuông + đổi giao diện. */
  tools?: ReactNode;
}

export default function Header({ activeTab, setActiveTab, unreadAlerts, signalHistoryCount, tools }: Props) {
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const moreMenuRef = useRef<HTMLDivElement>(null);

  const [marketOpen, setMarketOpen] = useState(false);
  const marketRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!marketOpen) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !marketRef.current?.contains(e.target as Node)) setMarketOpen(false);
    };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', close);
    };
  }, [marketOpen]);

  useEffect(() => {
    if (!moreMenuOpen) return;
    const onClickOutside = (e: MouseEvent) => {
      if (moreMenuRef.current && !moreMenuRef.current.contains(e.target as Node)) {
        setMoreMenuOpen(false);
      }
    };
    const onEscape = (e: KeyboardEvent) => { if (e.key === 'Escape') setMoreMenuOpen(false); };
    document.addEventListener('mousedown', onClickOutside);
    document.addEventListener('keydown', onEscape);
    return () => {
      document.removeEventListener('mousedown', onClickOutside);
      document.removeEventListener('keydown', onEscape);
    };
  }, [moreMenuOpen]);

  // Menu "Thị trường" đứng đầu
  const marketTabs: TabDef[] = [
    { id: 'overview',  label: 'Tổng quan', icon: <LayoutGrid size={13}/>,       tone: 'sky' },
      { id: 'moneyflow',   label: 'Dòng tiền', icon: <Activity size={13}/>,       tone: 'emerald' },
    { id: 'strength',  label: 'Sức mạnh dòng tiền', icon: <Waves size={13}/>, tone: 'violet' },
    { id: 'watchlist', label: 'Watchlist', icon: <BarChart2 size={13}/>,         tone: 'blue'    },
    { id: 'ranking',   label: 'Xếp hạng',  icon: <Trophy size={13}/>,            tone: 'emerald' },
    { id: 'gold',      label: 'Giá vàng',  icon: <Coins size={13}/>,             tone: 'amber'   },
    { id: 'events',    label: 'Thông tin và sự kiện', icon: <CalendarDays size={13}/>, tone: 'indigo' },
  ];
  const activeInMarket = marketTabs.find(t => t.id === activeTab);

  // Hàng ngoài: chỉ các tab dùng thường xuyên, để header vừa một dòng
  const primaryTabs: TabDef[] = [
    { id: 'opportunity', label: 'Cơ hội',  icon: <Radar size={13}/>,             tone: 'violet'  },
    { id: 'news',      label: 'Tin Tức',   icon: <Newspaper size={13}/>,         tone: 'blue'    },
    { id: 'aichat',    label: 'AI Chat',   icon: <MessageSquare size={13}/>,     tone: 'emerald' },
    { id: 'sector',    label: 'Ngành',     icon: <PieChart size={13}/>,          tone: 'orange'  },
    { id: 'screener',  label: 'Screener',  icon: <SlidersHorizontal size={13}/>, tone: 'amber'   },
    { id: 'heatmap',   label: 'Heatmap',   icon: <MapIcon size={13}/>,           tone: 'emerald' },
    { id: 'alerts',    label: 'Alerts',    icon: <Bell size={13}/>,              tone: 'amber', badge: unreadAlerts || undefined },
  ];

  // Menu "Thêm": gom theo nhóm
  const moreGroups: TabGroup[] = [
    { title: 'Phân tích', tabs: [
      { id: 'compare',     label: 'So sánh',      icon: <Columns2 size={13}/>,          tone: 'sky'    },
      { id: 'sentiment',   label: 'Cảm Biến TT',  icon: <Radar size={13}/>,             tone: 'amber'  },
      { id: 'patterns',    label: 'Patterns',     icon: <SlidersHorizontal size={13}/>, tone: 'violet' },
      { id: 'mtf',         label: 'MTF',          icon: <Layers size={13}/>,            tone: 'indigo' },
      { id: 'correlation', label: 'Correlation',  icon: <GitFork size={13}/>,           tone: 'teal'   },
      { id: 'multicharts', label: 'Multi Chart',  icon: <LayoutGrid size={13}/>,        tone: 'cyan'   },
    ]},
    { title: 'Dòng tiền & sự kiện', tabs: [
      { id: 'smartmoney',  label: 'Smart Money',  icon: <Waves size={13}/>,             tone: 'cyan'   },
      { id: 'insider',     label: 'Insider',      icon: <UserSearch size={13}/>,        tone: 'rose'   },
      { id: 'earnings',    label: 'Earnings',     icon: <BarChart2 size={13}/>,         tone: 'teal'   },
    ]},
    { title: 'Khác', tabs: [
      { id: 'history',     label: 'Lịch sử',      icon: <History size={13}/>,           tone: 'violet', badge: signalHistoryCount || undefined },
    ]},
  ];
  const activeInMore = moreGroups.flatMap(g => g.tabs).find(t => t.id === activeTab);

  const tabBase = 'flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs transition-colors whitespace-nowrap border';

  return (
    <header className="bg-slate-800 border-b border-slate-700 py-4 px-6 sticky top-0 z-10 flex justify-between items-center gap-4 shadow-md">
      <div className="flex items-center gap-3 shrink-0">
        <div className="p-2 bg-blue-500/20 text-blue-400 rounded-lg"><Activity size={24}/></div>
        <div>
          <h1 className="text-xl font-bold bg-gradient-to-r from-blue-400 to-emerald-400 bg-clip-text text-transparent">Stock AI</h1>
          <p className="hidden 2xl:block text-xs text-slate-400">Custom Watchlists & Technical Indicators</p>
        </div>
      </div>
      <nav aria-label="Điều hướng chính" className="flex items-center gap-1 flex-wrap lg:flex-nowrap flex-1 min-w-0 justify-end">
        <div className="relative" ref={marketRef}>
          <button onClick={() => setMarketOpen(v => !v)} aria-haspopup="menu" aria-expanded={marketOpen}
            className={`${tabBase} ${activeInMarket ? `${TONE[activeInMarket.tone].active} font-semibold` : 'text-slate-400 hover:bg-slate-700 border-transparent'}`}>
            {activeInMarket?.icon ?? <BarChart2 size={13}/>}
            {activeInMarket ? `Thị trường: ${activeInMarket.label}` : 'Thị trường'}
            <ChevronDown size={11} className={`transition-transform ${marketOpen ? 'rotate-180' : ''}`} />
          </button>
          {marketOpen && (
            <div role="menu" className="absolute left-0 top-full mt-1.5 w-48 bg-slate-900 border border-slate-700 rounded-xl shadow-2xl z-50 py-1">
              {marketTabs.map(tab => (
                <button key={tab.id} role="menuitem" onClick={() => { setActiveTab(tab.id); setMarketOpen(false); }}
                  className={`w-full flex items-center gap-2.5 px-3.5 py-2 text-xs transition-colors ${
                    activeTab === tab.id ? `${TONE[tab.tone].active} font-semibold` : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
                  }`}>
                  {tab.icon} {tab.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {primaryTabs.map(tab => {
          const active = activeTab === tab.id;
          const tone = TONE[tab.tone];
          return (
            <button key={tab.id} onClick={() => setActiveTab(tab.id)} title={tab.label} aria-label={tab.label}
              aria-current={active ? 'page' : undefined}
              className={`${tabBase} ${active ? `${tone.active} font-semibold` : 'text-slate-400 hover:bg-slate-700 border-transparent'}`}>
              {tab.icon}
              {/* Màn hình vừa (lg): chỉ tab đang chọn hiện chữ, các tab khác chỉ còn icon */}
              <span className={active ? '' : 'lg:hidden xl:inline'}>{tab.label}</span>
              {tab.badge ? <span className={`px-1.5 py-0.5 ${tone.badge} rounded-full text-[10px] font-bold leading-none`}>{tab.badge}</span> : null}
            </button>
          );
        })}

        <div className="relative" ref={moreMenuRef}>
          <button
            onClick={() => setMoreMenuOpen(v => !v)}
            aria-haspopup="menu" aria-expanded={moreMenuOpen}
            className={`${tabBase} ${
              activeInMore
                ? `${TONE[activeInMore.tone].active} font-semibold`
                : moreMenuOpen
                  ? 'text-slate-200 bg-slate-700 border-slate-600'
                  : 'text-slate-400 hover:bg-slate-700 border-transparent'
            }`}
          >
            {activeInMore ? <>{activeInMore.icon} {activeInMore.label}</> : <><MoreVertical size={13}/> Thêm</>}
            <ChevronDown size={11} className={`transition-transform ${moreMenuOpen ? 'rotate-180' : ''}`} />
          </button>
          {moreMenuOpen && (
            <div role="menu" className="absolute right-0 top-full mt-1.5 w-56 max-h-[70vh] overflow-y-auto bg-slate-900 border border-slate-700 rounded-xl shadow-2xl z-50 py-1">
              {moreGroups.map((group, gi) => (
                <div key={group.title} className={gi > 0 ? 'mt-1 pt-1 border-t border-slate-800' : ''}>
                  <p className="px-3.5 pt-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">{group.title}</p>
                  {group.tabs.map(tab => (
                    <button key={tab.id} role="menuitem" onClick={() => { setActiveTab(tab.id); setMoreMenuOpen(false); }}
                      className={`w-full flex items-center gap-2.5 px-3.5 py-2 text-xs transition-colors ${
                        activeTab === tab.id
                          ? `${TONE[tab.tone].active} font-semibold`
                          : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
                      }`}>
                      {tab.icon} {tab.label}
                      {tab.badge ? <span className="ml-auto px-1.5 py-0.5 bg-slate-700 text-slate-300 rounded-full text-[10px] font-bold">{tab.badge}</span> : null}
                    </button>
                  ))}
                </div>
              ))}
              <div className="mt-1 pt-1 border-t border-slate-800">
                <Link href="/guide" role="menuitem" onClick={() => setMoreMenuOpen(false)}
                  className="w-full flex items-center gap-2.5 px-3.5 py-2 text-xs text-slate-400 hover:bg-slate-800 hover:text-slate-200 transition-colors">
                  <HelpCircle size={13}/> Guide
                </Link>
              </div>
            </div>
          )}
        </div>
      </nav>
      {tools && <div className="shrink-0">{tools}</div>}
    </header>
  );
}
