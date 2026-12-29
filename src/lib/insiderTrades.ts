// Giao dịch đã thực hiện của người nội bộ, người liên quan và cổ đông lớn là cá nhân, lấy từ CafeF.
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

// quỹ, công ty không liên quan tới lãnh đạo thì bỏ
const ORG = /công ty|ctcp|tnhh|quỹ|ngân hàng|tập đoàn|fund|limited|ltd|pte|inc\b|capital|investment|holdings?|jsc|gmbh|b\.v/i;

export function fromCafef(rows: CafefRow[]): ChartEvent[] {
  return rows.flatMap((r, i) => {
    // cổ đông lớn là cá nhân có thể không có chức vụ (vd. người nhà của cổ đông), vẫn phải giữ
    const own = r.TransactionManPosition?.trim(), rel = r.RelatedManPosition?.trim();
    const related = r.RelatedMan?.trim();
    const date = cafefDate(r.RealEndDate) || cafefDate(r.PublishedDate);
    const name = r.TransactionMan?.trim();
    if (!name || !date || (!own && !rel && ORG.test(name))) return [];
    const link = [related, rel].filter(Boolean).join(' - ');
    const who = own ? `${name} (${own})` : link ? `${name} (liên quan ${link})` : name;
    return ([['buy', 'Mua', r.RealBuyVolume], ['sell', 'Bán', r.RealSellVolume]] as const).flatMap(([kind, verb, raw]) => {
      const volume = Number(String(raw ?? 0).replace(/,/g, ''));
      return volume > 0 ? [{ id: `${i}-${kind}-${date}`, date, kind, title: who, detail: `${verb}: ${volume.toLocaleString('vi-VN')} CP` }] : [];
    });
  });
}
