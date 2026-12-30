'use client';
import { useEffect, useState } from 'react';

type Obj = Record<string, unknown>;

export function useSource(ticker: string, tab: string) {
  const [state, setState] = useState<{ key: string; data?: unknown; error?: string }>({ key: '' });
  const key = `${ticker}/${tab}`;
  useEffect(() => {
    let live = true;
    fetch(`/api/fundamental/${key}`)
      .then(async r => { const j = await r.json(); if (live) setState({ key, data: j.data, error: j.error }); })
      .catch(() => { if (live) setState({ key, error: 'Không kết nối được máy chủ. Thử lại sau.' }); });
    return () => { live = false; };
  }, [key]);
  return state.key === key ? state : { key };
}

/** Mảng bản ghi đầu tiên trong phản hồi (các nguồn bọc dữ liệu ở độ sâu khác nhau). */
export function records(v: unknown): Obj[] {
  if (Array.isArray(v)) return v.filter(x => x && typeof x === 'object') as Obj[];
  if (v && typeof v === 'object') for (const child of Object.values(v)) { const r = records(child); if (r.length) return r; }
  return [];
}

const LABELS: Record<string, string> = {
  ownerName: 'Tên', positionName: 'Chức vụ', quantity: 'Số cổ phiếu', percentage: 'Tỷ lệ', updateDate: 'Cập nhật',
  Ngay: 'Ngày', TransactionMan: 'Người giao dịch', TransactionManPosition: 'Chức vụ', PlanBuyVolume: 'Đăng ký mua',
  PlanSellVolume: 'Đăng ký bán', RealBuyVolume: 'Đã mua', RealSellVolume: 'Đã bán', KLGDRong: 'KL ròng', GTDGRong: 'GT ròng',
  KLMua: 'KL mua', GtMua: 'GT mua', KLBan: 'KL bán', GtBan: 'GT bán', RoomConLai: 'Room còn lại', DangSoHuu: 'Đang sở hữu',
};
const show = (v: unknown) => {
  if (typeof v === 'number') return v.toLocaleString('vi-VN', { maximumFractionDigits: 4 });
  const ms = typeof v === 'string' ? /\/Date\((\d+)/.exec(v)?.[1] : undefined;
  return ms ? new Date(Number(ms)).toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' }) : String(v ?? '—');
};

export function Records({ ticker, tab }: { ticker: string; tab: string }) {
  const { data, error } = useSource(ticker, tab);
  if (error) return <p>{error}</p>;
  if (data === undefined) return <p>Đang tải…</p>;
  let rows = records(data);
  if (tab === 'docs') {
    rows = rows.filter(r => /báo cáo tài chính|bctc/i.test(String(r.newsTitle)));
    return rows.length ? (
      <ul className="space-y-1">{rows.map((r, i) => (
        <li key={i}><a className="text-blue-400 underline" target="_blank" rel="noreferrer" href={`https://dstock.vndirect.com.vn/tin-tuc/${ticker}/${r.newsId}`}>{show(r.newsDate)}: {String(r.newsTitle)}</a></li>
      ))}</ul>
    ) : <p>Chưa tìm thấy công bố BCTC của {ticker}.</p>;
  }
  if (!rows.length) return <p>Nguồn chưa có dữ liệu cho {ticker}.</p>;
  const keys = Object.keys(rows[0]).filter(k => !/(^id$|Id$|Code$|^ticker$|^symbol$|NameEn$|^en_)/i.test(k));
  return (
    <div className="max-h-[70vh] overflow-auto rounded-lg border border-slate-700">
      <table className="w-full text-sm tabular-nums">
        <thead className="sticky top-0 bg-slate-800"><tr>{keys.map(k => <th key={k} className="p-2 text-left">{LABELS[k] ?? k}</th>)}</tr></thead>
        <tbody>{rows.slice(0, 100).map((r, i) => <tr key={i} className="border-t border-slate-800">{keys.map(k => <td key={k} className="p-2">{show(r[k])}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}

export function Profile({ ticker }: { ticker: string }) {
  const { data, error } = useSource(ticker, 'profile');
  if (error) return <p>{error}</p>;
  if (!data) return <p>Đang tải…</p>;
  const d = data as Obj;
  const items: [string, unknown][] = [
    ['Tên công ty', d.viOrganName ?? d.organName], ['Sàn', d.comGroupCode ?? d.exchange], ['Ngành', d.sectorVn ?? d.sector],
    ['Vốn điều lệ (đ)', d.charterCapital], ['Vốn hóa (đ)', d.marketCap], ['Số cổ phiếu', d.numberOfSharesMktCap],
  ];
  return (
    <div className="space-y-3">
      <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1 text-sm">{items.map(([k, v]) => <div key={k} className="contents"><dt className="text-slate-500">{k}</dt><dd>{show(v)}</dd></div>)}</dl>
      <p className="max-w-3xl text-sm leading-relaxed">{String(d.profile ?? '').replace(/<[^>]+>/g, ' ')}</p>
    </div>
  );
}
