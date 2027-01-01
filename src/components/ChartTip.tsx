'use client';

type Item = { name?: unknown; value?: unknown; unit?: unknown; color?: string; payload?: { color?: string; fill?: string } };
export type TipProps = { active?: boolean; label?: unknown; payload?: readonly Item[] };

const fmt = (v: unknown) => (typeof v === 'number' ? v.toLocaleString('en-US', { maximumFractionDigits: 2 }) : '—');

/** Tooltip chung: thẻ trắng, chấm màu theo chuỗi, giá trị đậm căn phải. */
export default function ChartTip({ active, label, payload, unit = '' }: TipProps & { unit?: string }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="min-w-44 rounded-lg bg-white px-3 py-2 text-[13px] text-slate-600 shadow-xl">
      {label != null && label !== '' && <p className="mb-1 font-bold text-slate-800">{String(label)}</p>}
      {payload.map(p => (
        <p key={String(p.name)} className="flex items-center gap-2 py-0.5">
          <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: p.payload?.color ?? p.color }} />
          <span>{String(p.name)}:</span>
          <b className="ml-auto pl-5 tabular-nums text-slate-700">{fmt(p.value)}{p.unit ? ` ${String(p.unit)}` : unit}</b>
        </p>
      ))}
    </div>
  );
}
