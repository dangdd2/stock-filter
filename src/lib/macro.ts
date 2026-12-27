// Dữ liệu vĩ mô lấy tự động: Cục Thống kê (WordPress REST), FRED, World Bank.
export type Point = { m: string; v: number };
export type Indicator = { id: string; label: string; unit: string; points: Point[] };
export type Source = { id: 'nso' | 'fred' | 'wb'; name: string; freq: string; error?: string; indicators: Indicator[] };

const get = async (url: string, cache = true) => {
  const r = await fetch(url, {
    headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(45_000),
    ...(cache ? { next: { revalidate: 21_600 } } : { cache: 'no-store' as const }),
  });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r;
};

/* ── Cục Thống kê: đọc số luỹ kế từ lời văn báo cáo KTXH hằng tháng ── */
const num = (s: string) => Number(s.replace(/\./g, '').replace(',', '.'));

export const plain = (html: string) => html
  .replace(/<[^>]+>/g, ' ')
  .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
  .replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').normalize('NFC');

// [id, nhãn, đơn vị, câu phải chứa, mẫu lấy số]
const RULES: [string, string, string, RegExp, RegExp][] = [
  ['cpi', 'CPI bình quân', '%', /CPI|giá tiêu dùng/, /tăng ([\d.,]+)\s*%/],
  ['iip', 'Sản xuất công nghiệp (IIP)', '%', /IIP|sản xuất (toàn ngành )?công nghiệp/, /(?:[Tt]ính chung|\d+ tháng)[^%]*?tăng ([\d.,]+)\s*%/],
  ['retail', 'Bán lẻ & dịch vụ tiêu dùng', '%', /bán lẻ hàng h(óa|oá) và doanh thu dịch vụ/i, /tăng ([\d.,]+)\s*%/],
  ['export', 'Xuất khẩu', 'tỷ USD', /xuất khẩu/, /xuất khẩu hàng h(?:óa|oá) (?:sơ bộ |ước )?đạt ([\d.,]+) tỷ USD/],
  ['import', 'Nhập khẩu', 'tỷ USD', /nhập khẩu/, /(?<!xuất,? )(?<!Xuất,? )[Nn]hập khẩu hàng h(?:óa|oá) (?:sơ bộ |ước )?đạt ([\d.,]+) tỷ USD/],
  ['fdiReg', 'FDI đăng ký', 'tỷ USD', /đăng ký/, /(?:FDI|vốn đầu tư nước ngoài)[^%]*?đăng ký[^%]*?đạt ([\d.,]+) tỷ USD/],
  ['fdi', 'FDI thực hiện', 'tỷ USD', /thực hiện/, /(?:FDI|đầu tư trực tiếp nước ngoài)[^%]*?thực hiện[^%]*?đạt ([\d.,]+) tỷ USD/],
  ['public', 'Đầu tư công (vốn NSNN)', 'nghìn tỷ đ', /ngân sách [Nn]hà nước/, /[Vv]ốn đầu tư[^%]*?đạt ([\d.,]+) nghìn tỷ đồng/],
  ['newBiz', 'Doanh nghiệp đăng ký mới', 'nghìn', /doanh nghiệp/, /([\d.,]+) nghìn doanh nghiệp (?:đăng ký )?thành lập mới/],
  ['tourist', 'Khách quốc tế', 'triệu lượt', /khách quốc tế/i, /đạt (?:gần |hơn |khoảng )?([\d.,]+) triệu lượt/],
];

export function parseNso(text: string): Record<string, number> {
  const months = /(\d+|hai|ba|bốn|năm|sáu|bảy|tám|chín|mười|mười một) tháng (đầu )?(năm|\/)|cả năm/i;
  const rank = (s: string) => (months.test(s) ? 0 : 1);
  const cumulative = text.split(/(?<=\.)\s+(?=\p{Lu})/u)
    .filter(s => months.test(s) || /[Tt]ính chung|[Bb]ình quân/.test(s))
    .sort((a, b) => rank(a) - rank(b));
  const out: Record<string, number> = {};
  for (const [id, , , must, pick] of RULES) {
    const hit = cumulative.filter(s => must.test(s)).map(s => s.match(pick)).find(Boolean);
    if (hit) out[id] = num(hit[1]);
  }
  const bal = cumulative.map(s => s.match(/(nhập|xuất) siêu ([\d.,]+) tỷ USD/)).find(Boolean);
  if (bal) out.balance = (bal[1] === 'nhập' ? -1 : 1) * num(bal[2]);
  return out;
}

// Nội dung 26 báo cáo vượt giới hạn cache 2MB của Next nên nhớ tạm trong bộ nhớ 6 giờ
let nsoCache: { at: number; data: Indicator[] } | null = null;

