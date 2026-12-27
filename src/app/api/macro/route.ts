import { NextResponse } from 'next/server';
import { loadMacro } from '@/lib/macro';

export const dynamic = 'force-dynamic';

export async function GET() {
  return NextResponse.json(await loadMacro());
}
