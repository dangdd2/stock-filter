import { NextResponse } from 'next/server';
import { toEvent, type RawNews } from '@/lib/companyEvents';
import { noticeKind } from '@/lib/stockNotices';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type News = RawNews & { tagCodes?: string | string[] };

// Công bố mới nhất của toàn thị trường (không lọc theo mã)
export async function GET() {
  try {
    const res = await fetch(
      'https://api-finfo.vndirect.com.vn/v4/news?q=newsGroup:disclosure,rights_disclosure~locale:VN&sort=newsDate:desc~newsTime:desc&size=150',
      { headers: { 'User-Agent': 'Mozilla/5.0' }, cache: 'no-store', signal: AbortSignal.timeout(10_000) },
    );
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json: { data?: News[] } = await res.json();
    const items = (json.data ?? []).flatMap(r => {
      const tags = [r.tagCodes ?? []].flat().join(',').split(',');
      const ticker = r.newsTitle?.match(/^([A-Z0-9]{3})\s*:/)?.[1] ?? tags.find(t => /^[A-Z0-9]{3}$/.test(t));
      if (!ticker) return [];
      const event = toEvent(r, ticker);
      return [{ ticker, kind: noticeKind(event.title), event }];
    });
    return NextResponse.json({ items });
  } catch {
    return NextResponse.json({ error: 'Không tải được tin từ VNDirect' }, { status: 502 });
  }
}
