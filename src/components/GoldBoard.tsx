'use client';

import { useEffect, useState } from 'react';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Playfair_Display } from 'next/font/google';
import { Share2 } from 'lucide-react';
import type { GoldData, PremiumPoint, ShopId } from '@/lib/gold';
import css from './GoldBoard.module.css';

const serif = Playfair_Display({ subsets: ['latin', 'vietnamese'], weight: '700' });
const Info = ({ text }: { text: string }) => <span tabIndex={0} title={text} aria-label={text} className={css.info}>i</span>;

const RANGES = [['1 tuần', 7], ['1 tháng', 30], ['3 tháng', 90], ['6 tháng', 180], ['1 năm', 365]] as const;
const vnd = (n: number) => n.toLocaleString('en-US');
const million = (n: number) => `${(n / 1e6).toFixed(1)} triệu`;
const ddmm = (d: string) => `${d.slice(8)}/${d.slice(5, 7)}`;
const gap = (sell: number, world: number) => ({ diff: sell - world, pct: ((sell / world - 1) * 100).toFixed(2) });
const word = (diff: number) => (diff >= 0 ? 'Cao hơn' : 'Thấp hơn');

/** Chuỗi lịch sử gần nhất với sản phẩm đang chọn. */
function series(shop: ShopId, product: string) {
  if (/sjc/i.test(product) && !/nhẫn/i.test(product)) return { code: 'SJL1L10', label: 'vàng miếng SJC' };
  if (shop === 'pnj') return { code: 'PQHN24NTT', label: 'nhẫn 24K PNJ Hà Nội' };
  if (shop === 'btmc') return { code: 'BT9999NTT', label: 'nhẫn 9999 Bảo Tín Minh Châu' };
  return { code: 'SJ9999', label: 'nhẫn SJC 9999' };
}

