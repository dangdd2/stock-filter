"use client";

import { useEffect, useState } from 'react';
import { tone } from '@/lib/treemap';
import type { CryptoCoin, CryptoData } from '@/lib/crypto';

const VIEWS = [['h1', '1H'], ['h24', '24H'], ['d7', '7D'], ['volume', 'KLGD 24H']] as const;
type View = (typeof VIEWS)[number][0];

const num = (n: number, d = 2) => n.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
const price = (n: number) => `$${n >= 1 ? num(n) : n.toLocaleString('en-US', { maximumSignificantDigits: 4 })}`;
const bil = (n: number) => `$${num(n / 1e9)} Tỷ`;
const pct = (n: number | null) => (n == null ? '—' : `${n > 0 ? '+' : ''}${num(n)}%`);
// dưới 0,005% coi như đứng giá để không hiện "0.00%" màu đỏ/xanh
const color = (n: number | null) => tone(n == null || Math.abs(n) < 0.005 ? 0 : n);
const moodNote = (m: number) => (m < 25 ? 'Sợ hãi tột độ' : m < 45 ? 'Sợ hãi' : m <= 55 ? 'Trung tính' : m <= 75 ? 'Tham lam' : 'Tham lam tột độ');
const box = 'rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-2';

function Spark({ v }: { v: number[] }) {
  if (v.length < 2) return null;
  const min = Math.min(...v), span = Math.max(...v) - min || 1;
  return (
    <svg viewBox="0 0 100 30" preserveAspectRatio="none" className="ml-auto h-7 w-full max-w-28" aria-hidden="true">
      <polyline fill="none" stroke={tone(v[v.length - 1] - v[0])} strokeWidth="1.3" vectorEffect="non-scaling-stroke"
        points={v.map((x, i) => `${i / (v.length - 1) * 100},${28 - (x - min) / span * 26}`).join(' ')} />
    </svg>
  );
}

export default function CryptoPanel() {
  const [data, setData] = useState<CryptoData | null>(null);
  const [failed, setFailed] = useState(false);
  const [view, setView] = useState<View>('h24');

  useEffect(() => {
    let alive = true;
    const load = () => fetch('/api/crypto')
      .then(r => (r.ok ? r.json() : Promise.reject(r.status)))
      .then((j: CryptoData) => {
        if (!alive) return;
        // tổng quan / tâm lý lỗi tạm thời thì giữ số lần trước
        setData(old => ({ coins: j.coins, total: j.total ?? old?.total ?? null, mood: j.mood ?? old?.mood ?? null }));
        setFailed(false);
      })
      .catch(() => { if (alive) setFailed(true); });
    load();
    const id = setInterval(() => { if (!document.hidden) load(); }, 120_000);
    return () => { alive = false; clearInterval(id); };
  }, []);

  if (!data) return <p role="status" className={`${box} text-sm text-slate-400`}>{failed ? 'Không lấy được dữ liệu crypto. Hệ thống sẽ thử lại sau 2 phút.' : 'Đang tải...'}</p>;

  const { total, mood } = data;
  const byVolume = view === 'volume';
  const coins = byVolume ? [...data.coins].sort((a, b) => b.volume - a.volume) : data.coins;
  const change = (c: CryptoCoin) => (view === 'volume' ? c.h24 : c[view]);
  const shares = total ? ([['BTC', total.btc, '#ffa53a'], ['ETH', total.eth, '#3b9bff'], ['Khác', Math.max(0, 100 - total.btc - total.eth), '#64748b']] as const) : [];

  return (
    <section className="space-y-2 tabular-nums">
      <div className="grid grid-cols-[1fr_2.2fr_1fr] gap-2">
        <div className={box}>
          <p className="text-xs text-slate-400">Vốn hoá TT</p>
          <p className="text-sm font-bold">{total ? bil(total.cap) : '—'}</p>
          {total && <p className="text-xs" style={{ color: color(total.pct) }}>{pct(total.pct)}</p>}
        </div>
        <div className={box}>
          <p className="text-xs text-slate-400">Tỷ lệ vốn hoá</p>
          <p className="my-1 flex flex-wrap gap-x-1.5 text-xs font-semibold">
            {shares.map(([n, v, c]) => <span key={n}><span style={{ color: c }}>● </span>{n} {num(v)}%</span>)}
          </p>
          <span className="flex h-1.5 overflow-hidden rounded-full bg-slate-700">
            {shares.map(([n, v, c]) => <span key={n} style={{ width: `${v}%`, background: c }} />)}
          </span>
        </div>
        <div className={box}>
          <p className="text-xs text-slate-400">Chỉ số tâm lý</p>
          <p className="text-sm font-bold" style={{ color: tone((mood ?? 50) - 50) }}>{mood ?? '—'}</p>
          {mood != null && <p className="text-xs" style={{ color: tone(mood - 50) }}>{moodNote(mood)}</p>}
        </div>
      </div>

      <div className="inline-flex gap-1 rounded-lg border border-slate-700 p-0.5">
        {VIEWS.map(([id, label]) => (
          <button key={id} aria-pressed={view === id} onClick={() => setView(id)}
            className={`rounded-md px-3 py-1 text-xs font-semibold ${view === id ? 'bg-slate-700' : 'text-slate-400 hover:text-slate-200'}`}>{label}</button>
        ))}
      </div>

      <table className="w-full table-fixed text-xs">
        <thead className="bg-slate-800 text-slate-400">
          <tr className="[&>th]:px-1 [&>th]:py-2 [&>th]:font-medium">
            <th className="w-7 text-center">#</th><th className="text-left">Đồng tiền</th>
            <th className="w-[19%] text-right">Giá</th><th className="w-[14%] text-right">{byVolume ? '24H' : VIEWS.find(v => v[0] === view)![1]}</th>
            <th className="w-[21%] text-right">{byVolume ? 'KLGD' : 'Vốn hoá'}</th><th className="w-[19%] text-right">7 ngày</th>
          </tr>
        </thead>
        <tbody>
          {coins.map((c, i) => (
            <tr key={c.id} className="border-b border-slate-700 hover:bg-slate-800 [&>td]:px-1 [&>td]:py-1.5">
              <td className="text-center text-slate-400">{i + 1}</td>
              <td>
                <span className="flex items-center gap-2">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={c.image} alt="" width={22} height={22} loading="lazy" className="h-[22px] w-[22px] shrink-0 rounded-full" />
                  <span className="min-w-0"><b className="block truncate">{c.symbol}</b><span className="block truncate text-slate-400">{c.name}</span></span>
                </span>
              </td>
              <td className="text-right font-semibold">{price(c.price)}</td>
              <td className="text-right" style={{ color: color(change(c)) }}>{pct(change(c))}</td>
              <td className="text-right font-semibold">{bil(byVolume ? c.volume : c.cap)}</td>
              <td><Spark v={c.spark} /></td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="text-xs text-slate-500">Nguồn CoinGecko, chỉ số tâm lý từ alternative.me. Tự cập nhật mỗi 2 phút{failed && '; lần cập nhật gần nhất bị lỗi, đang hiện số cũ'}.</p>
    </section>
  );
}
