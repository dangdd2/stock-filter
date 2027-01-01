'use client';
import { useEffect, useState, type ReactNode } from 'react';
import { CartesianGrid, Line, LineChart, PolarAngleAxis, PolarGrid, PolarRadiusAxis, Radar, RadarChart, ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis, ZAxis, LabelList, Legend } from 'recharts';
import type { BankRow } from '@/app/api/bank-industry/route';
import { bankMetrics, RADAR } from '@/lib/bank';
import { label, type Data } from '@/lib/fundamental';
import type { StockChartData } from '@/lib/stockApi';
import { Card, type S } from './FundamentalCharts';
import { Valuation } from './FundamentalRisk';

type N = number | null;
const Box = ({ title, children }: { title: ReactNode; children: ReactNode }) => (
  <figure className="min-w-0 bg-[#140c2c] p-2"><figcaption className="mb-1 text-center font-bold">{title}</figcaption><div className="h-72">{children}</div></figure>
);
const Wait = ({ text }: { text: string }) => <p className="grid h-full place-content-center text-center text-sm text-slate-400">{text}</p>;
const key = (q: string) => { const [a, y] = q.slice(1).split('/'); return Number(y) * 4 + Number(a); };

export default function BankCharts({ ticker, data, bars }: { ticker: string; data: Data; bars: StockChartData[] }) {
  const [industry, setIndustry] = useState<BankRow[] | string>('Đang tải số liệu toàn ngành…');
  const [by, setBy] = useState<'deposits' | 'loans'>('deposits');
  const [bad, setBad] = useState<'npl' | 'g3' | 'g4' | 'g5'>('npl');
  useEffect(() => {
    fetch('/api/bank-industry').then(r => r.json()).then(j => setIndustry(j.banks ?? String(j.error))).catch(() => setIndustry('Không tải được số liệu ngành.'));
  }, []);

  const m = bankMetrics(data);
  const quarters = data.income.rows.slice(-11).map(r => label(r).replace('/20', '.'));
  const bar = (name: string, values: N[]): S => ({ name, values, unit: 'tỷ' });
  const line = (name: string, values: N[], right = false): S => ({ name, values, type: 'line', right, unit: '%' });
  const cards: [string, S[]][] = [
    ['Tổng tài sản & Nợ/TTS', [bar('Tổng tài sản', m.assets), bar('Vốn chủ sở hữu', m.equity), line('Nợ/TTS', m.debtRatio, true)]],
    ['Cho vay & Tiền gửi khách hàng', [bar('Cho vay khách hàng', m.loans), bar('Tiền gửi khách hàng', m.deposits), line('Tăng trưởng cho vay', m.loanGrowth, true), line('Tăng trưởng tiền gửi', m.depositGrowth, true)]],
    ['Hiệu quả TTM', [line('ROEA TTM', m.roe), line('ROAA TTM', m.roa), line('NIM TTM (ước tính)', m.nim), line('CIR TTM', m.cir)]],
    ['Thu nhập TTM', [bar('Thu nhập lãi thuần TTM', m.niiTtm), bar('LNST TTM', m.profitTtm), line('Tăng trưởng TNLT', m.niiGrowth, true), line('Tăng trưởng LNST', m.profitGrowth, true)]],
    ['Nợ xấu từng nhóm', [bar('Nợ nhóm 3', m.g3), bar('Nợ nhóm 4', m.g4), bar('Nợ nhóm 5', m.g5), line('Tỷ lệ nợ xấu', m.nplRatio, true)]],
    ['Tỷ lệ bao phủ nợ xấu LLR', [line('LLR', m.llr), line('LDR thuần', m.ldr)]],
  ];

  const banks = typeof industry === 'string' ? [] : industry;
  const periods = [...new Set(banks.flatMap(b => Object.keys(b.quarters)))].sort((a, b) => key(a) - key(b)).slice(-4);
  // tổng ngành chỉ cộng các mã đủ số liệu ở mọi quý, để đường không nhảy do thiếu mã
  const full = banks.filter(b => periods.every(p => b.quarters[p]?.npl != null));
  const totals = periods.map(p => ({ q: p, ...Object.fromEntries(([['Nợ nhóm 3', 'g3'], ['Nợ nhóm 4', 'g4'], ['Nợ nhóm 5', 'g5'], ['Tổng nợ xấu', 'npl']] as const).map(([n, k]) => [n, full.length ? Math.round(full.reduce((s, b) => s + (b.quarters[p][k] ?? 0), 0)) : null])) }));
  const latest = data.income.rows.length ? label(data.income.rows.at(-1)!) : '';
  const i = data.income.rows.length - 1;
  // điểm radar = thứ hạng phần trăm trong ngành, cùng quý
  const radar = RADAR.map(([name, k, low]) => {
    const mine = m[k][i];
    const others = banks.map(b => b.quarters[latest]?.[k]).filter((v): v is number => v != null);
    return { name, score: mine == null || !others.length ? null : Math.round((others.filter(v => (low ? v >= mine : v <= mine)).length / others.length) * 100) };
  });
  const dots = banks.flatMap(b => {
    const r = b.quarters[latest], size = r?.[by], growth = r?.[by === 'deposits' ? 'depositGrowth' : 'loanGrowth'];
    return size == null || growth == null ? [] : [{ ticker: b.ticker, x: Number(growth.toFixed(1)), y: Math.round(size / 1000) }];
  });
  const select = 'bg-[#262a3b] px-2 py-1 text-sm';
  const status = typeof industry === 'string' ? industry : `Chưa có số liệu ngành cho ${latest}`;

  return (
    <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
      <Box title={`Xếp hạng trong ngành ${latest} (0–100)`}>
        {radar.some(r => r.score != null) ? <ResponsiveContainer><RadarChart data={radar}><PolarGrid stroke="#3a3356" /><PolarAngleAxis dataKey="name" fontSize={10} /><PolarRadiusAxis domain={[0, 100]} tick={false} /><Radar name={ticker} dataKey="score" stroke="#5b8cff" fill="#5b8cff" fillOpacity={0.3} /><Tooltip /></RadarChart></ResponsiveContainer> : <Wait text={status} />}
      </Box>
      {cards.map(([title, list]) => <Card key={title} title={title} list={list} quarters={quarters} />)}
      <Box title={<select aria-label="Chỉ tiêu bong bóng" className={select} value={by} onChange={e => setBy(e.target.value as typeof by)}><option value="deposits">Huy động vốn</option><option value="loans">Cho vay</option></select>}>
        {dots.length ? <ResponsiveContainer><ScatterChart margin={{ top: 20, right: 20 }}><CartesianGrid stroke="#3a3356" /><XAxis type="number" dataKey="x" name="Tăng trưởng cùng kỳ" unit="%" fontSize={10} /><YAxis type="number" dataKey="y" name="Quy mô" unit="k tỷ" fontSize={10} /><ZAxis dataKey="y" range={[40, 900]} /><Tooltip />
          <Scatter data={dots} shape={(p: unknown) => { const d = p as { cx: number; cy: number; size: number; ticker: string }; return <circle cx={d.cx} cy={d.cy} r={Math.sqrt(d.size / Math.PI)} fill={d.ticker === ticker ? '#e81cc4' : '#5b8cff'} fillOpacity={0.8} />; }}><LabelList dataKey="ticker" position="top" fontSize={9} fill="#cbd5e1" /></Scatter></ScatterChart></ResponsiveContainer> : <Wait text={status} />}
      </Box>
      <Box title={`Nợ xấu ngành (${full.length} ngân hàng, tỷ)`}>
        {full.length ? <ResponsiveContainer><LineChart data={totals}><CartesianGrid stroke="#3a3356" vertical={false} /><XAxis dataKey="q" fontSize={10} /><YAxis fontSize={10} /><Tooltip /><Legend wrapperStyle={{ fontSize: 10 }} />{['Nợ nhóm 3', 'Nợ nhóm 4', 'Nợ nhóm 5', 'Tổng nợ xấu'].map((n, j) => <Line key={n} dataKey={n} stroke={['#5b8cff', '#7dffb0', '#ffe066', '#ff6b7a'][j]} />)}</LineChart></ResponsiveContainer> : <Wait text={status} />}
      </Box>
      <Box title={<select aria-label="Nhóm nợ" className={select} value={bad} onChange={e => setBad(e.target.value as typeof bad)}><option value="npl">Tổng nợ xấu {ticker}</option><option value="g3">Nợ nhóm 3</option><option value="g4">Nợ nhóm 4</option><option value="g5">Nợ nhóm 5</option></select>}>
        {m[bad].some(v => v != null) ? <ResponsiveContainer><LineChart data={quarters.map((q, j) => ({ q, [ticker]: m[bad].at(j - quarters.length) }))}><CartesianGrid stroke="#3a3356" vertical={false} /><XAxis dataKey="q" fontSize={10} /><YAxis fontSize={10} /><Tooltip /><Line dataKey={ticker} stroke="#5b8cff" /></LineChart></ResponsiveContainer> : <Wait text="Nguồn không có thuyết minh nhóm nợ cho mã này." />}
      </Box>
      <Valuation data={data} bars={bars} />
    </div>
  );
}
