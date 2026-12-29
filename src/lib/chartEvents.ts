// Sự kiện gắn lên biểu đồ kỹ thuật, suy ra từ công bố thông tin (tiêu đề + tóm tắt).
import type { StockNotice } from '@/lib/stockNotices';

export type MarkKind = 'buy' | 'sell';

export const MARKS: Record<MarkKind, { letter: string; label: string; color: string }> = {
  buy:  { letter: 'B', label: 'Lãnh đạo mua', color: '#089981' },
  sell: { letter: 'S', label: 'Lãnh đạo bán', color: '#f23645' },
};

export interface ChartEvent {
  id: string;
  date: string;   // YYYY-MM-DD
  kind: MarkKind;
  title: string;  // ai giao dịch
  detail: string; // "Mua: 40.000 CP"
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

/** Nguồn dự phòng khi CafeF lỗi: chỉ lấy công bố đã mua/bán (bỏ đăng ký, giao dịch không rõ hướng). */
export function toChartEvent(n: StockNotice): ChartEvent | null {
  if (n.kind !== 'insider') return null;
  const { kind, detail } = insiderTrade(n.title, n.summary);
  if (kind === 'insider' || /^Đăng ký/.test(detail)) return null;
  return { id: n.id, date: n.date, kind, title: n.title, detail };
}
