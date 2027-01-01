'use client';
import { useFeed } from '@/lib/feed';
import { Fragment, useEffect, useState } from 'react';
import { series, label, type Data } from '@/lib/fundamental';
import { WANTED } from '@/lib/vietcapFigures';
import { Plus } from 'lucide-react';
import { SECTOR_MAP } from '@/lib/sectors';
import ComparePicker from './ComparePicker';

type N = number | null;
type Raw = Record<string, N>;
type Market = { price: N; shares: N };

const add = (a: N, b: N) => (a == null || b == null ? null : a + b);
const sub = (a: N, b: N) => (a == null || b == null ? null : a - b);
const div = (a: N, b: N, k = 1) => (a == null || !b ? null : (a / b) * k);
const pct = (a: N, b: N) => div(a, b, 100);
const growth = (a: N, b: N) => (a == null || !b ? null : ((a - b) / Math.abs(b)) * 100);

/** Số gốc của một doanh nghiệp tại quý mới nhất: tiền tính bằng tỷ, dòng là TTM (đủ 4 quý liền). */
function extract({ balance, income, cash }: Data, { price, shares }: Market): Raw {
  const q = income.rows, end = q.length - 1;
  const index = (r: (typeof q)[number]) => Number(r.yearReport) * 4 + Number(r.lengthReport);
  const ttm = (a: N[], back = 0): N => {
    const i = end - back, part = a.slice(i - 3, i + 1);
    return i < 3 || index(q[i]) - index(q[i - 3]) !== 3 || part.some(v => v == null) ? null : (part as number[]).reduce((s, v) => s + v, 0);
  };
  const is = (...re: RegExp[]) => series(income, re, q);
  const bs = (...re: RegExp[]) => series(balance, re, q);
  const cf = (...re: RegExp[]) => series(cash, re, q);
  const last = (a: N[]) => a[end] ?? null;
  const abs = (v: N) => (v == null ? null : Math.abs(v));

  const revenue = is(...WANTED.revenue), profit = is(...WANTED.profit, /sau thuế thu nhập doanh nghiệp/);
  const ebt = is(/^tổng (lợi nhuận|lãi).*trước thuế/, /(lợi nhuận|lãi).*trước thuế/);
  const equity = bs(/^vốn chủ sở hữu/);
  const ocf = ttm(cf(/lưu chuyển tiền (thuần )?từ.*hoạt động (sản xuất )?kinh doanh/));
  const capex = abs(ttm(cf(/(mua sắm|xây dựng).*tài sản cố định/)));
  const ebit = add(ttm(ebt), abs(ttm(is(/lãi vay/))));
  const shortLoan = last(bs(/^vay.*ngắn hạn/)), longLoan = last(bs(/^vay.*dài hạn/));
  const loans = shortLoan == null && longLoan == null ? null : (shortLoan ?? 0) + (longLoan ?? 0);

  return {
    shares: shares == null ? null : shares / 1e9, // tỷ cổ phiếu
    cap: price == null || shares == null ? null : (price * shares) / 1e9,
    revenue: ttm(revenue), revenuePrior: ttm(revenue, 4), profit: ttm(profit), profitPrior: ttm(profit, 4),
    gross: ttm(is(/^lợi nhuận gộp|^lãi gộp/)), cogs: abs(ttm(is(/^giá vốn/))), ebt: ttm(ebt), ebit,
    ebitda: add(ebit, abs(ttm(cf(/khấu hao/)))),
    equity: last(equity), equityPrior: equity[end - 4] ?? null,
    assets: last(bs(/^tổng (cộng )?tài sản/)), debt: last(bs(/^nợ phải trả/)),
    current: last(bs(/^(tài sản ngắn hạn|tài sản lưu động)/)), shortDebt: last(bs(/^nợ ngắn hạn/)),
    inventory: last(bs(/^(tổng )?hàng tồn kho/)), receivable: last(bs(/^(các )?khoản phải thu ngắn hạn/, /^(các )?khoản phải thu/)),
    payable: last(bs(/phải trả người bán/)), advance: last(bs(/người mua trả tiền trước/)),
    money: last(bs(/^tiền và/)), loans, longLoan, ocf, fcf: sub(ocf, capex),
  };
}

type Line = [name: string, unit: string, get: (r: Raw) => N, pass?: (v: number) => boolean];
const perShare = (v: N, r: Raw) => div(v, r.shares); // tỷ đồng / tỷ cổ phiếu = đồng
const ev = (r: Raw) => sub(add(r.cap, r.loans), r.money);
const pe = (r: Raw) => (r.profit != null && r.profit > 0 ? div(r.cap, r.profit) : null);
const turn = (a: keyof Raw, b: keyof Raw) => (r: Raw) => div(r[a], r[b]);
const days = (a: keyof Raw, b: keyof Raw) => (r: Raw) => div(365, div(r[a], r[b]));
const liabilities = (r: Raw) => sub(r.debt, r.advance ?? 0);

