import { NextResponse } from 'next/server';
import { fetchRSSFeed } from '@/lib/rss';

export const runtime = 'nodejs';
export const revalidate = 0;

export interface NewsArticle {
  id: string;
  title: string;
  url: string;
  source: string;
  sourceName: string;
  publishedAt: string;
  relativeTime: string;
  category: 'market' | 'stock' | 'macro' | 'world';
  ticker?: string;
  summary?: string;
}

// Direct RSS feeds — fetched straight from each publisher (no Google News proxy delay).
// Each publisher updates these feeds in near-realtime (TTL 5-15 min), much faster than
// waiting for Google News to crawl/index the article.
const RSS_FEEDS: Array<{
  key: string;
  name: string;
  feeds: Array<{ url: string; category: NewsArticle['category'] }>;
}> = [
  {
    key: 'cafef', name: 'CafeF',
    feeds: [
      { url: 'https://cafef.vn/thi-truong-chung-khoan.rss', category: 'stock'  },
      { url: 'https://cafef.vn/tai-chinh-ngan-hang.rss',     category: 'market' },
      { url: 'https://cafef.vn/vi-mo-dau-tu.rss',            category: 'macro'  },
    ],
  },
  {
    key: 'vietstock', name: 'Vietstock',
    feeds: [
      { url: 'https://vietstock.vn/830/chung-khoan/co-phieu.rss/', category: 'stock'  },
    ],
  },
  {
    key: 'tinnhanhchungkhoan', name: 'Tin Nhanh CK',
    feeds: [
      { url: 'https://www.tinnhanhchungkhoan.vn/chung-khoan.rss', category: 'stock'  },
      { url: 'https://www.tinnhanhchungkhoan.vn/thi-truong.rss',  category: 'market' },
    ],
  },
  {
    key: 'baodautu', name: 'Báo Đầu Tư',
    feeds: [
      { url: 'https://baodautu.vn/rss/chung-khoan.rss',   category: 'stock'  },
      { url: 'https://baodautu.vn/rss/tin-moi-nhat.rss',  category: 'market' },
    ],
  },
  {
    key: 'stockbiz', name: 'StockBiz',
    feeds: [
      { url: 'https://stockbiz.vn/rss/news.rss',   category: 'stock' },
      { url: 'https://stockbiz.vn/rss/market.rss', category: 'market' },
    ],
  },
  {
    key: 'vneconomy', name: 'VNEconomy',
    feeds: [
      { url: 'https://vneconomy.vn/chung-khoan.rss', category: 'stock' },
    ],
  },
  {
    key: 'vnbusiness', name: 'VnBusiness',
    feeds: [
      { url: 'https://vnbusiness.vn/rss/chung-khoan.rss', category: 'stock'  },
    ],
  },
];

export async function GET(req: Request): Promise<NextResponse> {
  const { searchParams } = new URL(req.url);
  const categoryFilter = searchParams.get('category') ?? 'all';
  const search         = (searchParams.get('q') ?? '').toLowerCase();

  const tasks: Promise<NewsArticle[]>[] = RSS_FEEDS.flatMap(src =>
    src.feeds.map(({ url, category }) => fetchRSSFeed(url, category, src.key, src.name))
  );

  const results = await Promise.allSettled(tasks);
  const all: NewsArticle[] = [];
  for (const r of results) {
    if (r.status === 'fulfilled') all.push(...r.value);
  }

  // Deduplicate by title prefix
  const seenTitles = new Set<string>();
  const dedupedByTitle = all.filter(a => {
    const k = a.title.slice(0, 50).toLowerCase();
    if (seenTitles.has(k)) return false;
    seenTitles.add(k);
    return true;
  });

  // Safety dedupe by id
  const seenIds = new Set<string>();
  const deduped = dedupedByTitle.filter(a => {
    if (seenIds.has(a.id)) return false;
    seenIds.add(a.id);
    return true;
  });

  // Apply filters
  const filtered = deduped.filter(a => {
    if (categoryFilter !== 'all' && a.category !== categoryFilter) return false;
    if (search && !a.title.toLowerCase().includes(search) && !(a.ticker?.toLowerCase() === search)) return false;
    return true;
  });

  filtered.sort((a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime());

  return NextResponse.json({ articles: filtered.slice(0, 100), fetchedAt: Date.now() });
}
