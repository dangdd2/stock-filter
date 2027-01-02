import { BASE, get, type Field, type Row } from './vietcapFigures';
import type { Data } from './fundamental';

/** BCTC theo quý; NOTE (thuyết minh, dùng cho nhóm nợ ngân hàng) lỗi thì để trống. */
const last = new Map<string, Data>();

/** Nguồn lỗi thì dùng bản tải được gần nhất (giữ trong bộ nhớ máy chủ). */
export async function loadStatements(ticker: string): Promise<Data> {
  try {
    const data = await fetchStatements(ticker);
    last.set(ticker, data);
    return data;
  } catch (e) {
    const old = last.get(ticker);
    if (old) return old;
    throw e;
  }
}

async function fetchStatements(ticker: string): Promise<Data> {
  const url = `${BASE}/${ticker}/financial-statement`;
  const order = (r: Row) => Number(r.yearReport) * 10 + Number(r.lengthReport);
  const [metrics, ...parts] = await Promise.all([
    get<Record<string, Field[]>>(`${url}/metrics`),
    ...['BALANCE_SHEET', 'INCOME_STATEMENT', 'CASH_FLOW', 'NOTE'].map(s =>
      get<{ quarters?: Row[] }>(`${url}?section=${s}&period=Q`).catch(e => { if (s === 'NOTE') return { quarters: [] }; throw e; })),
  ]);
  const [balance, income, cash, notes] = ['BALANCE_SHEET', 'INCOME_STATEMENT', 'CASH_FLOW', 'NOTE'].map((s, i) => ({
    fields: metrics[s] ?? [],
    rows: ((parts[i] as { quarters?: Row[] }).quarters ?? []).filter(r => r.lengthReport && r.lengthReport <= 4).sort((a, b) => order(a) - order(b)),
  }));
  if (!income.rows.length) throw new Error(`Không có số liệu BCTC cho ${ticker}`);
  return { balance, income, cash, notes };
}
