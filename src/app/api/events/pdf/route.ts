import { NextResponse, type NextRequest } from 'next/server';
import { isAllowedPdfUrl } from '@/lib/pdfHosts';

export const runtime = 'nodejs';

// Trả PDF dạng inline để hiển thị trong pop-up (nguồn gốc thường chặn iframe hoặc ép tải về).
export async function GET(req: NextRequest) {
  let url = req.nextUrl.searchParams.get('url') ?? '';
  try {
    for (let hop = 0; hop < 4; hop++) {
      if (!isAllowedPdfUrl(url)) break;
      const res = await fetch(url, { redirect: 'manual', headers: { 'User-Agent': 'Mozilla/5.0' }, cache: 'no-store', signal: AbortSignal.timeout(20_000) });
      const next = res.headers.get('location');
      if (res.status >= 300 && res.status < 400 && next) { url = new URL(next, url).href; continue; }
      if (!res.ok) break;
      if (Number(res.headers.get('content-length')) > 30_000_000) break;
      const body = await res.arrayBuffer();
      if (body.byteLength > 30_000_000 || new TextDecoder().decode(body.slice(0, 5)) !== '%PDF-') break;
      return new NextResponse(body, {
        headers: { 'Content-Type': 'application/pdf', 'Content-Disposition': 'inline', 'Cache-Control': 'private, max-age=3600' },
      });
    }
  } catch { /* rơi xuống thông báo lỗi */ }
  return new NextResponse('Không tải được file PDF. Hãy bấm "Mở file gốc".', { status: 502, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
}
