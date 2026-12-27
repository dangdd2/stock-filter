// Nguồn chỉ trả số khối ngoại CỘNG DỒN tại thời điểm gọi, nên máy chủ tự ghi lại mỗi phút để vẽ được đường trong phiên.
// Có FINHAY_API_KEY thì lấy từ Finhay, không thì lấy VNDirect.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

export type ForeignPoint = { t: number; buy: number; sell: number }; // t: giây trong ngày (giờ VN), tiền: tỷ đồng
export type ForeignSession = { date: string; points: ForeignPoint[] };

const FILE = path.join(process.cwd(), '.cache', 'foreign-intraday.json');
let session: ForeignSession | null = null;

export async function readSession(): Promise<ForeignSession> {
  session ??= await readFile(FILE, 'utf8').then(s => JSON.parse(s) as ForeignSession).catch(() => ({ date: '', points: [] }));
  return session;
}

async function totals(date: string): Promise<{ buy: number; sell: number } | null> {
  const key = process.env.FINHAY_API_KEY;
  const url = key
    ? 'https://open-api.fhsc.com.vn/market/indices/VNINDEX/trading/foreign'
    : `https://api-finfo.vndirect.com.vn/v4/foreigns?q=tradingDate:${date}&size=3000`;
  const res = await fetch(url, { headers: key ? { 'X-FH-APIKEY': key } : { 'User-Agent': 'Mozilla/5.0' }, cache: 'no-store', signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const j = await res.json();
  if (key) return j.data?.date === date ? { buy: j.data.buy.total.value / 1e9, sell: j.data.sell.total.value / 1e9 } : null;
  const rows: { floor?: string; type?: string; buyVal?: number; sellVal?: number }[] = (j.data ?? []).filter((r: { floor?: string; type?: string }) => r.floor === 'HOSE' && r.type !== 'INDEX');
  return { buy: rows.reduce((s, r) => s + (r.buyVal ?? 0), 0) / 1e9, sell: rows.reduce((s, r) => s + (r.sellVal ?? 0), 0) / 1e9 };
}

/** Ghi một điểm nếu đang trong giờ giao dịch và số đã thay đổi. */
export async function recordForeign() {
  const vn = new Date(Date.now() + 7 * 3600_000);
  const day = vn.getUTCDay(), t = vn.getUTCHours() * 3600 + vn.getUTCMinutes() * 60;
  if (day === 0 || day === 6 || t < 9 * 3600 || t > 15 * 3600 + 300) return;
  const date = vn.toISOString().slice(0, 10);
  const now = await totals(date);
  if (!now || (!now.buy && !now.sell)) return;
  const cur = await readSession();
  if (cur.date !== date) session = { date, points: [] };
  const points = session!.points, last = points[points.length - 1];
  if (last && (last.t >= t || (last.buy === now.buy && last.sell === now.sell))) return;
  points.push({ t: Math.min(t, 15 * 3600), ...now });
  await mkdir(path.dirname(FILE), { recursive: true });
  await writeFile(FILE, JSON.stringify(session));
}
