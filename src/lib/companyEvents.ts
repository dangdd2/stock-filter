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
  files: { name: string; url: string }[];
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
    files: files.map((a, i) => ({ name: a.name || `File ${i + 1}`, url: a.url })),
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

export interface SimplizeReport {
  id?: number | string; issueDate?: string; source?: string; title?: string; attachedLink?: string;
  recommend?: string; targetPrice?: number;
}

/** Báo cáo phân tích của nhiều công ty chứng khoán (Simplize). Bỏ bản ghi thiếu ngày, tên hoặc file. */
export function fromSimplize(r: SimplizeReport): CompanyEvent | null {
  const d = r.issueDate?.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
  if (!d || !r.title || !isHttp(r.attachedLink)) return null;
  const summary = [
    r.recommend ? `Khuyến nghị: ${r.recommend}` : '',
    r.targetPrice ? `Giá mục tiêu: ${r.targetPrice.toLocaleString('vi-VN')}` : '',
  ].filter(Boolean);
  return {
    id: `spz-${r.id ?? r.attachedLink}`, date: `${d[3]}-${d[2]}-${d[1]}`, time: '', source: r.source || 'Khác',
    title: decode(r.title).trim(), summary, url: r.attachedLink, files: [],
  };
}

/** Gộp hai nguồn, bỏ báo cáo trùng (cùng công ty, cùng ngày), mới nhất lên đầu. */
export function mergeReports(a: CompanyEvent[], b: CompanyEvent[]): CompanyEvent[] {
  const key = (e: CompanyEvent) => `${e.source.toUpperCase()}|${e.date}`;
  const seen = new Set(a.map(key));
  return [...a, ...b.filter(e => !seen.has(key(e)))].sort((x, y) => y.date.localeCompare(x.date));
}

/** "Mới nhất": ưu tiên mỗi công ty chứng khoán một báo cáo, còn chỗ mới lấy thêm. */
export function diverseLatest(list: CompanyEvent[], n = 10): CompanyEvent[] {
  const seen = new Set<string>();
  const first = list.filter(e => !seen.has(e.source) && !!seen.add(e.source)).slice(0, n);
  const rest = list.filter(e => !first.includes(e)).slice(0, n - first.length);
  return [...first, ...rest].sort((x, y) => y.date.localeCompare(x.date));
}
