import { useEffect, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import TickerSearch from './TickerSearch';
import { Activity, ChevronDown, Info } from 'lucide-react';

export type ActiveTab =
  | 'watchlist' | 'history' | 'screener' | 'multicharts'
  | 'sector' | 'news' | 'sentiment' | 'ranking' | 'overview' | 'opportunity' | 'gold' | 'strength' | 'events' | 'macro' | 'chart' | 'bulletin' | 'fundamental' | 'valuation';

interface Item { id: ActiveTab; label: string }
type Entry = Item | { label: string; children: Item[] };

const MENU: Entry[] = [
  { id: 'overview', label: 'Dashboard' },
  { label: 'Thị Trường', children: [
    { id: 'bulletin', label: 'Bản tin thị trường' },
    { id: 'strength', label: 'Sức mạnh dòng tiền' },
    { id: 'ranking', label: 'Xếp hạng' },
    { id: 'sentiment', label: 'Cảm biến thị trường' },
    { id: 'gold', label: 'Giá vàng' },
  ] },
  { label: 'Cơ hội', children: [
    { id: 'opportunity', label: 'Cơ hội tiềm năng' },
    { id: 'screener', label: 'Bộ lọc cổ phiếu' },
  ] },
  { label: 'Biểu đồ', children: [
    { id: 'chart', label: 'Biểu đồ kỹ thuật' },
    { id: 'multicharts', label: 'Nhiều mã' },
  ] },
  { label: 'Phân tích cơ bản', children: [
    { id: 'fundamental', label: 'Doanh nghiệp' },
    { id: 'valuation', label: 'Định giá' },
    { id: 'sector', label: 'Ngành' },
    { id: 'macro', label: 'Vĩ mô' },
    { id: 'news', label: 'Tin tức' },
    { id: 'events', label: 'Thông tin và sự kiện' },
  ] },
  { id: 'history', label: 'Lịch sử tín hiệu' },
  { id: 'watchlist', label: 'Watchlist' },
];

const itemBase = 'relative flex items-center gap-1 whitespace-nowrap px-2.5 py-2 text-sm font-bold transition-colors';
const tone = (active: boolean) => (active
  ? "text-[#a729f5] after:absolute after:inset-x-5 after:bottom-0 after:h-0.5 after:bg-[var(--nav-fg)]"
  : 'text-[color:var(--nav-fg)] hover:text-[color:var(--nav-accent)]');

interface Props {
  activeTab: ActiveTab;
  setActiveTab: (tab: ActiveTab) => void;
  onSearch: (ticker: string) => void;
  /** Góc phải header: đổi giao diện + chuông. */
  tools?: ReactNode;
}

export default function Header({ activeTab, setActiveTab, onSearch, tools }: Props) {
  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const navRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!openMenu) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !navRef.current?.contains(e.target as Node)) setOpenMenu(null);
    };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', close);
    };
  }, [openMenu]);

  const pick = (id: ActiveTab) => { setActiveTab(id); setOpenMenu(null); };

  return (
    <header className="sticky top-0 z-30 flex flex-wrap items-center gap-x-4 gap-y-2 bg-[var(--nav-bg)] px-4 py-2 shadow-md">
      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--nav-fg)] text-[color:var(--nav-bg)]" title="Stock AI">
        <Activity size={24} />
        <h1 className="sr-only">Stock AI</h1>
      </div>

      <nav ref={navRef} aria-label="Điều hướng chính" className="flex flex-wrap items-center">
        {MENU.map(entry => {
          if ('id' in entry) {
            const active = activeTab === entry.id;
            return (
              <button key={entry.id} type="button" onClick={() => pick(entry.id)} aria-current={active ? 'page' : undefined}
                className={`${itemBase} ${tone(active)}`}>{entry.label}</button>
            );
          }
          const open = openMenu === entry.label;
          return (
            <div key={entry.label} className="relative">
              <button type="button" onClick={() => setOpenMenu(open ? null : entry.label)} aria-expanded={open}
                className={`${itemBase} ${tone(entry.children.some(c => c.id === activeTab))}`}>
                {entry.label}
                <ChevronDown size={14} strokeWidth={3} className={`transition-transform ${open ? 'rotate-180' : ''}`} />
              </button>
              {open && (
                <ul className="absolute left-0 top-full z-50 mt-1 w-52 rounded-lg border border-[color:var(--nav-line)] bg-[var(--nav-bg)] py-1 shadow-2xl">
                  {entry.children.map(c => (
                    <li key={c.id}>
                      <button type="button" onClick={() => pick(c.id)} aria-current={activeTab === c.id ? 'page' : undefined}
                        className={`w-full px-4 py-2 text-left text-sm hover:bg-[var(--nav-input)] ${activeTab === c.id ? 'font-bold text-[#a729f5]' : 'text-[color:var(--nav-fg)]'}`}>
                        {c.label}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          );
        })}
        <Link href="/guide" aria-label="Hướng dẫn" title="Hướng dẫn" className="px-2.5 py-2 text-[color:var(--nav-fg)] hover:text-[color:var(--nav-accent)]">
          <Info size={20} />
        </Link>
      </nav>

      <div className="ml-auto flex min-w-64 flex-1 items-center justify-end gap-5">
        <TickerSearch onSearch={onSearch} />
        {tools}
      </div>
    </header>
  );
}
