import { NextResponse } from 'next/server';
import { readSession } from '@/lib/foreignIntraday';

export const dynamic = 'force-dynamic';

export async function GET() {
  return NextResponse.json(await readSession());
}