async function nso(): Promise<Indicator[]> {
  if (nsoCache && Date.now() - nsoCache.at < 21_600_000) return nsoCache.data;
  const posts: { date: string; content: { rendered: string } }[] = await (await get(
    'https://www.nso.gov.vn/wp-json/wp/v2/posts?tags=727&per_page=26&orderby=date&_fields=date,content', false)).json();
  // Báo cáo công bố cuối tháng kỳ hoặc đầu tháng sau → lùi 10 ngày ra tháng của số liệu.
  // Bài mới ghi sau cùng nên đè bài cũ của cùng tháng.
  const byMonth = new Map<string, Record<string, number>>();
  for (const p of [...posts].reverse()) {
    const d = new Date(new Date(p.date).getTime() - 10 * 86_400_000);
    const m = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    byMonth.set(m, { ...byMonth.get(m), ...parseNso(plain(p.content.rendered)) });
  }
  const months = [...byMonth.keys()].sort();
  const defs = [...RULES.map(r => r.slice(0, 3) as string[]), ['balance', 'Cán cân thương mại', 'tỷ USD']];
  const data = defs.map(([id, label, unit]) => ({
    id, label, unit,
    points: months.flatMap(m => { const v = byMonth.get(m)![id]; return v === undefined ? [] : [{ m, v }]; }),
  })).filter(i => i.points.length);
  if (!data.length) throw new Error('Không đọc được chỉ tiêu nào từ báo cáo');
  nsoCache = { at: Date.now(), data };
  return data;
}

/* ── FRED: cận trên lãi suất Fed, giữ lại các ngày đổi lãi suất ── */
export function parseFred(csv: string): Point[] {
  const rows = csv.trim().split('\n').slice(1).map(l => l.split(','))
    .map(([m, v]) => ({ m, v: Number(v) })).filter(p => Number.isFinite(p.v));
  return rows.filter((p, i) => i === 0 || i === rows.length - 1 || p.v !== rows[i - 1].v);
}

async function fred(): Promise<Indicator[]> {
  const points = parseFred(await (await get('https://fred.stlouisfed.org/graph/fredgraph.csv?id=DFEDTARU&cosd=2022-01-01')).text());
  if (!points.length) throw new Error('CSV rỗng');
  return [{ id: 'fed', label: 'Lãi suất Fed (cận trên)', unit: '%', points }];
}

/* ── World Bank: chuỗi theo năm ── */
const WB: [string, string, string, string, number][] = [
  ['wbGdp', 'Tăng trưởng GDP', '%', 'NY.GDP.MKTP.KD.ZG', 1],
  ['wbCpi', 'Lạm phát CPI', '%', 'FP.CPI.TOTL.ZG', 1],
  ['wbLend', 'Lãi suất cho vay', '%', 'FR.INR.LEND', 1],
  ['wbCredit', 'Tín dụng tư nhân / GDP', '%', 'FS.AST.PRVT.GD.ZS', 1],
  ['wbPop', 'Dân số', 'triệu', 'SP.POP.TOTL', 1e-6],
  ['wbLabor', 'Lực lượng lao động', 'triệu', 'SL.TLF.TOTL.IN', 1e-6],
  ['wbJobless', 'Tỷ lệ thất nghiệp (ILO)', '%', 'SL.UEM.TOTL.ZS', 1],
];

async function worldBank(): Promise<Indicator[]> {
  const res = await Promise.allSettled(WB.map(async ([id, label, unit, code, scale]) => {
    const [, data] = await (await get(`https://api.worldbank.org/v2/country/VNM/indicator/${code}?format=json&mrnev=10`)).json();
    const points = (data as { date: string; value: number }[])
      .map(d => ({ m: d.date, v: Math.round(d.value * scale * 100) / 100 })).reverse();
    return { id, label, unit, points };
  }));
  const ok = res.flatMap(r => (r.status === 'fulfilled' && r.value.points.length ? [r.value] : []));
  if (!ok.length) throw new Error('Không lấy được chỉ số nào');
  return ok;
}

export async function loadMacro(): Promise<Source[]> {
  const list = [
    { id: 'nso' as const, name: 'Cục Thống kê', freq: 'luỹ kế theo tháng', run: nso },
    { id: 'fred' as const, name: 'FRED (Fed St. Louis)', freq: 'theo ngày', run: fred },
    { id: 'wb' as const, name: 'World Bank', freq: 'theo năm', run: worldBank },
  ];
  return Promise.all(list.map(async ({ run, ...s }) => {
    try { return { ...s, indicators: await run() }; }
    catch (e) { return { ...s, indicators: [], error: e instanceof Error ? e.message : String(e) }; }
  }));
}