const SECTIONS: [string, Line[]][] = [
  ['Định giá', [
    ['Giá thị trường', 'VNĐ', r => perShare(r.cap, r)], ['Vốn hóa', 'tỷ VNĐ', r => r.cap], ['Giá trị doanh nghiệp EV', 'tỷ VNĐ', ev],
    ['EPS (TTM)', 'VNĐ', r => perShare(r.profit, r)], ['Tăng trưởng LNST/EPS (TTM)', '%', r => growth(r.profit, r.profitPrior)],
    ['BVPS', 'VNĐ', r => perShare(r.equity, r)], ['Tăng trưởng vốn chủ sở hữu', '%', r => growth(r.equity, r.equityPrior)],
    ['PE', 'lần', pe], ['PEG', 'lần', r => { const g = growth(r.profit, r.profitPrior); return g && g > 0 ? div(pe(r), g) : null; }],
    ['PB', 'lần', turn('cap', 'equity')], ['EV/EBIT', 'lần', r => div(ev(r), r.ebit)], ['EV/EBITDA', 'lần', r => div(ev(r), r.ebitda)],
  ]],
  ['Doanh thu và lợi nhuận', [
    ['Doanh thu thuần (TTM)', 'tỷ VNĐ', r => r.revenue], ['Tăng trưởng doanh thu thuần (TTM)', '%', r => growth(r.revenue, r.revenuePrior)],
    ['Lợi nhuận gộp (TTM)', 'tỷ VNĐ', r => r.gross], ['EBIT (TTM)', 'tỷ VNĐ', r => r.ebit], ['EBITDA (TTM)', 'tỷ VNĐ', r => r.ebitda],
    ['Lợi nhuận trước thuế (TTM)', 'tỷ VNĐ', r => r.ebt], ['Lợi nhuận sau thuế (TTM)', 'tỷ VNĐ', r => r.profit],
  ]],
  ['Chỉ tiêu hiệu quả', [
    ['Biên lợi nhuận gộp', '%', r => pct(r.gross, r.revenue)], ['Biên EBIT', '%', r => pct(r.ebit, r.revenue)],
    ['Biên EBITDA', '%', r => pct(r.ebitda, r.revenue)], ['Biên lợi nhuận trước thuế', '%', r => pct(r.ebt, r.revenue)],
    ['Biên lợi nhuận ròng', '%', r => pct(r.profit, r.revenue)], ['ROA', '%', r => pct(r.profit, r.assets)], ['ROE', '%', r => pct(r.profit, r.equity)],
    ['ROIC', '%', r => pct(r.ebit == null || !r.ebt ? null : r.ebit * (div(r.profit, r.ebt) ?? 0), sub(add(r.equity, r.loans), r.money))],
    ['Dòng tiền kinh doanh OCF (TTM)', 'tỷ VNĐ', r => r.ocf], ['OCF/LNST', '%', r => pct(r.ocf, r.profit)],
    ['Dòng tiền tự do FCF (TTM)', 'tỷ VNĐ', r => r.fcf], ['Nợ vay tài chính dài hạn', 'tỷ VNĐ', r => r.longLoan],
  ]],
  ['Chỉ tiêu thanh toán', [
    ['Thanh toán hiện hành', 'lần', turn('current', 'shortDebt')], ['Thanh toán nhanh', 'lần', r => div(sub(r.current, r.inventory), r.shortDebt)],
    ['Nợ phải trả / Vốn chủ (D/E)', 'lần', turn('debt', 'equity')],
  ]],
  ['Quản lý tài sản', [
    ['Vòng quay hàng tồn kho', 'lần', turn('cogs', 'inventory')], ['Số ngày tồn kho', 'ngày', days('cogs', 'inventory')],
    ['Vòng quay khoản phải thu', 'lần', turn('revenue', 'receivable')], ['Số ngày phải thu', 'ngày', days('revenue', 'receivable')],
    ['Vòng quay khoản phải trả', 'lần', turn('cogs', 'payable')], ['Số ngày phải trả', 'ngày', days('cogs', 'payable')],
  ]],
  ['Phân tích Dupont', [
    ['Gánh nặng thuế (LNST/LNTT)', '%', r => pct(r.profit, r.ebt)], ['Gánh nặng lãi vay (LNTT/EBIT)', '%', r => pct(r.ebt, r.ebit)],
    ['Biên EBIT', '%', r => pct(r.ebit, r.revenue)], ['Vòng quay tài sản', 'lần', turn('revenue', 'assets')],
    ['Đòn bẩy tài chính', 'lần', turn('assets', 'equity')], ['ROE', '%', r => pct(r.profit, r.equity)],
  ]],
  ['Cơ cấu tài sản và nguồn vốn', [
    ['Tài sản ngắn hạn / Tổng tài sản', '%', r => pct(r.current, r.assets)], ['Tài sản dài hạn / Tổng tài sản', '%', r => pct(sub(r.assets, r.current), r.assets)],
    ['Nợ phải trả / Tổng nguồn vốn', '%', r => pct(r.debt, r.assets)], ['Vốn chủ sở hữu / Tổng nguồn vốn', '%', r => pct(r.equity, r.assets)],
  ]],
  ['3 lằn ranh đỏ (bất động sản)', [
    ['Nợ (trừ người mua trả trước) / Tổng tài sản (≤ 0,7)', 'lần', r => div(liabilities(r), r.assets), v => v <= 0.7],
    ['Nợ (trừ người mua trả trước) / Vốn chủ (≤ 1)', 'lần', r => div(liabilities(r), r.equity), v => v >= 0 && v <= 1],
    ['Tiền / Nợ ngắn hạn (≥ 1)', 'lần', turn('money', 'shortDebt'), v => v >= 1],
  ]],
];

