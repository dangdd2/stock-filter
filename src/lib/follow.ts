// Danh sách mã đang theo dõi ở tab Cơ hội, dùng chung giữa bảng và chuông.
const KEY = 'opportunity-follow';
const EVENT = 'opportunity-follow-change';
const EMPTY: string[] = [];
let cache: { raw: string | null; list: string[] } = { raw: null, list: EMPTY };

/** Trả về cùng một mảng khi dữ liệu không đổi (yêu cầu của useSyncExternalStore). */
export function getFollow(): string[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw !== cache.raw) cache = { raw, list: JSON.parse(raw ?? '[]') };
  } catch { /* hỏng dữ liệu hoặc bị chặn: giữ danh sách đang có */ }
  return cache.list;
}
export const getServerFollow = () => EMPTY;

export function toggleFollow(ticker: string) {
  const list = getFollow();
  const next = list.includes(ticker) ? list.filter(x => x !== ticker) : [...list, ticker];
  cache = { raw: JSON.stringify(next), list: next };
  try { localStorage.setItem(KEY, cache.raw!); } catch { /* quota */ }
  window.dispatchEvent(new Event(EVENT));
}

export function subscribeFollow(onChange: () => void) {
  window.addEventListener(EVENT, onChange);
  window.addEventListener('storage', onChange);
  return () => { window.removeEventListener(EVENT, onChange); window.removeEventListener('storage', onChange); };
}
