// ─────────────────────────────────────────────────────────────
// Dấu "!" Tin bất lợi cho Bảng xếp hạng.
// Nguồn: tiêu đề các tin RSS mới nhất (/api/market-news). Chỉ coi là "bất lợi" khi tiêu đề có
// từ khóa SỰ KIỆN xấu (vi phạm, đình chỉ, khởi tố, thua lỗ...), không phải từ chung như "giảm".
// Giới hạn: chỉ phủ các mã được nêu trong ~100 tin mới nhất; không có dấu ≠ không có tin xấu.
// ─────────────────────────────────────────────────────────────

export const ADVERSE_WINDOW_HOURS = 72;

export const ADVERSE_KEYWORDS = [
  'vi phạm', 'sai phạm', 'bị phạt', 'xử phạt', 'đình chỉ', 'cưỡng chế', 'khởi tố', 'bắt tạm giam',
  'diện cảnh báo', 'bị cảnh báo', 'diện kiểm soát', 'hạn chế giao dịch', 'hủy niêm yết',
  'phá sản', 'giải thể', 'mất khả năng thanh toán', 'chậm trả', 'chậm thanh toán',
  'thua lỗ', 'báo lỗ', 'lỗ ròng', 'lỗ nặng',
  'ý kiến ngoại trừ', 'từ chối đưa ra ý kiến', 'bị kiện', 'khởi kiện', 'tranh chấp',
] as const;

export interface AdverseArticle {
  title: string;
  url: string;
  source?: string;
  sourceName?: string;
  publishedAt: string;
  ticker?: string;
}

export interface AdverseHit {
  title: string;
  url: string;
  source: string;
  publishedAt: string;
}

export function isAdverseHeadline(title: string): boolean {
  const t = title.toLowerCase();
  return ADVERSE_KEYWORDS.some(k => t.includes(k));
}

/** Mỗi mã giữ tin bất lợi mới nhất trong cửa sổ ADVERSE_WINDOW_HOURS. */
export function pickAdverse(
  articles: AdverseArticle[],
  nowMs: number,
  windowHours = ADVERSE_WINDOW_HOURS,
): Map<string, AdverseHit> {
  const out = new Map<string, AdverseHit>();
  const maxAge = windowHours * 3600 * 1000;
  for (const a of articles) {
    if (!a.ticker || !isAdverseHeadline(a.title)) continue;
    const ts = Date.parse(a.publishedAt);
    if (!Number.isFinite(ts) || nowMs - ts > maxAge || ts > nowMs + 3600 * 1000) continue; // bỏ tin quá cũ hoặc giờ bất thường
    const key = a.ticker.toUpperCase();
    const prev = out.get(key);
    if (!prev || ts > Date.parse(prev.publishedAt)) {
      out.set(key, { title: a.title, url: a.url, source: a.sourceName ?? a.source ?? '', publishedAt: a.publishedAt });
    }
  }
  return out;
}
