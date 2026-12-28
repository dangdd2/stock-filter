// Sự kiện gắn lên biểu đồ kỹ thuật, suy ra từ công bố thông tin (tiêu đề + tóm tắt).
import type { StockNotice } from '@/lib/stockNotices';

export type MarkKind = 'buy' | 'sell' | 'insider' | 'dividend' | 'report' | 'meeting';

export const MARKS: Record<MarkKind, { letter: string; label: string; color: string; top: boolean }> = {
  buy:      { letter: 'B', label: 'Nội bộ mua',          color: '#089981', top: true },
  sell:     { letter: 'S', label: 'Nội bộ bán',          color: '#f23645', top: true },
  insider:  { letter: 'N', label: 'Giao dịch nội bộ khác', color: '#64748b', top: true },
  dividend: { letter: 'D', label: 'Cổ tức, quyền',       color: '#c026d3', top: false },
  report:   { letter: 'F', label: 'BCTC',                color: '#16a34a', top: false },
  meeting:  { letter: 'H', label: 'Đại hội cổ đông',     color: '#2563eb', top: false },
};

export interface ChartEvent {
  id: string;
  date: string;   // YYYY-MM-DD, ngày công bố
  kind: MarkKind;
  title: string;
  detail: string; // "Đăng ký mua: 40.000 CP", có thể rỗng
  url: string;
}

/** Hướng và khối lượng giao dịch. Không xác định được, hoặc có cả mua lẫn bán, thì trả về 'insider'. */
export function insiderTrade(title: string, summary: string[]): { kind: 'buy' | 'sell' | 'insider'; detail: string } {
  const clean = (s: string) => s.normalize('NFC').toLowerCase().replace(/quyền mua|người mua|bên mua|bên bán/g, ' ');
  const side = (s: string) => {
    const buy = /(?<!\p{L})mua(?!\p{L})/u.test(s), sell = /(?<!\p{L})bán(?!\p{L})/u.test(s);
    return buy === sell ? null : buy ? 'buy' as const : 'sell' as const;
  };
  const head = clean(title), body = clean(summary.join(' '));
  const kind = side(head) ?? side(body);
  if (!kind) return { kind: 'insider', detail: '' };
  const verb = kind === 'buy' ? 'mua' : 'bán';
  const all = `${head} ${body}`;
  const qty = all.match(new RegExp(`(?<!\\p{L})${verb}(?!\\p{L})[^0-9;]{0,30}(\\d{1,3}(?:[.,]\\d{3})+|\\d+)\\s*(?:cp(?!\\p{L})|cổ phiếu|cổ phần)`, 'u'))?.[1];
  const stage = /đăng ký|dự kiến/.test(head) ? `Đăng ký ${verb}` : verb === 'mua' ? 'Mua' : 'Bán';
  return { kind, detail: qty ? `${stage}: ${Number(qty.replace(/[.,]/g, '')).toLocaleString('vi-VN')} CP` : stage };
}

export function toChartEvent(n: StockNotice): ChartEvent | null {
  const base = { id: n.id, date: n.date, title: n.title, url: n.url, detail: '' };
  if (n.kind === 'insider') return { ...base, ...insiderTrade(n.title, n.summary) };
  if (n.kind === 'report') return { ...base, kind: 'report' };
  if (n.kind === 'agm' || n.kind === 'egm') return { ...base, kind: 'meeting' };
  if (n.kind === 'dividend' || n.kind === 'rights') {
    return { ...base, kind: 'dividend', detail: n.exDate ? `GDKHQ: ${n.exDate}` : '' };
  }
  return null;
}
