// Đọc RSS, dùng chung cho /api/market-news và /api/ai-news.
import type { NewsArticle } from '@/app/api/market-news/route';

function relativeTime(dateStr: string): string {
  try {
    const diff = Date.now() - new Date(dateStr).getTime();
    const m = Math.floor(diff / 60000);
    if (m < 1)  return 'Vừa xong';
    if (m < 60) return `${m} phút trước`;
    const h = Math.floor(m / 60);
    if (h < 24) return `${h} giờ trước`;
    const d = Math.floor(h / 24);
    return `${d} ngày trước`;
  } catch { return ''; }
}

const IGNORE_TICKERS = new Set(['RSS','USD','VND','IPO','ETF','GDP','CPI','PPI','FED','IMF','WTO','SEC','PE','EPS','NAV','ROE','ROA','VN','DN','CP','CT','TT','HN','TP','PT','TP.HCM','HOSE','HNX']);

function extractTicker(title: string): string | undefined {
  const m = title.match(/\b([A-Z]{2,4})\b/g);
  return m?.find(t => !IGNORE_TICKERS.has(t) && t.length >= 2 && t.length <= 4);
}

function decodeEntities(s: string): string {
  return s.replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/&nbsp;/g,' ').replace(/<[^>]+>/g, '');
}

function extractTag(xml: string, tag: string): string {
  const m = xml.match(new RegExp(`<${tag}[^>]*><!\\[CDATA\\[([\\s\\S]*?)\\]\\]><\\/${tag}>|<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, 'i'));
  return (m?.[1] || m?.[2] || '').trim();
}

export async function fetchRSSFeed(
  url: string,
  category: NewsArticle['category'],
  sourceKey: string,
  sourceName: string,
): Promise<NewsArticle[]> {
  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
        'Accept': 'application/rss+xml,application/xml,text/xml,*/*',
        'Accept-Language': 'vi-VN,vi;q=0.9',
      },
      signal: AbortSignal.timeout(8000),
      next: { revalidate: 0 },
    });
    if (!res.ok) return [];
    const text = await res.text();

    const items: NewsArticle[] = [];
    const itemRegex = /<item[^>]*>([\s\S]*?)<\/item>/gi;
    let m: RegExpExecArray | null;

    while ((m = itemRegex.exec(text)) !== null && items.length < 30) {
      const block = m[1];
      const title   = decodeEntities(extractTag(block, 'title'));
      const link    = extractTag(block, 'link') || extractTag(block, 'guid');
      const pubDate = extractTag(block, 'pubDate') || extractTag(block, 'dc:date');

      if (!title || !link) continue;

      const published = pubDate ? new Date(pubDate).toISOString() : new Date().toISOString();
      items.push({
        id: `${sourceKey}_${Buffer.from(link).toString('base64url')}`,
        title: title.trim(),
        url: link.trim(),
        source: sourceKey,
        sourceName,
        publishedAt: published,
        relativeTime: relativeTime(published),
        category,
        ticker: extractTicker(title),
        summary: decodeEntities(decodeEntities(extractTag(block, 'description'))).replace(/\s+/g, ' ').trim().slice(0, 500),
      });
    }
    return items;
  } catch { return []; }
}
