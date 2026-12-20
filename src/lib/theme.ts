// Giao diện sáng / tối. Mặc định tối (giao diện gốc của app), lưu lựa chọn trên trình duyệt.
// Thuộc tính data-theme trên <html> được đặt sớm bởi THEME_INIT_SCRIPT (layout.tsx) để không bị chớp.

export type Theme = 'dark' | 'light';

export const THEME_KEY = 'vn_stock_theme';

/** Chạy inline trong <head> trước khi vẽ trang. */
export const THEME_INIT_SCRIPT =
  `try{var t=localStorage.getItem('${THEME_KEY}');document.documentElement.dataset.theme=t==='light'?'light':'dark';}` +
  `catch(e){document.documentElement.dataset.theme='dark';}`;

const listeners = new Set<() => void>();

export function subscribeTheme(cb: () => void): () => void {
  listeners.add(cb);
  return () => { listeners.delete(cb); };
}

export function getTheme(): Theme {
  if (typeof document === 'undefined') return 'dark';
  return document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';
}

export const getServerTheme = (): Theme => 'dark';

export function setTheme(t: Theme): void {
  document.documentElement.dataset.theme = t;
  try { localStorage.setItem(THEME_KEY, t); } catch { /* quota / chế độ riêng tư */ }
  listeners.forEach(cb => cb());
}
