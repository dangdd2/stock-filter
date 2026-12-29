import { NextResponse } from 'next/server';

export const revalidate = 86400;

/** Tên công ty theo mã, từ danh sách niêm yết của VNDirect. */
export async function GET() {
  try {
    const res = await fetch('https://api-finfo.vndirect.com.vn/v4/stocks?q=type:STOCK~status:LISTED&fields=code,companyName,floor&size=3000',
      { headers: { 'User-Agent': 'Mozilla/5.0' }, next: { revalidate: 86400 }, signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const j: { data?: { code: string; companyName?: string; floor?: string }[] } = await res.json();
    return NextResponse.json({
      names: Object.fromEntries((j.data ?? []).map(s => [s.code, s.companyName ?? ''])),
      floors: Object.fromEntries((j.data ?? []).map(s => [s.code, s.floor ?? ''])),
    });
  } catch (e) {
    console.warn('Không lấy được tên công ty', e);
    return NextResponse.json({ error: 'Không lấy được tên công ty' }, { status: 502 });
  }
}
