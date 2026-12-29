// Rút con số cho dấu sự kiện: khối lượng bổ sung, mức cổ tức, doanh thu và EPS theo quý.
const vi = (n: number, d = 0) => n.toLocaleString('vi-VN', { maximumFractionDigits: d });
const toNumber = (s: string) => Number(s.replace(/[.,](?=\d{3}(?!\d))/g, '').replace(',', '.'));

const SHARES = /(\d{1,3}(?:[.,]\d{3})+|\d{4,})\s*(?:cp(?!\p{L})|cổ phiếu|cổ phần)/u;

/** Khối lượng giao dịch bổ sung; ưu tiên con số đi sau chữ "bổ sung" hoặc "số lượng". */
export function extraVolume(text: string): string {
  const t = text.normalize('NFC').toLowerCase();
  const at = t.search(/số lượng|khối lượng/);
  const raw = (at >= 0 ? t.slice(at).match(SHARES) : null)?.[1] ?? t.match(SHARES)?.[1];
  return raw ? `Giao dịch bổ sung - ${vi(toNumber(raw))} CP` : '';
}

/** Mức cổ tức: tiền (đồng/CP) hoặc cổ phiếu (tỷ lệ). */
export function dividendText(text: string): string {
  const t = text.normalize('NFC').toLowerCase();
  const year = t.match(/cổ tức[^.;]{0,30}?năm\s*(20\d\d)/)?.[1];
  const head = `Trả cổ tức${year ? ` năm ${year}` : ''}`;
  const parts: string[] = [];
  const cash = t.match(/(\d{1,3}(?:[.,]\d{3})+|\d{2,5})\s*(?:đồng|đ|vnđ)\s*(?:\/|trên|cho)?\s*(?:01|1|một)?\s*(?:cp(?!\p{L})|cổ phiếu|cổ phần)/u)?.[1];
  const cashRate = t.match(/(?:bằng )?tiền(?: mặt)?[^%;]{0,40}?(\d+(?:[.,]\d+)?)\s*%/)?.[1];
  if (cash) parts.push(`bằng tiền, ${vi(toNumber(cash))} đồng/CP`);
  // mệnh giá 10.000 đồng: tỷ lệ 7% tương đương 700 đồng/CP
  else if (cashRate) parts.push(`bằng tiền, ${vi(Number(cashRate.replace(',', '.')) * 100)} đồng/CP`);
  const stock = stockRatio(t);
  if (stock) parts.push(`bằng cổ phiếu, tỷ lệ ${stock}`);
  return parts.length ? `${head} ${parts.join('; ')}` : '';
}

/** Tỷ lệ cổ tức cổ phiếu: "100:15" hoặc "15%". */
function stockRatio(t: string): string {
  if (!/cổ tức[^.;]{0,60}bằng cổ phiếu|bằng cổ phiếu/.test(t)) return '';
  // "cổ đông sở hữu 100 cổ phiếu được nhận (thêm) 15 cổ phiếu mới"
  const got = t.match(/(\d[\d.]*)\s*(?:cổ phiếu|cp)[^.;:]{0,30}?(?:được )?nhận(?: thêm| về)?\s*(\d[\d.,]*)\s*(?:cổ phiếu|cp)/);
  if (got) return `${got[1]}:${got[2].replace(/[.,]$/, '')}`;
  const near = t.match(/bằng cổ phiếu[^;]{0,60}?(\d+(?:[.,]\d+)?\s*%|\d[\d.]*\s*:\s*\d+(?:[.,]\d+)?)/)?.[1];
  // công bố vừa trả tiền vừa trả cổ phiếu thì "tỷ lệ" đứng riêng không rõ là của phần nào
  const loose = /bằng tiền/.test(t) ? undefined : t.match(/tỷ lệ[^\d%]{0,60}?(\d+(?:[.,]\d+)?\s*%|\d[\d.]*\s*:\s*\d+(?:[.,]\d+)?)/)?.[1];
  return (near ?? loose ?? '').replace(/\s/g, '');
}

