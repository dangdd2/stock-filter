// ─────────────────────────────────────────────────────────────
// Lấy dữ liệu nhiều mã theo từng đợt nhỏ (client).
// Trước đây 1 request duy nhất gọi cả 500 mã (~1.000 lệnh gọi Yahoo) nên chỉ cần timeout
// hoặc bị giới hạn là hỏng toàn bộ. Giờ: chunk nhỏ, chạy song song có giới hạn, mỗi chunk
// thử lại 1 lần; chunk nào hỏng thì chỉ mất các mã của chunk đó.
// ─────────────────────────────────────────────────────────────

import type { StockIndicatorResult } from '@/types';
import { getFeed } from '@/lib/feed';

export const CHUNK_SIZE = 50;
export const CHUNK_CONCURRENCY = 4;
const RETRY_DELAY_MS = 800;

export interface ChunkedResult {
  data: StockIndicatorResult[]; // giữ đúng thứ tự mã đã yêu cầu; mã của chunk lỗi bị bỏ qua
  total: number;                // tổng số mã yêu cầu
  failed: number;               // số mã thuộc các chunk không tải được
  firstError: string | null;    // lý do đầu tiên, ví dụ "HTTP 504"
}

export interface ChunkOptions {
  chunkSize?: number;
  concurrency?: number;
  retryDelayMs?: number;
  onProgress?: (soFar: StockIndicatorResult[]) => void; // gọi sau mỗi đợt tải xong
  fetchImpl?: (url: string) => Promise<Pick<Response, 'ok' | 'status' | 'json'>>;
}

async function fetchChunk(
  tickers: string[],
  fetchImpl: NonNullable<ChunkOptions['fetchImpl']>,
): Promise<StockIndicatorResult[]> {
  const res = await fetchImpl(`/api/stocks?tickers=${tickers.join(',')}&source=${getFeed()}`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const json: unknown = await res.json();
  if (!Array.isArray(json)) throw new Error('Phản hồi không hợp lệ');
  return json as StockIndicatorResult[];
}

export async function fetchStocksChunked(tickers: string[], opts: ChunkOptions = {}): Promise<ChunkedResult> {
  const {
    chunkSize = CHUNK_SIZE,
    concurrency = CHUNK_CONCURRENCY,
    retryDelayMs = RETRY_DELAY_MS,
    fetchImpl = (url: string) => fetch(url),
    onProgress,
  } = opts;

  const chunks: string[][] = [];
  for (let i = 0; i < tickers.length; i += chunkSize) chunks.push(tickers.slice(i, i + chunkSize));

  const results: StockIndicatorResult[][] = new Array(chunks.length).fill(null).map(() => []);
  let failed = 0;
  let firstError: string | null = null;
  let next = 0;

  const worker = async () => {
    for (;;) {
      const idx = next++;
      if (idx >= chunks.length) return;
      try {
        try {
          results[idx] = await fetchChunk(chunks[idx], fetchImpl);
        } catch {
          if (retryDelayMs > 0) await new Promise(r => setTimeout(r, retryDelayMs));
          results[idx] = await fetchChunk(chunks[idx], fetchImpl); // thử lại 1 lần
        }
        onProgress?.(results.flat());
      } catch (e) {
        failed += chunks[idx].length;
        if (firstError === null) firstError = e instanceof Error ? e.message : 'Lỗi không xác định';
      }
    }
  };

  await Promise.all(Array.from({ length: Math.min(concurrency, chunks.length) }, worker));
  return { data: results.flat(), total: tickers.length, failed, firstError };
}
