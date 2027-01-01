"use client";

import { useEffect, useState, type ReactNode } from 'react';
import { Maximize, Minimize } from 'lucide-react';

/** Khối có nút phóng to toàn cửa sổ. Không dùng Fullscreen API để pop-up biểu đồ vẫn nổi lên trên được. */
export default function Expandable({ children, className = 'min-w-0' }: { children: (full: boolean, button: ReactNode) => ReactNode; className?: string }) {
  const [full, setFull] = useState(false);
  useEffect(() => {
    if (!full) return;
    // đang mở pop-up biểu đồ thì Esc không đóng khối bên dưới
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.querySelector('[role="dialog"]:not([hidden])')) setFull(false); };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = ''; };
  }, [full]);
  const label = full ? 'Thu nhỏ' : 'Phóng to';
  const button = (
    <button onClick={() => setFull(f => !f)} title={label} aria-label={label} className="shrink-0 rounded-lg border border-slate-700 p-1.5 text-slate-400 hover:bg-slate-700">
      {full ? <Minimize size={14} /> : <Maximize size={14} />}
    </button>
  );
  return <div className={full ? 'thin-scroll fixed inset-0 z-40 overflow-auto bg-slate-900 p-3' : className}>{children(full, button)}</div>;
}
