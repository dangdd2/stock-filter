// Mã Yahoo của cổ phiếu Việt Nam: HOSE dùng đuôi .VN, trước đây HNX dùng .HN.
// Sau khi 299 mã HNX chuyển sang HOSE (28/12/2026), Yahoo có thể đổi sang .VN muộn hơn vài ngày,
// nên với nhóm mã này thử cả hai đuôi — chạy đúng cả trước lẫn sau khi Yahoo cập nhật.

import { HNX_TO_HOSE_SET } from '@/data/hnxToHose';

// Ghi nhớ đuôi đã chạy được (trong bộ nhớ của instance server) để các lần sau khỏi thử lại đuôi sai.
const learned = new Map<string, string>();

/** Các mã Yahoo cần thử, theo thứ tự ưu tiên. */
export function yahooSymbolCandidates(ticker: string): string[] {
  const t = ticker.trim().toUpperCase();
  if (!HNX_TO_HOSE_SET.has(t)) return [`${t}.VN`];
  const known = learned.get(t);
  const order = ['.VN', '.HN'];
  if (known) order.sort((a, b) => (a === known ? -1 : b === known ? 1 : 0));
  return order.map(s => `${t}${s}`);
}

export function rememberSymbol(ticker: string, symbol: string): void {
  const t = ticker.trim().toUpperCase();
  if (HNX_TO_HOSE_SET.has(t)) learned.set(t, symbol.slice(t.length));
}