function useMarket(tickers: string[]) {
  const [state, setState] = useState<Record<string, Market>>({});
  const key = tickers.join();
  const feed = useFeed();
  useEffect(() => {
    key.split(',').forEach(async t => {
      const json = (url: string) => fetch(url).then(r => r.json()).catch(() => null);
      const [bars, profile] = await Promise.all([json(`/api/chart/${t}?source=${feed}`), json(`/api/fundamental/${t}/profile`)]);
      const shares = profile?.data?.numberOfSharesMktCap;
      setState(s => ({ ...s, [t]: { price: Array.isArray(bars) ? bars.at(-1)?.close ?? null : null, shares: typeof shares === 'number' ? shares : null } }));
    });
  }, [key, feed]);
  return state;
}

/** Cột nhỏ theo thứ tự mã; vạch ngang là chỉ số ngành, xanh = từ mức ngành trở lên. */
function Spark({ values, mark }: { values: N[]; mark: N }) {
  const known = [...values, mark, 0].filter((v): v is number => v != null);
  const max = Math.max(...known), min = Math.min(...known), y = (v: number) => 22 - ((v - min) / (max - min || 1)) * 20;
  return (
    <svg width={values.length * 8} height="24" aria-hidden="true">
      {values.map((v, i) => v != null && <rect key={i} x={i * 8 + 1} width="5" y={Math.min(y(v), y(0))} height={Math.max(1, Math.abs(y(v) - y(0)))} fill={mark == null || v >= mark ? '#22c55e' : '#f0245a'} />)}
      {mark != null && <line x1="0" x2={values.length * 8} y1={y(mark)} y2={y(mark)} stroke="#94a3b8" strokeDasharray="2" />}
    </svg>
  );
}

const fmt = (v: N, unit: string) => (v == null ? '-' : v.toLocaleString('vi-VN', { maximumFractionDigits: unit === 'lần' ? 2 : unit === '%' || unit === 'ngày' || unit === 'VNĐ' ? 1 : 0 }) + (unit === '%' ? '%' : ''));
const button = 'rounded-full border border-[#5b2a86] px-3 py-1 text-[#c58bff]';
const STORE = 'fa-compare';

