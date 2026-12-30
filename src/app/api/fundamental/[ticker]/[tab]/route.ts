import { NextResponse } from 'next/server';
import { BASE, get } from '@/lib/vietcapFigures';

const cafef = (file: string, t: string) =>
  `https://cafef.vn/du-lieu/Ajax/PageNew/DataHistory/${file}.ashx?Symbol=${t}&StartDate=&EndDate=&PageIndex=1&PageSize=200`;

const SOURCES: Record<string, (t: string) => string> = {
  profile: t => `${BASE}/${t}`,
  holders: t => `${BASE}/${t}/shareholder`,
  valuation: t => `${BASE}/${t}/statistics-financial`,
  intraday: t => `https://dchart-api.vndirect.com.vn/dchart/history?symbol=${t}&resolution=1&from=${Math.floor(Date.now() / 1000) - 4 * 86400}&to=${Math.floor(Date.now() / 1000)}`,
  company: t => `https://api-finfo.vndirect.com.vn/v4/company_profiles?q=code:${t}`,
  market: () => `https://dchart-api.vndirect.com.vn/dchart/history?symbol=VNINDEX&resolution=D&from=${Math.floor(Date.now() / 1000) - 400 * 86400}&to=${Math.floor(Date.now() / 1000)}`,
  insider: t => cafef('GDCoDong', t),
  foreign: t => cafef('GDKhoiNgoai', t),
  prop: t => cafef('GDTuDoanh', t),
  docs: t => `https://api-finfo.vndirect.com.vn/v4/news?q=tagCodes:${t}~newsGroup:disclosure,rights_disclosure~locale:VN&sort=newsDate:desc~newsTime:desc&size=1000`,
};

export async function GET(_req: Request, { params }: { params: Promise<{ ticker: string; tab: string }> }) {
  const { ticker, tab } = await params;
  const t = ticker.toUpperCase();
  if (!/^[A-Z0-9]{3,10}$/.test(t) || !Object.hasOwn(SOURCES, tab)) return NextResponse.json({ error: 'Yêu cầu không hợp lệ' }, { status: 400 });
  try {
    return NextResponse.json({ data: await get<unknown>(SOURCES[tab](t)) });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'Không tải được dữ liệu' }, { status: 502 });
  }
}
