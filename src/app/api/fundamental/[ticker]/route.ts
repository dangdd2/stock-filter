import { NextResponse } from 'next/server';
import { loadStatements } from '@/lib/statements';
import { vndirectStatements } from '@/lib/vndirectStatements';

export async function GET(req: Request, { params }: { params: Promise<{ ticker: string }> }) {
  const ticker = (await params).ticker.toUpperCase();
  if (!/^[A-Z0-9]{3,10}$/.test(ticker)) return NextResponse.json({ error: 'Mã không hợp lệ' }, { status: 400 });
  try {
    return NextResponse.json(await loadStatements(ticker));
  } catch (e) {
    const error = e instanceof Error ? e.message : 'Không tải được BCTC';
    // ?duphong=1: chấp nhận bộ chỉ tiêu rút gọn từ VNDirect (chỉ trang Định giá dùng)
    if (new URL(req.url).searchParams.get('duphong') !== '1') return NextResponse.json({ error }, { status: 502 });
    try {
      return NextResponse.json({ ...(await vndirectStatements(ticker)), source: 'VNDirect' });
    } catch (other) {
      return NextResponse.json({ error: `${error}; ${other instanceof Error ? other.message : 'VNDirect lỗi'}` }, { status: 502 });
    }
  }
}
