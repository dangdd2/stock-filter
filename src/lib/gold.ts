import YahooFinance from 'yahoo-finance2';

export type ShopId = 'pnj' | 'btmc' | 'phuquy' | 'mihong';
export interface GoldItem { name: string; buy: number | null; sell: number }
export interface GoldShop { id: ShopId; name: string; items: GoldItem[]; error?: string }
export interface GoldData {
  usdPerOz: number; usdVnd: number; worldVnd: number; updatedAt: string; shops: GoldShop[];
}
export interface PremiumPoint { date: string; premium: number }

const OZ_PER_LUONG = 37.5 / 31.1034768;
const toVnd = (usdPerOz: number, usdVnd: number) => Math.round(usdPerOz * OZ_PER_LUONG * usdVnd);
const yahoo = new YahooFinance();

async function get(url: string) {
  const res = await fetch(url, {
    cache: 'no-store',
    signal: AbortSignal.timeout(10_000),
    headers: { 'User-Agent': 'Mozilla/5.0', 'Accept-Language': 'vi-VN,vi;q=0.9' },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.text();
}

const num = (s: unknown) => Number(String(s ?? '').replace(/[^\d]/g, '')) || 0;
const item = (name: string, buy: number, sell: number): GoldItem => ({ name, buy: buy || null, sell });
const cells = (tr: string) =>
  [...tr.matchAll(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi)].map(m => m[1].replace(/<[^>]*>|&nbsp;/g, ' ').replace(/\s+/g, ' ').trim());
const rows = (html: string, from: number) => {
  const end = html.indexOf('</table>', from);
  return html.slice(from, end < 0 ? undefined : end).match(/<tr\b[\s\S]*?<\/tr>/gi) ?? [];
};

const SHOPS: { id: ShopId; name: string; load: () => Promise<GoldItem[]> }[] = [
  {
    id: 'pnj', name: 'PNJ',
    // Nghìn đồng/chỉ → đồng/lượng
    load: async () => {
      const j = JSON.parse(await get('https://edge-api.pnj.io/ecom-frontend/v1/get-gold-price?zone=00'));
      return (j.data ?? []).map((r: Record<string, unknown>) =>
        item(String(r.tensp ?? r.masp), num(r.giamua) * 10_000, num(r.giaban) * 10_000));
    },
  },
  {
    id: 'btmc', name: 'Bảo Tín Minh Châu',
    // Qua giavang.org, nghìn đồng/lượng
    load: async () => {
      const html = await get('https://giavang.org/trong-nuoc/bao-tin-minh-chau/');
      return rows(html, Math.max(0, html.indexOf('table-bordered'))).flatMap(tr => {
        const td = cells(tr).slice(-3);
        return td.length === 3 && !/bạc/i.test(td[0]) && num(td[2]) ? [item(td[0], num(td[1]) * 1000, num(td[2]) * 1000)] : [];
      });
    },
  },
  {
    id: 'phuquy', name: 'Phú Quý',
    // Đồng/chỉ
    load: async () => {
      const html = await get('https://phuquygroup.vn/');
      return rows(html, html.indexOf('<table', html.indexOf('priceList'))).flatMap(tr => {
        const [name, buy, sell] = cells(tr);
        return sell && !/bạc/i.test(name) && num(sell) ? [item(name, num(buy) * 10, num(sell) * 10)] : [];
      });
    },
  },
  {
    id: 'mihong', name: 'Mi Hồng',
    // Đồng/chỉ
    load: async () => {
      const j = JSON.parse(await get('https://api.mihong.vn/v1/gold-prices?market=domestic'));
      return (Array.isArray(j) ? j : j.data ?? []).map((r: Record<string, unknown>) =>
        item(r.code === 'SJC' ? 'Vàng miếng SJC' : `Vàng ${r.code}`, Math.round(Number(r.buyingPrice) * 10), Math.round(Number(r.sellingPrice) * 10)));
    },
  },
];

export async function loadGold(): Promise<GoldData> {
  const [world, fx, ...results] = await Promise.allSettled([
    get('https://api.gold-api.com/price/XAU').then(t => Number(JSON.parse(t).price)),
    yahoo.quote('VND=X').then(q => Number(q.regularMarketPrice)),
    ...SHOPS.map(s => s.load()),
  ]);
  if (world.status !== 'fulfilled' || !world.value) throw new Error('Không lấy được giá vàng thế giới');
  if (fx.status !== 'fulfilled' || !fx.value) throw new Error('Không lấy được tỷ giá USD/VND');
  const shops = SHOPS.map(({ id, name }, i): GoldShop => {
    const r = results[i] as PromiseSettledResult<GoldItem[]>;
    const items = r.status === 'fulfilled' ? r.value.filter(x => x.sell > 0) : [];
    return items.length ? { id, name, items } : { id, name, items, error: `Chưa lấy được bảng giá ${name}. Thử lại sau ít phút.` };
  });
  return {
    usdPerOz: world.value, usdVnd: fx.value, worldVnd: toVnd(world.value, fx.value),
    updatedAt: new Date().toISOString(), shops,
  };
}

/** % chênh lệch giá bán trong nước so với thế giới theo ngày. `code` là mã của vang.today. */
export async function loadHistory(code: string, days: number): Promise<PremiumPoint[]> {
  const period1 = new Date(Date.now() - (days + 10) * 86_400_000);
  const daily = async (symbol: string) => {
    const r = await yahoo.chart(symbol, { period1, interval: '1d' });
    return r.quotes.flatMap(q => (q.close ? [[q.date.toISOString().slice(0, 10), q.close] as const] : []));
  };
  const [gold, fx, raw] = await Promise.all([
    daily('GC=F'), daily('VND=X'), get(`https://www.vang.today/api/prices?type=${code}&days=${days}`),
  ]);
  // Ngày nghỉ sàn: lấy phiên gần nhất trước đó
  const at = (s: (readonly [string, number])[], d: string) => s.findLast(p => p[0] <= d)?.[1];
  const history: { date: string; prices?: Record<string, { sell?: number }> }[] = JSON.parse(raw).history ?? [];
  return history.flatMap(h => {
    const sell = Number(h.prices?.[code]?.sell);
    const g = at(gold, h.date), r = at(fx, h.date);
    return sell && g && r ? [{ date: h.date, premium: +((sell / toVnd(g, r) - 1) * 100).toFixed(2) }] : [];
  }).sort((a, b) => a.date.localeCompare(b.date));
}