export default function FundamentalCompare({ ticker, tickers, all, onPeers }: { ticker: string; tickers: string[]; all: Record<string, Data | string>; onPeers: (peers: string) => void }) {
  const market = useMarket(tickers);
  const [picking, setPicking] = useState(false);
  const industry = SECTOR_MAP[ticker];
  const sameIndustry = !!industry && tickers.every(t => SECTOR_MAP[t] === industry);
  const [saved, setSaved] = useState<string[]>(() => { try { return JSON.parse(localStorage.getItem(STORE) ?? '[]'); } catch { return []; } });
  const peers = tickers.filter(t => t !== ticker);
  const data = (t: string) => (typeof all[t] === 'object' ? (all[t] as Data) : null);
  const raws = tickers.map(t => { const d = data(t); return d && market[t] ? extract(d, market[t]) : null; });
  // Chỉ số ngành: cộng số gốc rồi mới chia; thiếu ở bất kỳ mã nào đã tải thì bỏ trống
  const loaded = raws.filter((r): r is Raw => r != null);
  const group: Raw | null = sameIndustry && loaded.length > 1 ? Object.fromEntries(Object.keys(loaded[0]).map(k => [k, loaded.reduce<N>((s, r) => add(s, r[k]), 0)])) : null;

  const save = () => {
    const next = [...new Set([tickers.join(', '), ...saved])].slice(0, 10);
    setSaved(next);
    try { localStorage.setItem(STORE, JSON.stringify(next)); } catch { /* bị chặn lưu trữ: chỉ giữ trong phiên */ }
  };

  return (
    <div className="space-y-2 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <select value="" aria-label="Mở mẫu" onChange={e => onPeers(e.target.value)} className={`${button} bg-[#1a1b29]`}>
          <option value="" disabled>{saved.length ? 'Mở mẫu' : 'Chưa có mẫu'}</option>
          {saved.map(s => <option key={s}>{s}</option>)}
        </select>
        <button onClick={save} className={button}>Lưu mẫu</button>
        <button onClick={() => setPicking(true)} className={`${button} flex items-center gap-1.5 bg-[#5b2a86]/30 font-bold`}><Plus size={14} />Thêm mã</button>
        {picking && <ComparePicker ticker={ticker} peers={peers} onSave={list => onPeers(list.join(', '))} onClose={() => setPicking(false)} />}
      </div>
      <div className="max-h-[75vh] overflow-auto border border-[#33374a]">
        <table className="w-full tabular-nums">
          <thead className="sticky top-0 z-20 bg-[#262a3b]"><tr>
            <th className="sticky left-0 bg-[#262a3b] p-2 text-left">Thông tin</th><th className="p-2 text-right">Đơn vị</th><th className="p-2 text-right">Biểu đồ</th><th className="p-2 text-right">Chỉ số ngành</th>
            {tickers.map(t => <th key={t} className="p-2 text-right text-[#8b7cf6]">{t}{t !== ticker && <button onClick={() => onPeers(peers.filter(p => p !== t).join(', '))} aria-label={`Bỏ ${t}`} className="ml-1 text-slate-500">×</button>}</th>)}
          </tr></thead>
          <tbody>
            <tr className="font-bold"><td className="sticky left-0 bg-[#1a1b29] p-2" colSpan={1}>Cập nhật đến</td><td colSpan={3} />
              {tickers.map(t => { const q = data(t)?.income.rows.at(-1); return <td key={t} className="p-2 text-right">{q ? label(q).replace('/', ' ') : typeof all[t] === 'string' ? <span title={all[t] as string}>Lỗi tải</span> : '…'}</td>; })}
            </tr>
            {SECTIONS.map(([section, lines]) => (
              <Fragment key={section}>
                <tr className="bg-[#1f2132]"><td colSpan={tickers.length + 4} className="p-2 font-bold text-[#ff4d4d]"><span className="sticky left-2">{section}</span></td></tr>
                {lines.map(([name, unit, get, pass]) => {
                  const values = raws.map(r => (r ? get(r) : null)), mark = group ? get(group) : null;
                  // số tuyệt đối gộp = tổng các mã, không so với từng mã được
                  const total = unit === 'tỷ VNĐ';
                  return (
                    <tr key={name} className="border-t border-[#2a2d3e] hover:bg-[#332b5e]">
                      <td className="sticky left-0 min-w-56 bg-[#1a1b29] p-2">{name}</td><td className="p-2 text-right uppercase text-slate-400">{unit}</td>
                      <td className="p-1"><div className="flex justify-end"><Spark values={values} mark={total ? null : mark} /></div></td>
                      <td className="p-2 text-right font-bold">{fmt(mark, unit)}</td>
                      {values.map((v, i) => <td key={tickers[i]} className={`p-2 text-right ${v != null && pass ? (pass(v) ? 'text-[#22c55e]' : 'text-[#f0245a]') : v != null && v < 0 ? 'text-[#f0245a]' : ''}`}>{fmt(v, unit)}</td>)}
                    </tr>
                  );
                })}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-slate-500">Số TTM là tổng 4 quý liền nhau; số dư lấy cuối quý mới nhất. {sameIndustry ? `“Chỉ số ngành” (${industry}) tính gộp từ ${tickers.length} mã đang so sánh, không phải toàn bộ ngành.` : industry ? 'Đang có mã khác ngành nên không tính chỉ số ngành.' : `${ticker} chưa được phân ngành: bấm “Thêm mã” để chọn mã so sánh.`}</p>
    </div>
  );
}
