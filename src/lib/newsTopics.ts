// Chuyên mục của tab "AI cập nhật" và nguồn RSS tương ứng.
const cafef = (slug: string) => ['cafef', 'CafeF', `https://cafef.vn/${slug}.rss`] as const;

export const NEWS_FEEDS = {
  chungkhoan: [cafef('thi-truong-chung-khoan'), ['vietstock', 'Vietstock', 'https://vietstock.vn/830/chung-khoan/co-phieu.rss/'], ['tnck', 'Tin Nhanh CK', 'https://www.tinnhanhchungkhoan.vn/chung-khoan.rss']],
  quocte: [cafef('tai-chinh-quoc-te'), ['baodautu', 'Báo Đầu Tư', 'https://baodautu.vn/quoc-te.rss']],
  nganhang: [cafef('tai-chinh-ngan-hang'), ['baodautu', 'Báo Đầu Tư', 'https://baodautu.vn/ngan-hang--bao-hiem.rss']],
  vimo: [cafef('vi-mo-dau-tu')],
  doanhnghiep: [cafef('doanh-nghiep')],
  bds: [cafef('bat-dong-san'), ['baodautu', 'Báo Đầu Tư', 'https://baodautu.vn/thi-truong-dia-oc.rss']],
  thoisu: [cafef('xa-hoi'), ['baodautu', 'Báo Đầu Tư', 'https://baodautu.vn/thoi-su-dau-tu.rss']],
  crypto: [['blogtienao', 'Blogtienao', 'https://blogtienao.com/feed']],
} satisfies Record<string, ReadonlyArray<readonly [string, string, string]>>;

export type NewsTopic = keyof typeof NEWS_FEEDS;
export type TopicChoice = NewsTopic | 'mine' | 'all' | 'cbtt';

// Thứ tự khai báo cũng là thứ tự trong dropdown
export const TOPIC_LABELS: Record<TopicChoice, string> = {
  mine: 'Dành cho bạn', all: 'Tất cả', chungkhoan: 'Thị trường chứng khoán', quocte: 'Tài chính quốc tế',
  nganhang: 'Tài chính - ngân hàng', vimo: 'Kinh tế vĩ mô - Đầu tư', doanhnghiep: 'Doanh nghiệp',
  bds: 'Bất động sản', thoisu: 'Thời sự', crypto: 'Crypto', cbtt: 'Công bố thông tin',
};

export const isNewsTopic = (s: string): s is NewsTopic => Object.hasOwn(NEWS_FEEDS, s);
