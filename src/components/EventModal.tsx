'use client';

import { useEffect, useRef, useState } from 'react';
import { ExternalLink, X } from 'lucide-react';
import type { CompanyEvent } from '@/lib/companyEvents';
import { isAllowedPdfUrl } from '@/lib/pdfHosts';

export default function EventModal({ event: e, ticker, onClose }: { event: CompanyEvent; ticker: string; onClose: () => void }) {
  const files = e.files.length ? e.files : [{ name: e.title, url: e.url }];
  const [url, setUrl] = useState(e.url);
  const ref = useRef<HTMLDialogElement>(null);
  // VNDirect/Simplize không phải lúc nào cũng có đuôi .pdf, nên thử proxy với mọi file thuộc tên miền cho phép
  const canEmbed = isAllowedPdfUrl(url) && !url.includes('dstock.vndirect.com.vn/tin-tuc/');

  useEffect(() => { ref.current?.showModal(); }, []);

  return (
    <dialog ref={ref} onClose={onClose} onClick={ev => { if (ev.target === ev.currentTarget) onClose(); }}
      className="m-auto h-[92vh] w-[min(1100px,96vw)] max-w-none rounded-xl border border-slate-600 bg-slate-800 p-0 text-slate-100 backdrop:bg-black/70">
      <div className="flex h-full flex-col">
        <div className="flex items-start gap-3 border-b border-slate-700 p-4">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold">{e.title}</p>
            <p className="text-xs text-slate-400">{ticker} · {e.source} · {e.date.split('-').reverse().join('/')}</p>
          </div>
          <a href={url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 text-xs text-violet-300 hover:underline"><ExternalLink size={14}/> Mở file gốc</a>
          <button onClick={onClose} aria-label="Đóng" className="text-slate-400 hover:text-white"><X size={18}/></button>
        </div>
        {files.length > 1 && (
          <div className="flex flex-wrap gap-2 border-b border-slate-700 px-4 py-2">
            {files.map(f => (
              <button key={f.url} onClick={() => setUrl(f.url)}
                className={`rounded px-2 py-1 text-xs ${url === f.url ? 'bg-violet-500/25 text-violet-200' : 'text-slate-400 hover:bg-slate-700'}`}>{f.name}</button>
            ))}
          </div>
        )}
        {canEmbed
          ? <iframe key={url} src={`/api/events/pdf?url=${encodeURIComponent(url)}`} title={e.title} className="min-h-0 flex-1 bg-white" />
          : (
            <div className="flex-1 overflow-auto p-5 text-sm leading-relaxed">
              {e.summary.map((line, i) => <p key={i} className="mb-2">{line}</p>)}
              <p className="text-slate-400">Không xem trực tiếp được tài liệu này. Bấm “Mở file gốc”.</p>
            </div>
          )}
      </div>
    </dialog>
  );
}
