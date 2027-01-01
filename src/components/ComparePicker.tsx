'use client';
import { useEffect, useState } from 'react';
import { GripVertical, X } from 'lucide-react';
import { SECTOR_MAP } from '@/lib/sectors';

const MAX_PEERS = 5;

/** Hộp thoại chọn mã so sánh: thêm, xoá, kéo để đổi thứ tự. Chỉ áp dụng khi bấm Lưu. */
export default function ComparePicker({ ticker, peers, onSave, onClose }: { ticker: string; peers: string[]; onSave: (peers: string[]) => void; onClose: () => void }) {
  const [list, setList] = useState(peers);
  const [names, setNames] = useState<Record<string, string>>({});
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [drag, setDrag] = useState<number | null>(null);
  useEffect(() => { fetch('/api/company-names').then(r => r.json()).then(j => setNames(j.names ?? {})).catch(() => {}); }, []);

  const add = (code: string) => {
    if (list.length >= MAX_PEERS) return setError(`Tối đa ${MAX_PEERS} mã so sánh. Xoá bớt một mã trước.`);
    if (code === ticker || list.includes(code)) return setError(`${code} đã có trong danh sách.`);
    if (!/^[A-Z0-9]{3,10}$/.test(code) || (Object.keys(names).length && !(code in names))) return setError(`Không tìm thấy mã ${code}.`);
    setList([...list, code]); setText(''); setError('');
  };
  const move = (from: number, to: number) => {
    if (to < 0 || to >= list.length) return;
    const next = [...list];
    next.splice(to, 0, ...next.splice(from, 1));
    setList(next);
  };
  const suggestions = Object.keys(SECTOR_MAP).filter(c => SECTOR_MAP[c] === SECTOR_MAP[ticker] && c !== ticker && !list.includes(c)).slice(0, 8);
  const cells = (code: string) => <>
    <b className="w-14">{code}</b>
    <span className="w-28 shrink-0 uppercase text-slate-300">{SECTOR_MAP[code] ?? 'Chưa rõ'}</span>
    <span className="min-w-0 flex-1 truncate" title={names[code]}>{names[code]}</span>
  </>;

  return (
    <dialog ref={d => { if (d && !d.open) d.showModal(); }} onClose={onClose} aria-label="Chọn mã so sánh" className="m-auto w-[min(56rem,95vw)] rounded-lg bg-[#1a1b29] text-sm text-slate-100 backdrop:bg-black/60">
      <div className="flex items-center justify-between bg-[#1f2132] px-4 py-3">
        <h2 className="text-lg font-bold">Thêm mã so sánh</h2>
        <button onClick={onClose} aria-label="Đóng"><X size={18} /></button>
      </div>
      <div className="space-y-2 p-4">
        <form onSubmit={e => { e.preventDefault(); add(text.trim().toUpperCase()); }}>
          <label className="block pb-1" htmlFor="peer">Mã chứng khoán</label>
          <input id="peer" autoFocus value={text} onChange={e => setText(e.target.value)} placeholder="Nhập mã rồi nhấn Enter" className="w-64 rounded border border-[#5b2a86] bg-[#262a3b] px-3 py-2 uppercase placeholder:normal-case" />
          {error && <p role="alert" className="pt-1 text-[#f0245a]">{error}</p>}
        </form>
        {suggestions.length > 0 && <p className="flex flex-wrap items-center gap-1">Cùng ngành: {suggestions.map(c => <button key={c} onClick={() => add(c)} className="rounded-full border border-[#5b2a86] px-2 text-[#c58bff]">+ {c}</button>)}</p>}
        <ul className="border border-[#33374a]">
          <li className="flex items-center gap-3 px-3 py-2"><span className="w-4" />{cells(ticker)}<span className="w-4" /></li>
          {list.map((code, i) => (
            <li key={code} draggable onDragStart={() => setDrag(i)} onDragOver={e => e.preventDefault()} onDrop={() => { if (drag != null) move(drag, i); setDrag(null); }} className="flex items-center gap-3 border-t border-[#33374a] px-3 py-2 hover:bg-[#332b5e]">
              <button aria-label={`Đổi vị trí ${code} (phím mũi tên lên, xuống)`} onKeyDown={e => { if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); move(i, i + (e.key === 'ArrowUp' ? -1 : 1)); } }} className="w-4 cursor-grab"><GripVertical size={16} /></button>
              {cells(code)}
              <button onClick={() => setList(list.filter(c => c !== code))} aria-label={`Bỏ ${code}`} className="w-4"><X size={16} /></button>
            </li>
          ))}
        </ul>
        <p className="italic text-slate-400">Khi so sánh các mã khác ngành, cột Chỉ số ngành sẽ để trống.</p>
      </div>
      <div className="flex justify-end gap-2 border-t border-[#33374a] p-3">
        <button onClick={onClose} className="rounded-full bg-slate-600 px-5 py-1.5">Đóng</button>
        <button onClick={() => { onSave(list); onClose(); }} className="rounded-full bg-[#5b2a86] px-5 py-1.5 font-bold">Lưu</button>
      </div>
    </dialog>
  );
}
