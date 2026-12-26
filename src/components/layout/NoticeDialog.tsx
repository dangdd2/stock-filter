"use client";

import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import { NOTICE_LABELS, type StockNotice } from '@/lib/stockNotices';

export default function NoticeDialog({ notice, onClose }: { notice: StockNotice; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const isPdf = /^https:\/\/[^?#]+\.pdf($|[?#])/i.test(notice.url);

  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);

  return (
    <dialog ref={ref} aria-labelledby="notice-title"
      onCancel={e => { e.preventDefault(); onClose(); }}
      onClick={e => { if (e.target === e.currentTarget) onClose(); }}
      className="m-auto w-[min(62rem,calc(100vw-2rem))] max-h-[90vh] overflow-hidden rounded-xl border border-[color:var(--lc-line-strong)] bg-[var(--lc-bg)] p-0 text-[color:var(--lc-fg)] shadow-2xl backdrop:bg-black/60">
      <div className="flex max-h-[90vh] flex-col">
        <div className="flex items-center justify-between border-b border-[color:var(--lc-line)] px-6 py-3">
          <h2 id="notice-title" className="text-lg font-bold">Chi tiết sự kiện</h2>
          <button type="button" onClick={onClose} aria-label="Đóng" className="rounded-full p-1 hover:bg-[var(--lc-hover)]">
            <X size={18} />
          </button>
        </div>
        <div className="overflow-y-auto px-6 py-4">
          <p className="text-base font-bold leading-relaxed">{notice.ticker}: {notice.title}</p>
          <p className="mt-1 flex flex-wrap gap-x-3 text-xs text-[color:var(--lc-muted-2)]">
            <span className="text-[color:var(--lc-green)]">{NOTICE_LABELS[notice.kind]}</span>
            <span>{notice.date.split('-').reverse().join('/')} {notice.time}</span>
            {notice.exDate && <span>Ngày GDKHQ: {notice.exDate}</span>}
          </p>
          {notice.summary.map((line, i) => <p key={i} className="mt-2 text-sm leading-relaxed">{line}</p>)}
          {isPdf && (
            <iframe src={notice.url} title="Tài liệu công bố" className="mt-4 h-[60vh] w-full rounded border border-[color:var(--lc-line)] bg-white" />
          )}
          <a href={notice.url} target="_blank" rel="noopener noreferrer" className="mt-3 inline-block text-sm underline text-[color:var(--lc-green)]">
            {isPdf ? 'Mở tài liệu trong tab mới' : 'Xem tin gốc'}
          </a>
        </div>
      </div>
    </dialog>
  );
}
