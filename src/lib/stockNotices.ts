// Thông báo "Sự kiện": công bố thông tin từ sở (cổ tức, ĐHĐCĐ, phát hành thêm...) của các mã đang theo dõi.
import type { CompanyEvent } from '@/lib/companyEvents';

export const NOTICE_DAYS = 7;
export const NOTICE_MAX_TICKERS = 60;

export const NOTICE_LABELS = {
  egm: 'ĐHĐCĐ bất thường',
  dividend: 'Cổ tức',
  agm: 'Họp ĐHĐCĐ',
  rights: 'Quyền & phát hành',
  status: 'Trạng thái giao dịch',
  insider: 'Giao dịch nội bộ',
  report: 'BCTC',
  other: 'Công bố khác',
} as const;

export type NoticeKind = keyof typeof NOTICE_LABELS;

export interface StockNotice {
  id: string;
  ticker: string;
  kind: NoticeKind;
  title: string;
  date: string;           // YYYY-MM-DD
  time: string;
  url: string;
  summary: string[];
  exDate: string | null;  // ngày GDKHQ dd/mm/yyyy, nếu nội dung có ghi
}

// Thứ tự quan trọng: luật đứng trước được ưu tiên
const RULES: [NoticeKind, RegExp][] = [
  ['egm', /(đại hội|đhđcđ|đhcđ)[^.;]*bất thường/],
  ['dividend', /cổ tức/],
  ['agm', /đại hội (đồng )?cổ đông|đhđcđ|đhcđ|lấy ý kiến cổ đông/],
  ['insider', /người nội bộ|người có liên quan|cổ đông lớn/],
  ['rights', /quyền mua|cổ phiếu thưởng|phát hành|hưởng quyền|đăng ký cuối cùng/],
  ['status', /cảnh báo|kiểm soát|hạn chế giao dịch|đình chỉ|tạm ngừng|niêm yết/],
  ['report', /báo cáo tài chính|bctc/],
];

export function noticeKind(title: string): NoticeKind {
  const t = title.normalize('NFC').toLowerCase();
  return RULES.find(([, re]) => re.test(t))?.[0] ?? 'other';
}

export function findExDate(text: string): string | null {
  const m = text.normalize('NFC').match(/(?:không hưởng quyền|GDKHQ)[^0-9]{0,40}(\d{1,2}[/-]\d{1,2}[/-]\d{4})/i);
  return m ? m[1].replace(/-/g, '/') : null;
}

export function toNotice(e: CompanyEvent, ticker: string): StockNotice {
  const title = e.title.replace(new RegExp(`^${ticker}\\s*[:\\-]\\s*`, 'i'), '');
  return {
    id: e.id, ticker, title, date: e.date, time: e.time, url: e.url, summary: e.summary,
    kind: noticeKind(title),
    exDate: findExDate([title, ...e.summary].join(' ')),
  };
}
