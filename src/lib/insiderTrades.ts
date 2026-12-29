// Giao dịch đã thực hiện của lãnh đạo và người liên quan, lấy từ CafeF.
import type { ChartEvent } from '@/lib/chartEvents';

export type CafefRow = Partial<{
  TransactionMan: string; TransactionManPosition: string; RelatedMan: string; RelatedManPosition: string;
  RealBuyVolume: number | string; RealSellVolume: number | string;
  RealEndDate: string; PublishedDate: string;
}>;

/** CafeF trả ngày dạng "/Date(ms)/", dd/MM/yyyy hoặc ISO. */
export function cafefDate(v?: string): string {
  if (!v) return '';
  const ms = v.match(/\/Date\((\d+)/)?.[1];
  if (ms) return new Date(Number(ms)).toLocaleDateString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' });
  const vn = v.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
  if (vn) return `${vn[3]}-${vn[2]}-${vn[1]}`;
  return /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : '';
}

export function fromCafef(rows: CafefRow[]): ChartEvent[] {
  return rows.flatMap((r, i) => {
    // chỉ giữ lãnh đạo (có chức vụ) và người liên quan tới lãnh đạo, bỏ quỹ, tổ chức
    const own = r.TransactionManPosition?.trim(), rel = r.RelatedManPosition?.trim();
    const date = cafefDate(r.RealEndDate) || cafefDate(r.PublishedDate);
    const name = r.TransactionMan?.trim();
    if (!name || !date || !(own || rel)) return [];
    const who = own ? `${name} (${own})` : `${name} (liên quan ${[r.RelatedMan?.trim(), rel].filter(Boolean).join(' - ')})`;
    return ([['buy', 'Mua', r.RealBuyVolume], ['sell', 'Bán', r.RealSellVolume]] as const).flatMap(([kind, verb, raw]) => {
      const volume = Number(String(raw ?? 0).replace(/,/g, ''));
      return volume > 0 ? [{ id: `${i}-${kind}-${date}`, date, kind, title: who, detail: `${verb}: ${volume.toLocaleString('vi-VN')} CP` }] : [];
    });
  });
}
