// Sự kiện gắn lên biểu đồ kỹ thuật, suy ra từ công bố thông tin (tiêu đề + tóm tắt).
import type { StockNotice } from '@/lib/stockNotices';
import { dividendText, extraVolume, reportQuarter } from '@/lib/eventFigures';

export type MarkKind = 'buy' | 'sell' | 'meeting' | 'extra' | 'dividend' | 'report';

export const MARKS: Record<MarkKind, { letter: string; label: string; color: string; top: boolean }> = {
  buy:     { letter: 'B', label: 'Nội bộ / cổ đông lớn mua',       color: '#089981', top: true },
  sell:    { letter: 'S', label: 'Nội bộ / cổ đông lớn bán',       color: '#f23645', top: true },
  meeting: { letter: 'E', label: 'ĐHĐCĐ',              color: '#2563eb', top: false },
  extra:   { letter: 'S', label: 'Giao dịch bổ sung',  color: '#ea580c', top: false },
  dividend: { letter: 'D', label: 'Cổ tức',          color: '#c026d3', top: false },
  report:  { letter: 'F', label: 'Lợi nhuận quý (BCTC)',               color: '#16a34a', top: false },
};

export interface ChartEvent {
  id: string;
  date: string;   // YYYY-MM-DD
  kind: MarkKind;
  title: string;  // ai giao dịch
  detail: string; // "Mua: 40.000 CP"
  url?: string;   // file công bố, để tự đọc khi chưa tách được số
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

// cổ phiếu phát hành thêm được đưa vào giao dịch
const EXTRA = /(giao dịch|niêm yết)[^.;]{0,40}bổ sung|bổ sung[^.;]{0,20}(niêm yết|đăng ký giao dịch)|thay đổi (đăng ký )?niêm yết/;

/** Sự kiện từ công bố VNDirect. Mua/bán ở đây chỉ là nguồn dự phòng khi CafeF lỗi (bỏ đăng ký, không rõ hướng). */
export function toChartEvent(n: StockNotice): ChartEvent | null {
  const base = { id: n.id, date: n.date, title: n.title, detail: '', url: n.url };
  if (n.kind === 'agm' || n.kind === 'egm') return { ...base, kind: 'meeting' };
  if (n.kind === 'insider') {
    const { kind, detail } = insiderTrade(n.title, n.summary);
    return kind === 'insider' || /^Đăng ký/.test(detail) ? null : { ...base, kind, detail };
  }
  const text = [n.title, ...n.summary].join('. ');
  if (EXTRA.test(n.title.normalize('NFC').toLowerCase())) return { ...base, kind: 'extra', detail: extraVolume(text) };
  if (n.kind === 'dividend') return { ...base, kind: 'dividend', detail: dividendText(text) };
  return n.kind === 'report' ? { ...base, kind: 'report' } : null;
}

/**
 * Sự kiện được vẽ. Mặc định đáy biểu đồ chỉ có lợi nhuận quý (mỗi quý một dấu);
 * `all` bật lại mọi công bố: ĐHĐCĐ, cổ tức, giao dịch bổ sung, giải trình, hợp đồng kiểm toán...
 */
export function visibleEvents(list: ChartEvent[], off: MarkKind[], all: boolean): ChartEvent[] {
  const on = list.filter(e => !off.includes(e.kind));
  if (all) return on;
  const quarters = new Map<string, ChartEvent>();
  for (const e of on) {
    const q = e.kind === 'report' ? reportQuarter(e.title) : '';
    if (!q) continue;
    // ưu tiên công bố đã có số, rồi tới công bố sớm nhất của quý
    const best = quarters.get(q);
    if (!best || (!best.detail && e.detail) || (!!best.detail === !!e.detail && e.date < best.date)) quarters.set(q, e);
  }
  return [...on.filter(e => MARKS[e.kind].top), ...quarters.values()];
}