export default function GoldBoard() {
  const [data, setData] = useState<GoldData | null>(null);
  const [error, setError] = useState('');
  const [shopId, setShopId] = useState<ShopId>('pnj');
  const [product, setProduct] = useState('');
  const [days, setDays] = useState<number>(90);
  const [history, setHistory] = useState<{ key: string; points: PremiumPoint[] } | null>(null);

  const [shared, setShared] = useState('');

  useEffect(() => {
    const load = () => fetch('/api/gold').then(async r => {
      const j = await r.json();
      if (!r.ok) throw new Error(j.error);
      setData(j); setError('');
    }).catch(e => setError(e.message));
    load();
    const timer = setInterval(load, 5 * 60_000);
    return () => clearInterval(timer);
  }, []);

  const shop = data?.shops.find(s => s.id === shopId);
  const item = shop?.items.find(i => i.name === product)
    ?? shop?.items.find(i => /999|nhẫn/i.test(i.name)) ?? shop?.items[0];
  const line = series(shopId, item?.name ?? '');
  const key = `${line.code}:${days}`;

  useEffect(() => {
    let stale = false;
    const [code, d] = key.split(':');
    fetch(`/api/gold?history=${code}&days=${d}`)
      .then(r => (r.ok ? r.json() : []))
      .catch(() => [])
      .then(points => { if (!stale) setHistory({ key, points }); });
    return () => { stale = true; };
  }, [key]);

  if (!data) return <div className={`${css.board} ${css.panel} text-sm`}>{error || 'Đang tải giá vàng…'}</div>;

  const world = data.worldVnd;
  const g = item ? gap(item.sell, world) : null;
  const max = Math.max(world, item?.sell ?? 0);
  const points = history?.key === key ? history.points : null;
  const tab = (on: boolean) => `${css.tab} ${on ? css.on : ''}`;
  const title = `${css.title} ${serif.className}`;

  const share = async () => {
    if (!item || !g) return;
    const text = `${shop?.name} · ${item.name}: ${vnd(item.sell)} đ/lượng, ${word(g.diff).toLowerCase()} thế giới ${vnd(Math.abs(g.diff))} đ (${g.pct}%)`;
    try {
      if (navigator.share) await navigator.share({ text, url: location.href });
      else { await navigator.clipboard.writeText(`${text}\n${location.href}`); setShared('Đã sao chép'); setTimeout(() => setShared(''), 2000); }
    } catch { /* người dùng đóng hộp chia sẻ */ }
  };

  return (
    <div className={`${css.board} space-y-3`}>
      {error && <p className="text-xs text-rose-400">{error}. Đang hiển thị số liệu lần trước.</p>}
      <section className={`${css.panel} ${css.hero} grid gap-5 lg:grid-cols-[3fr_2fr]`}>
        <div className="space-y-3">
          <div className="flex items-center gap-4">
            <h2 className={`${title} shrink-0`}>Giá vàng</h2>
            <select aria-label="Sản phẩm" value={item?.name ?? ''} onChange={e => setProduct(e.target.value)}
              className={`${css.box} flex-1 min-w-0 text-sm font-semibold`}>
              {shop?.items.map((i, n) => <option key={n} value={i.name} className="bg-slate-900">{shop.name} · {i.name}</option>)}
            </select>
          </div>
          <div className={css.box}>
            <p className={`${css.soft} text-sm`}>Vàng thế giới<Info text="Giá XAU/USD quy đổi ra đồng/lượng theo tỷ giá USD/VND" /></p>
            <p><b className={`${css.big} ${serif.className}`}>{data.usdPerOz.toLocaleString('en-US', { maximumFractionDigits: 2 })}</b>
              <span className={`${css.soft} text-xs`}> $/oz</span> <span className="ml-2 text-sm">≈ {vnd(world)} đ/lượng</span></p>
          </div>
          {item && g && (
            <div className="grid gap-3 sm:grid-cols-2">
              <div className={css.box}>
                <p className={`${css.soft} text-sm`}>Vàng trong nước<Info text="Giá bán ra của sản phẩm đang chọn" /></p>
                <p><b className={`${css.big} ${serif.className}`}>{vnd(item.sell)}</b><span className={`${css.soft} text-xs`}> đ/lượng</span></p>
              </div>
              <div className={`${css.box} ${css.gap}`}>
                <p className={`${css.soft} text-sm`}>Chênh lệch ({g.pct}%)</p>
                <p className="text-sm">{word(g.diff)} <b className={`${css.big} ${serif.className}`}>{vnd(Math.abs(g.diff))}</b> đ/lượng</p>
              </div>
            </div>
          )}
        </div>
        {item && g && (
          <div className="self-center space-y-3 text-sm">
            <button onClick={share} className={`${css.box} ml-auto flex items-center gap-2 font-semibold`}>
              <Share2 size={16} />{shared || 'Chia sẻ'}
            </button>
            {([['Thế giới', world, css.world], ['Trong nước', item.sell, css.local]] as const).map(([label, v, color]) => (
              <div key={label}>
                <p className={`${css.soft} mb-1`}>{label}</p>
                <div className="relative">
                  <div className={`${css.bar} ${color}`} style={{ width: `${(v / max) * 100}%` }}>{million(v)}</div>
                  {v === max && v !== Math.min(world, item.sell) && (
                    <div className={`${css.hatch} absolute inset-y-0 right-0 rounded-r`} style={{ width: `${(Math.abs(g.diff) / max) * 100}%` }} />
                  )}
                </div>
              </div>
            ))}
            <p className={`${css.gold} text-right font-bold`}>{word(g.diff)} {million(Math.abs(g.diff))}</p>
          </div>
        )}
      </section>

      <div className="grid gap-3 xl:grid-cols-[4fr_5fr]">
        <section className={css.panel}>
          <h3 className={title}>Diễn biến theo ngày<Info text="Phần trăm giá bán trong nước cao hơn giá thế giới quy đổi, theo từng ngày" /></h3>
          <div className={`${css.seg} my-2`}>
            {RANGES.map(([label, d]) => <button key={d} onClick={() => setDays(d)} className={tab(days === d)}>{label}</button>)}
          </div>
          <p className={`${css.soft} text-xs`}>Chênh lệch so với thế giới (%), {line.label}</p>
          <div className="h-80">
            {points?.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={points}>
                  <defs>
                    <linearGradient id="goldFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0" stopColor="#e8c468" stopOpacity={0.35} />
                      <stop offset="1" stopColor="#e8c468" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="var(--line)" vertical={false} />
                  <XAxis dataKey="date" tickFormatter={ddmm} minTickGap={32} tick={{ fontSize: 11, fill: 'var(--soft)' }} axisLine={false} tickLine={false} />
                  <YAxis orientation="right" domain={['auto', 'auto']} unit="%" tick={{ fontSize: 11, fill: 'var(--soft)' }} axisLine={false} tickLine={false} />
                  <Tooltip labelFormatter={d => ddmm(String(d))} formatter={v => [`${v}%`, 'Chênh lệch']}
                    contentStyle={{ background: 'var(--panel)', border: '1px solid var(--gold)', borderRadius: 8 }} />
                  <Area dataKey="premium" stroke="var(--gold)" strokeWidth={2} fill="url(#goldFill)" isAnimationActive={false} />
                </AreaChart>
              </ResponsiveContainer>
            ) : <p className="pt-24 text-center text-sm text-slate-500">{points ? 'Chưa lấy được lịch sử giá. Thử lại sau.' : 'Đang tải…'}</p>}
          </div>
        </section>

        <section className={css.panel}>
          <h3 className={title}>Bảng giá từng cửa hàng</h3>
          <div className="my-2 flex flex-wrap gap-1">
            {data.shops.map(s => (
              <button key={s.id} onClick={() => { setShopId(s.id); setProduct(''); }} className={`${tab(shopId === s.id)} ${css.shop}`}>{s.name}</button>
            ))}
          </div>
          {shop?.error ? <p className="py-6 text-sm text-rose-400">{shop.error}</p> : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm whitespace-nowrap">
                <thead className={`${css.soft} text-xs`}>
                  <tr className="[&>th]:p-2 [&>th]:text-right [&>th:first-child]:text-left">
                    <th>Sản phẩm</th><th>Mua vào (đ/lượng)</th><th>Bán ra (đ/lượng)</th><th>Chênh lệch thế giới</th>
                  </tr>
                </thead>
                <tbody>
                  {shop?.items.map((i, n) => {
                    const x = gap(i.sell, world);
                    return (
                      <tr key={n} className="border-t border-(--line) tabular-nums [&>td]:px-2 [&>td]:py-3.5 [&>td:first-child]:font-bold [&>td]:text-right [&>td:first-child]:text-left">
                        <td>{i.name}</td><td>{i.buy ? vnd(i.buy) : '–'}</td><td className="font-bold">{vnd(i.sell)}</td>
                        <td className={`${css.gold} font-bold`}>{word(x.diff)} {vnd(Math.abs(x.diff))} ({x.pct}%)</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          <p className="mt-2 text-xs opacity-60">
            Tải lúc {new Date(data.updatedAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })} · Tỷ giá USD/VND {vnd(Math.round(data.usdVnd))}
          </p>
        </section>
      </div>
    </div>
  );
}