/** Công bố chưa có con số thì mượn của công bố khác cùng năm, cùng hình thức; vẫn không có thì nói rõ. */
export function fillDividends<T extends { kind: string; title: string; detail: string }>(events: T[]): T[] {
  const tag = (s: string) => {
    const t = s.normalize('NFC').toLowerCase();
    const year = t.match(/năm\s*(20\d\d)/)?.[1];
    const form = /bằng cổ phiếu/.test(t) ? 'cổ phiếu' : /bằng tiền/.test(t) ? 'tiền' : '';
    return { year, form };
  };
  const known = events.filter(e => e.kind === 'dividend' && e.detail);
  return events.map(e => {
    if (e.kind !== 'dividend' || e.detail) return e;
    const { year, form } = tag(e.title);
    if (!year || !form) return e;
    const other = known.find(k => { const o = tag(k.detail); return o.year === year && o.form === form; });
    const unit = form === 'tiền' ? 'mức chi' : 'tỷ lệ';
    return { ...e, detail: other?.detail ?? `Trả cổ tức năm ${year} bằng ${form}, công bố chưa ghi ${unit}` };
  });
}

/** Quý mà công bố BCTC nói tới, dạng "3/2026". Không ghi rõ quý thì trả về rỗng (tránh gắn nhầm số). */
export function reportQuarter(title: string): string {
  const m = title.normalize('NFC').toLowerCase().match(/quý\s*(iv|i{1,3}|[1-4])(?![\p{L}\d])[^\d]{0,12}(20\d\d)/u);
  if (!m) return '';
  return `${({ i: 1, ii: 2, iii: 3, iv: 4 } as Record<string, number>)[m[1]] ?? m[1]}/${m[2]}`;
}

export type Quarter = { date: Date; totalRevenue?: number; dilutedEPS?: number; basicEPS?: number };

/** "3/2026" → "BCTC Q3/2026: DT: … tỷ, EPS: … đ (+x% cùng kỳ)". */
export function quarterFigures(rows: Quarter[]): Map<string, string> {
  const key = (d: Date) => `${Math.floor(d.getUTCMonth() / 3) + 1}/${d.getUTCFullYear()}`;
  const by = new Map(rows.map(r => [key(r.date), r]));
  const out = new Map<string, string>();
  for (const [q, r] of by) {
    const [n, y] = q.split('/');
    const eps = r.dilutedEPS ?? r.basicEPS;
    const before = by.get(`${n}/${Number(y) - 1}`);
    const old = before?.dilutedEPS ?? before?.basicEPS;
    const parts: string[] = [];
    if (r.totalRevenue != null) parts.push(`DT: ${vi(r.totalRevenue / 1e9, 2)} tỷ`);
    if (eps != null) {
      const growth = old ? (eps - old) / Math.abs(old) * 100 : null;
      parts.push(`EPS: ${vi(eps)} đ${growth == null ? '' : ` (${growth > 0 ? '+' : ''}${vi(growth, 2)}% cùng kỳ)`}`);
    }
    if (parts.length) out.set(q, `BCTC Q${q}: ${parts.join(', ')}`);
  }
  return out;
}

/** Phát hành thêm: khối lượng, tỷ lệ quyền và giá, lấy được gì ghi nấy. */
export function issueText(text: string): string {
  const t = text.normalize('NFC').toLowerCase();
  const at = t.search(/số lượng[^.;]{0,30}(phát hành|chào bán)|phát hành thêm/);
  const volume = at >= 0 ? t.slice(at, at + 160).match(SHARES)?.[1] : undefined;
  const ratio = t.match(/tỷ lệ(?: thực hiện| phát hành| quyền)?[^\d%]{0,40}?(\d[\d.]*\s*:\s*\d+(?:[.,]\d+)?|\d+(?:[.,]\d+)?\s*%)/)?.[1];
  const price = t.match(/giá (?:phát hành|chào bán|bán)[^\d]{0,20}(\d{1,3}(?:[.,]\d{3})+)\s*(?:đồng|đ|vnđ)/)?.[1];
  const parts = [
    volume && `${vi(toNumber(volume))} CP`,
    ratio && `tỷ lệ ${ratio.replace(/\s/g, '')}`,
    price && `giá ${vi(toNumber(price))} đ/CP`,
  ].filter(Boolean);
  return parts.length ? `Phát hành thêm: ${parts.join(', ')}` : '';
}
