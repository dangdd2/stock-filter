// Thông tin & sự kiện doanh nghiệp: lấy từ VNDirect (API công khai, không chính thức) rồi phân loại theo tab.
export type EventKind = 'report' | 'document' | 'resolution' | 'governance' | 'article';

export interface CompanyEvent {
  id: string;
  date: string;          // YYYY-MM-DD
  time: string;          // HH:mm, rỗng nếu nguồn không có
  source: string;
  title: string;
  summary: string[];     // các ý cho tooltip
  url: string;
  docType?: string;      // Thường niên / Bản cáo bạch / Điều lệ
}

export type CompanyEvents = Record<EventKind, CompanyEvent[]>;

export interface RawNews {
  newsId: string; newsTitle?: string; newsAbstract?: string; newsContent?: string; newsDate: string; newsTime?: string;
  newsSource?: string; newsUrl?: string; attachments?: { name: string; url: string }[];
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

function decode(s: string): string {
  return s.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] !== '#') return ENTITIES[e.toLowerCase()] ?? m;
    const n = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
    return n >= 0 && n <= 0x10ffff ? String.fromCodePoint(n) : m;
  });
}

/** Toàn bộ chữ của công bố (tóm tắt + nội dung), không cắt ngắn. */
export const fullText = (r: RawNews) => decode(`${r.newsAbstract ?? ''} ${r.newsContent ?? ''}`.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();

function toLines(html: string): string[] {
  return decode(html.replace(/<\/(p|li|div)>|<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, ' '))
    .split('\n')
    .map(l => l.replace(/\s+/g, ' ').trim().replace(/^[-•+*]\s*/, ''))
    .filter(Boolean)
    .slice(0, 6)
    .map(l => (l.length > 280 ? `${l.slice(0, 277)}…` : l));
}

const isHttp = (u?: string): u is string => !!u && /^https?:\/\//i.test(u);

export function toEvent(r: RawNews, ticker: string): CompanyEvent {
  // ưu tiên file PDF nếu công bố đính kèm nhiều file
  const files = r.attachments?.filter(a => isHttp(a.url)) ?? [];
  const file = (files.find(a => /\.pdf($|\?)/i.test(a.url) || /\.pdf$/i.test(a.name ?? '')) ?? files[0])?.url;
  return {
    id: r.newsId,
    date: r.newsDate,
    time: (r.newsTime ?? '').slice(0, 5),
    source: r.newsSource || 'VNDirect',
    title: decode(r.newsTitle ?? '').trim(),
    summary: toLines(r.newsAbstract ?? ''),
    url: file ?? (isHttp(r.newsUrl) ? r.newsUrl : `https://dstock.vndirect.com.vn/tin-tuc/${ticker}/${r.newsId}`),
  };
}

function docType(title: string): string | null {
  const t = title.normalize('NFC').toLowerCase();
  if (t.includes('thường niên') && t.includes('báo cáo')) return 'Thường niên';
  if (t.includes('cáo bạch')) return 'Bản cáo bạch';
  if (t.includes('điều lệ') && !t.includes('vốn điều lệ')) return 'Điều lệ';
  return null;
}

export function classify(reports: CompanyEvent[], disclosures: CompanyEvent[]): CompanyEvents {
  const out: CompanyEvents = { report: reports, document: [], resolution: [], governance: [], article: disclosures };
  for (const e of disclosures) {
    const t = e.title.normalize('NFC').toLowerCase();
    const type = docType(e.title);
    if (/(tình hình quản trị|báo cáo quản trị)/.test(t)) out.governance.push(e);
    else if (t.includes('nghị quyết')) out.resolution.push(e);
    else if (type) out.document.push({ ...e, docType: type });
  }
  return out;
}
