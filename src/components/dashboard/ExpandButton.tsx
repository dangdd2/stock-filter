import { Maximize, Minimize } from 'lucide-react';

export default function ExpandButton({ full, onClick, className = '' }: { full: boolean; onClick: () => void; className?: string }) {
  const label = full ? 'Thu nhỏ' : 'Phóng to';
  return (
    <button onClick={onClick} title={label} aria-label={label} aria-pressed={full} className={`shrink-0 rounded-md p-1.5 text-slate-400 hover:bg-slate-700 ${className}`}>
      {full ? <Minimize size={16} /> : <Maximize size={16} />}
    </button>
  );
}
