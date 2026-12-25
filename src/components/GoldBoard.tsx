'use client';

import { useEffect, useState } from 'react';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { GoldData, PremiumPoint, ShopId } from '@/lib/gold';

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

  const card = 'rounded-xl border border-slate-700 bg-slate-800 p-4';
  if (!data) return <div className={`${card} text-sm text-slate-400`}>{error || 'Đang tải giá vàng…'}</div>;

  const world = data.worldVnd;
  const g = item ? gap(item.sell, world) : null;
  const max = Math.max(world, item?.sell ?? 0);
  const points = history?.key === key ? history.points : null;
  const pill = (on: boolean) => `px-3 py-1.5 rounded-lg text-xs border transition-colors ${on
    ? 'bg-amber-400 border-amber-400 text-slate-900 font-semibold' : 'border-slate-700 text-slate-300 hover:bg-slate-700'}`;

  return (
    <div className="space-y-3">
      {error && <p className="text-xs text-rose-400">{error}. Đang hiển thị số liệu lần trước.</p>}
      <section className={`${card} border-amber-500/40 grid gap-4 lg:grid-cols-[3fr_2fr]`}>
        <div className="space-y-3">
          <div className="flex items-center gap-4">
            <h2 className="text-lg font-bold text-amber-300 shrink-0">Giá vàng</h2>
            <select aria-label="Sản phẩm" value={item?.name ?? ''} onChange={e => setProduct(e.target.value)}
              className="flex-1 min-w-0 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm">
              {shop?.items.map((i, n) => <option key={n} value={i.name}>{shop.name} · {i.name}</option>)}
            </select>
          </div>
          <div className="rounded-lg border border-slate-700 p-3">
            <p className="text-xs text-slate-400">Vàng thế giới</p>
            <p><b className="text-2xl text-amber-300">{data.usdPerOz.toLocaleString('en-US', { maximumFractionDigits: 2 })}</b>
              <span className="text-xs text-slate-400"> $/oz</span> <span className="ml-2 text-sm">≈ {vnd(world)} đ/lượng</span></p>
          </div>
          {item && g && (
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-lg border border-slate-700 p-3">
                <p className="text-xs text-slate-400">Vàng trong nước (bán ra)</p>
                <p><b className="text-2xl text-amber-300">{vnd(item.sell)}</b><span className="text-xs text-slate-400"> đ/lượng</span></p>
              </div>
              <div className="rounded-lg border border-amber-400 p-3">
                <p className="text-xs text-slate-400">Chênh lệch ({g.pct}%)</p>
                <p className="text-sm">{word(g.diff)} <b className="text-2xl text-amber-300">{vnd(Math.abs(g.diff))}</b> đ/lượng</p>
              </div>
            </div>
          )}
        </div>
        {item && g && (
          <div className="self-center space-y-3 text-xs">
            {([['Thế giới', world, 'bg-amber-200'], ['Trong nước', item.sell, 'bg-amber-400']] as const).map(([label, v, color]) => (
              <div key={label}>
                <p className="mb-1 text-slate-400">{label}</p>
                <div className={`${color} rounded px-3 py-2 font-semibold text-slate-900 whitespace-nowrap`} style={{ width: `${(v / max) * 100}%` }}>{million(v)}</div>
              </div>
            ))}
            <p className="text-right font-semibold text-amber-300">{word(g.diff)} {million(Math.abs(g.diff))}</p>
          </div>
        )}
      </section>

      <div className="grid gap-3 xl:grid-cols-[4fr_5fr]">
        <section className={card}>
          <h3 className="font-bold text-amber-300">Diễn biến theo ngày</h3>
          <div className="my-2 flex flex-wrap gap-1">
            {RANGES.map(([label, d]) => <button key={d} onClick={() => setDays(d)} className={pill(days === d)}>{label}</button>)}
          </div>
          <p className="text-xs text-slate-400">Chênh lệch so với thế giới (%), {line.label}</p>
          <div className="h-80">
            {points?.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={points}>
                  <CartesianGrid stroke="#334155" vertical={false} />
                  <XAxis dataKey="date" tickFormatter={ddmm} minTickGap={32} tick={{ fontSize: 11, fill: '#94a3b8' }} />
                  <YAxis orientation="right" domain={['auto', 'auto']} unit="%" tick={{ fontSize: 11, fill: '#94a3b8' }} />
                  <Tooltip labelFormatter={d => ddmm(String(d))} formatter={v => [`${v}%`, 'Chênh lệch']}
                    contentStyle={{ background: '#0f172a', border: '1px solid #334155' }} />
                  <Area dataKey="premium" stroke="#fbbf24" strokeWidth={2} fill="#fbbf24" fillOpacity={0.12} isAnimationActive={false} />
                </AreaChart>
              </ResponsiveContainer>
            ) : <p className="pt-24 text-center text-sm text-slate-500">{points ? 'Chưa lấy được lịch sử giá. Thử lại sau.' : 'Đang tải…'}</p>}
          </div>
        </section>

        <section className={card}>
          <h3 className="font-bold text-amber-300">Bảng giá từng cửa hàng</h3>
          <div className="my-2 flex flex-wrap gap-1">
            {data.shops.map(s => (
              <button key={s.id} onClick={() => { setShopId(s.id); setProduct(''); }} className={pill(shopId === s.id)}>{s.name}</button>
            ))}
          </div>
          {shop?.error ? <p className="py-6 text-sm text-rose-400">{shop.error}</p> : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm whitespace-nowrap">
                <thead className="text-xs text-slate-400">
                  <tr className="[&>th]:p-2 [&>th]:text-right [&>th:first-child]:text-left">
                    <th>Sản phẩm</th><th>Mua vào (đ/lượng)</th><th>Bán ra (đ/lượng)</th><th>Chênh lệch thế giới</th>
                  </tr>
                </thead>
                <tbody>
                  {shop?.items.map((i, n) => {
                    const x = gap(i.sell, world);
                    return (
                      <tr key={n} className="border-t border-slate-700 tabular-nums [&>td]:p-2 [&>td]:text-right [&>td:first-child]:text-left">
                        <td>{i.name}</td><td>{i.buy ? vnd(i.buy) : '–'}</td><td className="font-bold">{vnd(i.sell)}</td>
                        <td className="text-amber-300">{word(x.diff)} {vnd(Math.abs(x.diff))} ({x.pct}%)</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          <p className="mt-2 text-xs text-slate-500">
            Tải lúc {new Date(data.updatedAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })} · Tỷ giá USD/VND {vnd(Math.round(data.usdVnd))}
          </p>
        </section>
      </div>
    </div>
  );
}
