// BCTC quý dự phòng từ VNDirect khi Vietcap lỗi. Nguồn trả theo mã khoản mục (itemCode), không có tên.
// Bảng mã theo dự án mã nguồn mở kenio94/vn-invest (fin_map.py), chỉ gồm các chỉ tiêu trang Định giá cần.
import type { Data } from './fundamental';
import type { Row } from './vietcapFigures';

// [mã chính, mã dự phòng…], tên đặt trùng mẫu BCTC để các bộ tìm theo tên dùng được
const ITEMS: Record<'balance' | 'income' | 'cash', [number[], string][]> = {
  balance: [[[12700], 'Tổng cộng tài sản'], [[13000], 'Nợ phải trả'], [[14000], 'Vốn chủ sở hữu'], [[14110], 'Vốn góp của chủ sở hữu']],
  income: [[[21001], 'Doanh thu thuần'], [[23000, 23003], 'Lợi nhuận sau thuế của cổ đông công ty mẹ']],
  cash: [[[32000], 'Lưu chuyển tiền thuần từ hoạt động kinh doanh'], [[32100, 610006], 'Tiền chi mua sắm, xây dựng tài sản cố định']],
};

export type VndRow = { itemCode: number; numericValue: number | null; fiscalDate: string };

export function toData(items: VndRow[]): Data {
  const quarters = new Map<string, Map<number, number>>();
  for (const r of items) {
    if (r.numericValue == null) continue;
    const q = quarters.get(r.fiscalDate) ?? new Map<number, number>();
    quarters.set(r.fiscalDate, q.set(Number(r.itemCode), r.numericValue));
  }
  const dates = [...quarters.keys()].sort();
  const statement = (list: [number[], string][]) => ({
    fields: list.map(([codes, titleVi]) => ({ field: `c${codes[0]}`, titleVi })),
    rows: dates.map(date => {
      const row: Row = { yearReport: Number(date.slice(0, 4)), lengthReport: Math.ceil(Number(date.slice(5, 7)) / 3) };
      for (const [codes] of list) {
        const code = codes.find(c => quarters.get(date)!.has(c));
        if (code != null) row[`c${codes[0]}`] = quarters.get(date)!.get(code);
      }
      return row;
    }),
  });
  return { balance: statement(ITEMS.balance), income: statement(ITEMS.income), cash: statement(ITEMS.cash) };
}

export async function vndirectStatements(ticker: string): Promise<Data> {
  const codes = Object.values(ITEMS).flat().flatMap(([c]) => c).join(',');
  const from = `${new Date().getFullYear() - 8}-01-01`;
  const url = `https://api-finfo.vndirect.com.vn/v4/financial_statements?q=code:${ticker}~reportType:QUARTER~fiscalDate:gte:${from}~itemCode:${codes}&sort=fiscalDate:desc&size=2000`;
  const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' }, cache: 'no-store', signal: AbortSignal.timeout(8_000) });
  if (!res.ok) throw new Error(`VNDirect trả lỗi ${res.status}`);
  const items = ((await res.json()).data ?? []) as VndRow[];
  if (!items.length) throw new Error(`VNDirect không có BCTC cho ${ticker}`);
  return toData(items);
}
