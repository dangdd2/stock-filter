import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import Link from 'next/link';
import { Activity, ChevronDown, Info, Search } from 'lucide-react';

export type ActiveTab =
  | 'watchlist' | 'history' | 'screener' | 'multicharts'
  | 'sector' | 'news' | 'sentiment' | 'ranking' | 'overview' | 'opportunity' | 'gold' | 'strength' | 'events' | 'macro' | 'chart' | 'bulletin';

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
    { id: 'screener', label: 'Screener' },
  ] },
  { label: 'Biểu đồ', children: [
    { id: 'chart', label: 'Biểu đồ kỹ thuật' },
    { id: 'multicharts', label: 'Nhiều mã' },
  ] },
  { label: 'Phân tích cơ bản', children: [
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
  /** Các mã tra cứu được ở ô tìm kiếm. */
  tickers: string[];
  onSearch: (ticker: string) => void;
  /** Góc phải header: đổi giao diện + chuông. */
  tools?: ReactNode;
}

function TickerSearch({ tickers, onSearch }: Pick<Props, 'tickers' | 'onSearch'>) {
  const [query, setQuery] = useState('');
  const [missing, setMissing] = useState(false);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const ticker = query.trim().toUpperCase();
    if (!ticker) return;
    if (!tickers.includes(ticker)) { setMissing(true); return; }
    onSearch(ticker);
    setQuery('');
  };
  return (
    <form role="search" onSubmit={submit} className="relative w-full max-w-sm">
      <input value={query} onChange={e => { setQuery(e.target.value); setMissing(false); }} list="header-tickers"
        aria-label="Tìm mã chứng khoán" aria-invalid={missing} placeholder="Tìm mã chứng khoán"
        className="w-full rounded-md border border-[color:var(--nav-line)] bg-[var(--nav-input)] py-2 pl-4 pr-10 text-sm text-[color:var(--nav-fg)] placeholder:text-[color:var(--nav-muted)] focus:border-[#a729f5] focus:outline-none" />
      <datalist id="header-tickers">{tickers.map(t => <option key={t} value={t} />)}</datalist>
      <button type="submit" aria-label="Tìm" className="absolute right-3 top-1/2 -translate-y-1/2 text-[color:var(--nav-fg)]"><Search size={18} /></button>
      {missing && (
        <p role="alert" className="absolute left-0 top-full mt-1 rounded-md bg-[var(--nav-input)] px-3 py-1.5 text-xs text-[color:var(--nav-fg)] shadow-lg">
          Mã này chưa có trong watchlist nào.
        </p>
      )}
    </form>
  );
}

export default function Header({ activeTab, setActiveTab, tickers, onSearch, tools }: Props) {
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
        <TickerSearch tickers={tickers} onSearch={onSearch} />
        {tools}
      </div>
    </header>
  );
}
