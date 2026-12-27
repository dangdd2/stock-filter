// Dữ liệu vĩ mô lấy tự động: Cục Thống kê (WordPress REST), FRED, World Bank.
export type Point = { m: string; v: number };
export type Indicator = { id: string; label: string; unit: string; points: Point[]; monthly?: boolean };
export type Source = { id: 'nso' | 'fx' | 'fred' | 'wb'; name: string; freq: string; error?: string; indicators: Indicator[] };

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
  ['core', 'Lạm phát cơ bản bình quân', '%', /[Ll]ạm phát cơ bản/, /[Ll]ạm phát cơ bản[^%]*?tăng ([\d.,]+)\s*%/],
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
  // Lạm phát của riêng tháng (không phải luỹ kế)
  const single = text.split(/(?<=\.)\s+(?=\p{Lu})/u).filter(s => /CPI|giá tiêu dùng/.test(s) && !cumulative.includes(s));
  for (const [id, base] of [['cpiYoy', 'cùng (?:kỳ|tháng) năm trước'], ['cpiMom', 'tháng trước']]) {
    const hit = single.map(s => s.match(new RegExp(`(tăng|giảm) ([\\d.,]+)\\s*% so với ${base}`))).find(Boolean);
    if (hit) out[id] = (hit[1] === 'giảm' ? -1 : 1) * num(hit[2]);
  }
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
  const rules = RULES.map(r => r.slice(0, 3) as string[]);
  const defs = [
    rules[0], ['cpiYoy', 'Lạm phát so cùng kỳ (CPI tháng)', '%'], ['cpiMom', 'CPI so tháng trước', '%'],
    ...rules.slice(1), ['balance', 'Cán cân thương mại', 'tỷ USD'],
  ];
  const data = defs.map(([id, label, unit]) => ({
    id, label, unit, monthly: id === 'cpiYoy' || id === 'cpiMom',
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

/* ── Tỷ giá: diễn biến 1 năm (Yahoo) và giá niêm yết hôm nay (Vietcombank) ── */
export function parseVcb(xml: string): { m: string; buy: number; sell: number } | null {
  const usd = xml.match(/<Exrate[^>]*CurrencyCode="USD"[^>]*>/)?.[0];
  const read = (k: string) => Number(usd?.match(new RegExp(`${k}="([\\d,.]+)"`))?.[1].replace(/,/g, ''));
  const buy = read('Transfer'), sell = read('Sell');
  return buy && sell ? { m: xml.match(/<DateTime>([^<]+)/)?.[1] ?? '', buy, sell } : null;
}

async function fx(): Promise<Indicator[]> {
  const [yahoo, vcb] = await Promise.allSettled([
    get('https://query1.finance.yahoo.com/v8/finance/chart/VND=X?range=1y&interval=1d').then(r => r.json()),
    get('https://portal.vietcombank.com.vn/Usercontrols/TVPortal.TyGia/pXML.aspx').then(r => r.text()),
  ]);
  const out: Indicator[] = [];
  if (vcb.status === 'fulfilled') {
    const q = parseVcb(vcb.value);
    if (q) out.push(
      { id: 'vcbSell', label: 'Vietcombank bán ra', unit: 'đ/USD', points: [{ m: q.m, v: q.sell }] },
      { id: 'vcbBuy', label: 'Vietcombank mua chuyển khoản', unit: 'đ/USD', points: [{ m: q.m, v: q.buy }] },
    );
  }
  if (yahoo.status === 'fulfilled') {
    const r = yahoo.value.chart.result[0];
    const close: (number | null)[] = r.indicators.quote[0].close;
    const points = (r.timestamp as number[]).flatMap((t, i) => {
      const v = close[i];
      return v ? [{ m: new Date(t * 1000).toISOString().slice(0, 10), v: Math.round(v) }] : [];
    });
    if (points.length) out.push({ id: 'usdvnd', label: 'USD/VND thị trường quốc tế, 1 năm', unit: 'đ/USD', points });
  }
  if (!out.length) throw new Error('Không lấy được tỷ giá');
  return out;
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
    { id: 'fx' as const, name: 'Tỷ giá USD/VND', freq: 'theo ngày', run: fx },
    { id: 'fred' as const, name: 'FRED (Fed St. Louis)', freq: 'theo ngày', run: fred },
    { id: 'wb' as const, name: 'World Bank', freq: 'theo năm', run: worldBank },
  ];
  return Promise.all(list.map(async ({ run, ...s }) => {
    try { return { ...s, indicators: await run() }; }
    catch (e) { return { ...s, indicators: [], error: e instanceof Error ? e.message : String(e) }; }
  }));
}
