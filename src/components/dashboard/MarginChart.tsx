'use client';
import { useEffect, useState } from 'react';
import { Bar, CartesianGrid, ComposedChart, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

type Data = { quarters: { q: string; margin: number; equity: number; ratio: number; firms: number }[]; index: { t: number; c: number }[] };

const num = (v: number, d = 0) => v.toLocaleString('vi-VN', { maximumFractionDigits: d });
const day = (t: number) => new Date(t * 1000).toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });
// đầu quý của nhãn "Q1/2024", tính bằng giây
const start = (q: string) => Date.UTC(Number(q.slice(3)), (Number(q[1]) - 1) * 3, 1) / 1000;
const short = (q: string) => `${q.slice(0, 3)}${q.slice(5)}`;
const tip = { color: '#0f172a' };

export default function MarginChart() {
  const [data, setData] = useState<Data | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let alive = true;
    fetch('/api/margin').then(r => (r.ok ? r.json() : Promise.reject()))
      .then((d: Data) => { if (alive) setData(d); })
      .catch(() => { if (alive) setFailed(true); });
    return () => { alive = false; };
  }, []);

  const first = data ? start(data.quarters[0].q) : 0;
  const index = data?.index.filter(p => p.t >= first) ?? [];
  const last = data?.quarters.at(-1);

  return (
    <section className="rounded-xl border border-slate-700 bg-slate-800 p-3">
      <h2 className="text-center font-bold">Margin toàn thị trường</h2>
      {!data ? <p className="py-10 text-center text-sm text-slate-400">{failed ? 'Không lấy được dữ liệu margin. Tải lại trang để thử lại.' : 'Đang cộng báo cáo tài chính các công ty chứng khoán…'}</p> : <>
        {/* hai biểu đồ chừa lề trái, phải bằng nhau để trục thời gian thẳng hàng */}
        {index.length ? <ResponsiveContainer width="100%" height={220}>
          <LineChart data={index} margin={{ top: 8, right: 0, bottom: 0, left: 0 }}>
            <CartesianGrid vertical={false} strokeOpacity={0.15} />
            <XAxis dataKey="t" type="number" domain={[first, 'dataMax']} hide />
            <YAxis width={56} fontSize={11} domain={['auto', 'auto']} tickFormatter={v => num(v)} />
            <YAxis yAxisId="space" orientation="right" width={48} tick={false} axisLine={false} />
            <Tooltip labelFormatter={t => day(Number(t))} formatter={v => num(Number(v), 2)} contentStyle={tip} />
            <Line dataKey="c" name="VN-Index" stroke="#818cf8" strokeWidth={1.5} dot={false} isAnimationActive={false} />
          </LineChart>
        </ResponsiveContainer> : <p className="py-6 text-center text-sm text-slate-400">Không lấy được VN-Index.</p>}
        <ResponsiveContainer width="100%" height={240}>
          <ComposedChart data={data.quarters} margin={{ top: 8, right: 0, bottom: 0, left: 0 }}>
            <CartesianGrid vertical={false} strokeOpacity={0.15} />
            <XAxis dataKey="q" fontSize={11} tickFormatter={short} />
            <YAxis width={56} fontSize={11} tickFormatter={v => `${num(v / 1000)}K`} />
            <YAxis yAxisId="pct" orientation="right" width={48} fontSize={11} domain={['auto', 'auto']} tickFormatter={v => `${num(v)}%`} />
            <Tooltip formatter={(v, name) => (String(name).startsWith('Tỷ lệ') ? `${num(Number(v), 1)}%` : `${num(Number(v))} tỷ`)} contentStyle={tip} />
            <Legend />
            <Bar dataKey="margin" name="Dư nợ cho vay" fill="#f0106a" maxBarSize={22} />
            <Bar dataKey="equity" name="Vốn chủ sở hữu" fill="#4353b8" maxBarSize={22} />
            <Line yAxisId="pct" dataKey="ratio" name="Tỷ lệ cho vay/VCSH" type="monotone" stroke="#22c55e" strokeWidth={2} dot={false} />
          </ComposedChart>
        </ResponsiveContainer>
        <p className="text-[11px] text-slate-500">Cộng khoản mục cho vay (chủ yếu là margin) trên BCTC quý của {last?.firms} công ty chứng khoán có cổ phiếu trên sàn, đến {last && short(last.q)}. Công ty chưa lên sàn không được tính nên số thấp hơn toàn thị trường. Nguồn: Vietcap, VNDirect hoặc Yahoo.</p>
      </>}
    </section>
  );
}
