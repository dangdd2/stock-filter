'use client';
import { useEffect, useState } from 'react';
import { FolderOpen, RotateCcw, Save } from 'lucide-react';
import { Area, CartesianGrid, ComposedChart, ReferenceArea, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import TickerSearch from './layout/TickerSearch';
import { records, useSource } from './FundamentalExtras';
import { series, type Data } from '@/lib/fundamental';
import { WANTED } from '@/lib/vietcapFigures';
import { SECTOR_MAP } from '@/lib/sectors';
import { useFeed } from '@/lib/feed';
import { cumulative, PAYBACK_YEARS, valuate, type Inputs } from '@/lib/dinhGia';
import type { StockChartData } from '@/lib/stockApi';

type Obj = Record<string, unknown>;
type Mode = 'MOS' | 'FCF' | 'EPS';
type Saved = { inputs: Partial<Inputs>; mode: Mode; safe: number };
const KEY = 'dinh-gia';
const CYCLICAL = ['Ngân hàng', 'Chứng khoán', 'Bất động sản'];

const n = (v: number | null | undefined, d = 2) => (v == null || !Number.isFinite(v) ? '—' : v.toLocaleString('en-US', { maximumFractionDigits: d }));
const round = (v: number) => Math.round(v * 100) / 100;
const readSaved = (): Record<string, Saved> => { try { return JSON.parse(localStorage.getItem(KEY) ?? '{}'); } catch { return {}; } };

const EMPTY: Data = { balance: { fields: [], rows: [] }, income: { fields: [], rows: [] }, cash: { fields: [], rows: [] } };

function useRemote<T>(url: string, attempt = 0) {
  const [state, set] = useState<{ url: string; data?: T; error?: string }>({ url: '' });
  useEffect(() => {
    let live = true;
    fetch(url).then(async r => { const j = await r.json(); if (live) set(r.ok ? { url, data: j } : { url, error: String(j.error) }); })
      .catch(() => { if (live) set({ url, error: 'Không kết nối được máy chủ. Thử lại sau.' }); });
    return () => { live = false; };
  }, [url, attempt]);
  return state.url === url ? state : { url };
}

/** Số liệu gốc và giá trị mặc định suy ra từ BCTC. */
function derive({ balance, income, cash }: Data, stats: Obj[], sharesNow: number | null, bars: StockChartData[]) {
  const q = income.rows;
  // 4 quý gần nhất, thiếu một quý thì coi như không có
  const ttm = (a: (number | null)[], end = a.length) => {
    const part = a.slice(end - 4, end);
    return end >= 4 && part.every(v => v != null) ? (part as number[]).reduce((s, v) => s + v, 0) : null;
  };
  const profit = series(income, [...WANTED.profit, /sau thuế thu nhập doanh nghiệp/], q, 1);
  const ocf = ttm(series(cash, [/lưu chuyển tiền (thuần )?từ.*kinh doanh/], q, 1));
  const capex = ttm(series(cash, [/(mua sắm|xây dựng).*(tài sản cố định|tscđ)/], q, 1));
  const equity = series(balance, [/^vốn chủ sở hữu/], q, 1);

  const ordered = [...stats].sort((a, b) => Number(a.year ?? a.yearReport) * 10 + Number(a.quarter ?? a.lengthReport) - (Number(b.year ?? b.yearReport) * 10 + Number(b.quarter ?? b.lengthReport)));
  // thiếu hồ sơ doanh nghiệp thì suy số cổ phiếu từ vốn góp (mệnh giá 10.000 đ)
  const capital = series(balance, [/^vốn góp của chủ sở hữu|^vốn điều lệ/, /^cổ phiếu phổ thông/], q, 1).at(-1);
  const shares = sharesNow ?? (Number(ordered.at(-1)?.shares) || (capital ? capital / 10_000 : null));
  let pes = ordered.map(s => Number(s.pe)).filter(v => v > 0 && v < 200).slice(-40);
  // nguồn không có P/E lịch sử thì tính từ giá cuối quý và lợi nhuận 4 quý
  if (!pes.length && shares) pes = q.flatMap((row, i) => {
    const end = Date.UTC(Number(row.yearReport), Number(row.lengthReport) * 3, 1);
    const close = bars.findLast(b => { const t = b.time > 1e12 ? b.time : b.time * 1000; return t < end && t > end - 92 * 86400_000; })?.close;
    const year = ttm(profit, i + 1);
    const pe = close && year ? close / (year / shares) : 0;
    return pe > 0 && pe < 200 ? [pe] : [];
  });
  const per = (v: number | null) => (v != null && shares ? v / shares : null);

  const profitNow = ttm(profit);
  // tăng trưởng mặc định: CAGR lợi nhuận 4 quý, tối đa 5 năm, chặn trong 0–30%
  const span = Math.min(5, Math.floor((q.length - 4) / 4));
  const before = span > 0 ? ttm(profit, q.length - span * 4) : null;
  const cagr = profitNow && before && profitNow > 0 && before > 0 ? ((profitNow / before) ** (1 / span) - 1) * 100 : 0;

  const bvps = per(equity.at(-1) ?? null);
  const yearAgoShares = Number(ordered.at(-5)?.shares) || shares;
  const oldEquity = equity.at(-5), oldBvps = oldEquity && yearAgoShares ? oldEquity / yearAgoShares : null;
  const fcf = ocf == null ? null : ocf - Math.abs(capex ?? 0);
  const sortedPe = [...pes].sort((a, b) => a - b);

  return {
    shares, ocf, capex, fcf, bvps,
    bvpsGrowth: bvps != null && oldBvps ? (bvps / oldBvps - 1) * 100 : null,
    peMin: sortedPe[0] ?? null, peMax: sortedPe.at(-1) ?? null,
    defaults: {
      eps: round(per(profitNow) ?? 0), growth: round(Math.min(30, Math.max(0, cagr))), years: 3,
      // P/E tương lai: trung vị P/E các quý đã qua
      pe: round(sortedPe[Math.floor(sortedPe.length / 2)] ?? 10), required: 15, fcfps: round(per(fcf) ?? 0),
    } as Inputs,
  };
}

const box = 'w-44 rounded border border-[#33374a] px-3 py-1.5 text-right tabular-nums';

function Field({ label, value, onChange }: { label: string; value: number | string; onChange?: (v: number) => void }) {
  return (
    <label className="flex items-center justify-between gap-3 text-sm">
      {label}
      {onChange
        ? <input type="number" step="any" value={Number.isNaN(value) ? '' : value} onChange={e => onChange(e.target.valueAsNumber)} className={`${box} bg-[#262a3b]`} />
        : <output className={`${box} bg-[#2f3342] text-slate-400`}>{value}</output>}
    </label>
  );
}

function Table({ title, rows }: { title: string; rows: [string, string][] }) {
  return (
    <div>
      <h3 className="text-center text-lg">{title}</h3>
      <dl className="text-sm font-bold">
        {rows.map(([k, v]) => <div key={k} className="flex justify-between gap-3 border-b border-[#2a2d3e] py-1"><dt>{k}</dt><dd className="tabular-nums">{v}</dd></div>)}
      </dl>
    </div>
  );
}

function Sheet({ ticker, data, bars }: { ticker: string; data: Data; bars: StockChartData[] }) {
  const stats = records(useSource(ticker, 'valuation').data);
  const profile = useSource(ticker, 'profile').data as Obj | undefined;
  const d = derive(data, stats, Number(profile?.numberOfSharesMktCap) || null, bars);
  const [saved, setSaved] = useState<Saved | undefined>(() => readSaved()[ticker]);
  const [note, setNote] = useState('');
  const edit = saved?.inputs ?? {};
  const mode = saved?.mode ?? 'MOS';
  const safeValue = saved?.safe ?? (mode === 'MOS' ? 50 : PAYBACK_YEARS);
  const inputs: Inputs = { ...d.defaults, ...edit };
  const price = bars.at(-1)?.close ?? 0;
  const ready = Object.values(inputs).every(Number.isFinite) && Number.isFinite(safeValue);
  const r = valuate(inputs, price);
  const years = mode === 'MOS' || !Number.isFinite(safeValue) ? PAYBACK_YEARS : safeValue;
  const byFcf = cumulative(inputs.fcfps, inputs.growth, years), byEps = cumulative(inputs.eps, inputs.growth, years);
  const mos = mode === 'MOS' ? safeValue : 50;
  const mosPrice = r.value * (1 - mos / 100);
  const safePrice = mode === 'MOS' ? mosPrice : mode === 'FCF' ? byFcf : byEps;
  const ok = ready && r.value > 0;

  const update = (patch: Partial<Saved>) => { setSaved({ inputs: edit, mode, safe: safeValue, ...patch }); setNote(''); };
  const set = (k: keyof Inputs) => (v: number) => update({ inputs: { ...edit, [k]: v } });
  const save = () => {
    try { localStorage.setItem(KEY, JSON.stringify({ ...readSaved(), [ticker]: { inputs: edit, mode, safe: safeValue } })); setNote('Đã lưu'); }
    catch { setNote('Trình duyệt chặn lưu trữ'); }
  };
  const restore = () => { setSaved(undefined); setNote('Đã khôi phục mặc định'); };

  const points = bars.map(b => ({ t: b.time > 1e12 ? b.time : b.time * 1000, close: b.close }));
  const top = Math.max(0, ...points.map(p => p.close), ok ? r.value : 0) * 1.08;
  const month = (t: number) => new Date(t).toISOString().slice(0, 7);
  const show = (v: number) => (ok ? n(v) : '—');

  return (
    <div className="flex flex-col gap-2 lg:flex-row">
      <div className="w-full shrink-0 space-y-2 bg-[#1a1b29] p-3 lg:w-[420px]">
        <div className="flex items-center gap-2 text-sm">
          <button onClick={save} className="flex items-center gap-1 rounded bg-emerald-600 px-3 py-1.5 font-bold"><Save size={15} />Lưu</button>
          <button onClick={restore} className="flex items-center gap-1 rounded bg-[#262a3b] px-3 py-1.5"><RotateCcw size={15} />Khôi phục</button>
          <span role="status" className="text-xs text-slate-400">{note}</span>
        </div>
        <Field label="Mã CK" value={ticker} />
        <Field label="EPS TTM (PV)" value={inputs.eps} onChange={set('eps')} />
        <Field label="Tỷ lệ tăng trưởng tương lai (%)" value={inputs.growth} onChange={set('growth')} />
        <Field label="Thời gian đầu tư (năm)" value={inputs.years} onChange={set('years')} />
        <Field label="EPS tương lai" value={n(r.futureEps, 0)} />
        <Field label="P/E tương lai" value={inputs.pe} onChange={set('pe')} />
        <Field label="Giá trị tương lai" value={n(r.futureValue, 0)} />
        <Field label="Tỷ lệ sinh lời tối thiểu (%)" value={inputs.required} onChange={set('required')} />
        <Field label="Tỷ lệ FCF (FCF/s ÷ EPS)" value={n(inputs.eps ? inputs.fcfps / inputs.eps : null)} />
        <Field label="FCF/s" value={inputs.fcfps} onChange={set('fcfps')} />
        <Field label="Số lượng cổ phiếu (triệu)" value={n(d.shares == null ? null : d.shares / 1e6, 0)} />
        <Field label="FCF TTM (triệu)" value={n(d.fcf == null ? null : d.fcf / 1e6, 0)} />
        <Field label="OCF TTM (triệu)" value={n(d.ocf == null ? null : d.ocf / 1e6, 0)} />
        <Field label="CAPEX TTM (triệu)" value={n(d.capex == null ? null : d.capex / 1e6, 0)} />
        <p className="pt-1 text-sm">Xác định Vùng An toàn theo:</p>
        <div className="flex items-center justify-between">
          <select value={mode} aria-label="Cách xác định vùng an toàn" onChange={e => { const m = e.target.value as Mode; update({ mode: m, safe: m === 'MOS' ? 50 : PAYBACK_YEARS }); }} className="w-40 rounded border border-[#33374a] bg-[#262a3b] px-3 py-1.5">
            <option>MOS</option><option>FCF</option><option>EPS</option>
          </select>
          <input type="number" aria-label={mode === 'MOS' ? 'Biên an toàn (%)' : 'Số năm hoàn vốn'} title={mode === 'MOS' ? 'Biên an toàn (%)' : 'Số năm hoàn vốn'}
            value={Number.isNaN(safeValue) ? '' : safeValue} onChange={e => update({ safe: Math.min(e.target.valueAsNumber, mode === 'MOS' ? 99 : 50) })} className={`${box} bg-[#262a3b]`} />
        </div>
      </div>

      <div className="min-w-0 flex-1 space-y-3 bg-[#1a1b29] p-3">
        <h2 className="font-bold">Kết quả tính toán</h2>
        <div className="bg-[#140c2c] p-2">
          <ResponsiveContainer width="100%" height={420}>
            <ComposedChart data={points}>
              <CartesianGrid stroke="#3a3356" strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="t" type="number" scale="time" domain={['dataMin', 'dataMax']} tickFormatter={month} fontSize={11} minTickGap={30} />
              <YAxis orientation="right" domain={[0, top || 1]} allowDataOverflow tickFormatter={v => n(v / 1000, 0)} fontSize={11} width={40} />
              {ok && safePrice > 0 && <ReferenceArea y1={0} y2={Math.min(safePrice, top)} fill="#2eb85c" fillOpacity={0.3} />}
              <Tooltip formatter={v => [n(Number(v), 0), 'Giá']} labelFormatter={t => new Date(Number(t)).toISOString().slice(0, 10)} contentStyle={{ background: '#fff', color: '#334155', borderRadius: 8 }} />
              <Area dataKey="close" type="linear" stroke="#5b8cff" fill="none" dot={false} isAnimationActive={false} />
              {ok && <ReferenceLine y={r.value} stroke="#c000c0" strokeWidth={2} label={{ value: n(r.value), position: 'insideTopRight', fill: '#fff', fontSize: 12 }} />}
            </ComposedChart>
          </ResponsiveContainer>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <Table title="KẾT QUẢ" rows={[
            ['Giá trị hiện tại', show(r.value)],
            [`Giá biên an toàn ${n(mos)}%`, show(mosPrice)],
            ['Tỷ suất biên an toàn (MOS yield)', ok && mosPrice > 0 ? `${n((inputs.eps / mosPrice) * 100)}%` : '—'],
            ['Thời gian hoàn vốn của FCF hiện tại', `${r.fcfPayback} năm`],
            [`Giá tại năm muốn hoàn vốn theo FCF/s (${years} năm)`, ready ? n(byFcf) : '—'],
            ['Thời gian hoàn vốn của EPS hiện tại', `${r.epsPayback} năm`],
            [`Giá tại năm muốn hoàn vốn theo EPS (${years} năm)`, ready ? n(byEps) : '—'],
          ]} />
          <Table title="THỐNG KÊ NHANH" rows={[
            ['Giá cổ phiếu hiện tại', n(price || null, 0)],
            ['P/E hiện tại', n(price ? r.pe : null)],
            ['P/E thấp nhất và cao nhất', `${n(d.peMin)} - ${n(d.peMax)}`],
            ['PEG', n(price ? r.peg : null)],
            ['BVPS', n(d.bvps, 0)],
            ['Tỷ lệ tăng trưởng BVPS', n(d.bvpsGrowth)],
            ['P/B', n(price && d.bvps ? price / d.bvps : null)],
          ]} />
          <div className="bg-[#2eb85c] p-3 text-center">Vùng an toàn (xanh)<p className="text-4xl">{show(safePrice)}</p></div>
          <div className="bg-[#eb5652] p-3 text-center">Vùng báo động (đỏ)<p className="text-4xl">{show(r.alarm)}</p></div>
        </div>
        {!ok && <p className="text-sm text-amber-400">Chưa định giá được: EPS hoặc giá trị tính ra không dương, hoặc còn ô để trống.</p>}
      </div>
    </div>
  );
}

export default function DinhGia() {
  const [ticker, setTicker] = useState('VCI');
  const [templates, setTemplates] = useState<string[] | null>(null);
  const feed = useFeed();
  const [attempt, setAttempt] = useState(0);
  const statements = useRemote<Data>(`/api/fundamental/${ticker}?duphong=1`, attempt);
  const chart = useRemote<StockChartData[]>(`/api/chart/${ticker}?range=10y&source=${feed}`, attempt);
  const error = statements.error ?? chart.error;
  const data = statements.data ?? (statements.error ? EMPTY : undefined);
  const bars = chart.data ?? (chart.error ? [] : undefined);

  return (
    <section className="space-y-2 text-slate-100">
      <div className="flex flex-wrap items-center gap-2 bg-[#1a1b29] p-2">
        <div className="w-full max-w-sm"><TickerSearch onSearch={setTicker} /></div>
        <button onClick={() => setTemplates(templates ? null : Object.keys(readSaved()).sort())} aria-expanded={!!templates} className="flex items-center gap-1 rounded bg-[#262a3b] px-3 py-1.5 text-sm"><FolderOpen size={15} />Mở mẫu</button>
        {templates?.map(t => <button key={t} onClick={() => { setTicker(t); setTemplates(null); }} className="rounded border border-[#4b5065] px-3 py-1 text-sm font-bold">{t}</button>)}
        {templates?.length === 0 && <span className="text-sm text-slate-400">Chưa có mẫu nào được lưu.</span>}
        {CYCLICAL.includes(SECTOR_MAP[ticker]) && <span className="ml-auto text-sm text-amber-400">{ticker} thuộc ngành {SECTOR_MAP[ticker]} (chu kỳ): kết quả kém tin cậy.</span>}
      </div>
      {error && (
        <p role="alert" className="flex flex-wrap items-center gap-3 text-sm text-amber-400">
          {statements.error ? `Không tải được báo cáo tài chính (${statements.error}). Bạn có thể nhập tay EPS, FCF/s.` : `Không tải được giá (${chart.error}).`}
          <button onClick={() => setAttempt(a => a + 1)} className="rounded bg-[#262a3b] px-3 py-1 font-bold text-slate-100">Thử lại</button>
        </p>
      )}
      {statements.data?.source && <p className="text-sm text-sky-300">Vietcap đang lỗi, số liệu BCTC lấy từ {statements.data.source}.</p>}
      {!data || !bars ? <p>Đang tải dữ liệu {ticker}…</p> : <Sheet key={`${ticker}${statements.error ? '-tay' : ''}`} ticker={ticker} data={data} bars={bars} />}
      <div className="text-sm font-bold">
        <p>Tuyên bố trách nhiệm/Disclaimer</p>
        <p>- Công cụ định giá dùng dữ liệu mặc định có sẵn, chỉ nên xem như hướng dẫn nhập liệu cho các lần định giá tiếp theo.</p>
        <p>- Không nên định giá các doanh nghiệp có tính chu kỳ (ví dụ ngân hàng, chứng khoán, bất động sản,…).</p>
      </div>
    </section>
  );
}
