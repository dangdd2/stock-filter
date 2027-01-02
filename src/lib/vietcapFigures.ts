// Doanh thu, LNST, EPS theo quý từ Vietcap IQ (API công khai, không chính thức; cách gọi theo thư viện vnstock-js).
export const BASE = 'https://iq.vietcap.com.vn/api/iq-insight-service/v1/company';
const HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
  Accept: 'application/json',
  Origin: 'https://trading.vietcap.com.vn',
  Referer: 'https://trading.vietcap.com.vn/',
};

export type Field = { field: string; titleVi?: string; fullTitleVi?: string; level?: number };
export type Row = Record<string, unknown> & { yearReport?: number; lengthReport?: number };

// Xếp theo ưu tiên: doanh nghiệp thường, ngân hàng, chứng khoán, bảo hiểm
export const WANTED = {
  revenue: [/^doanh thu thuần/, /^tổng thu nhập hoạt động/, /^doanh thu hoạt động$|^cộng doanh thu hoạt động/, /^doanh thu/],
  profit: [/(lợi nhuận|cổ đông)[^.]*công ty mẹ/, /^(lãi\/\(lỗ\) thuần|lợi nhuận( thuần)?) sau thuế/],
  eps: [/lãi cơ bản trên cổ phiếu|\beps\b/],
};

export const clean = (s?: string) => (s ?? '').normalize('NFC').toLowerCase().replace(/^\s*[a-e]\.\s*/, '').replace(/^[\s\d.ivx\-–]+(?=\p{L})(?<=[.\-–\s])/u, '').trim();
const vi = (n: number, d = 0) => n.toLocaleString('vi-VN', { maximumFractionDigits: d });

/** "2/2026" → "BCTC Q2/2026: DT: … tỷ, LNST: … tỷ (±% cùng kỳ), EPS: … đ". */
export function vietcapFigures(fields: Field[], rows: Row[]): Map<string, string> {
  const find = (patterns: RegExp[]) => {
    for (const re of patterns) {
      const hit = fields.find(f => re.test(clean(f.titleVi)) || re.test(clean(f.fullTitleVi)));
      if (hit) return hit.field;
    }
    return undefined;
  };
  const keys = { revenue: find(WANTED.revenue), profit: find(WANTED.profit), eps: find(WANTED.eps) };
  const by = new Map(rows.filter(r => r.lengthReport && r.lengthReport <= 4).map(r => [`${r.lengthReport}/${r.yearReport}`, r]));
  const read = (r: Row | undefined, key?: string) => (r && key && typeof r[key] === 'number' && r[key] !== 0 ? (r[key] as number) : null);
  const growth = (now: number, old: number | null) =>
    old == null ? '' : ` (${now > old ? '+' : ''}${vi((now - old) / Math.abs(old) * 100, 2)}% cùng kỳ)`;

  const out = new Map<string, string>();
  for (const [q, r] of by) {
    const before = by.get(`${r.lengthReport}/${Number(r.yearReport) - 1}`);
    const revenue = read(r, keys.revenue), profit = read(r, keys.profit), eps = read(r, keys.eps);
    const parts: string[] = [];
    if (revenue != null) parts.push(`DT: ${vi(revenue / 1e9, 2)} tỷ`);
    if (profit != null) parts.push(`LNST: ${vi(profit / 1e9, 2)} tỷ${growth(profit, read(before, keys.profit))}`);
    if (eps != null) parts.push(`EPS: ${vi(eps)} đ${growth(eps, read(before, keys.eps))}`);
    if (parts.length) out.set(q, `BCTC Q${q}: ${parts.join(', ')}`);
  }
  return out;
}

export async function get<T>(url: string): Promise<T> {
  const call = () => fetch(url, { headers: HEADERS, cache: 'no-store', signal: AbortSignal.timeout(8_000) });
  let res = await call();
  // 502/503/504 thường chỉ là lỗi tạm của nguồn: thử lại tối đa 2 lần
  for (let i = 1; i <= 2 && [502, 503, 504].includes(res.status); i++) {
    await new Promise(done => setTimeout(done, 500 * i));
    res = await call();
  }
  if (!res.ok) throw new Error(`Vietcap trả lỗi ${res.status}`);
  const json = await res.json();
  return (json?.data ?? json) as T;
}

export async function vietcapQuarters(ticker: string): Promise<Map<string, string>> {
  const [metrics, statement] = await Promise.all([
    get<{ INCOME_STATEMENT?: Field[] }>(`${BASE}/${ticker}/financial-statement/metrics`),
    get<{ quarters?: Row[] }>(`${BASE}/${ticker}/financial-statement?section=INCOME_STATEMENT&period=Q`),
  ]);
  const out = vietcapFigures(metrics.INCOME_STATEMENT ?? [], statement.quarters ?? []);
  if (!out.size) throw new Error(`Không đọc được số liệu Vietcap (${statement.quarters?.length ?? 0} quý, ${metrics.INCOME_STATEMENT?.length ?? 0} chỉ tiêu)`);
  return out;
}
