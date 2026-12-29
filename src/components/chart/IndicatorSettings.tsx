"use client";

import { useState } from 'react';
import { X } from 'lucide-react';
import { SOURCES, STUDIES, TUNES, type Source } from './indicators';
import type { IndConfig, LineConfig } from './IndicatorLegend';

const VOLUME = [{ name: 'Nến tăng', color: '#089981' }, { name: 'Nến giảm', color: '#f23645' }];
const STYLES = ['Liền', 'Chấm', 'Gạch'];
const field = 'w-32 rounded border border-slate-600 bg-slate-900 px-2 py-1';

interface Props { id: string; config: IndConfig; onChange: (c: IndConfig) => void; onClose: () => void }

/** Hộp cài đặt một chỉ báo: thay đổi thấy ngay trên biểu đồ, Huỷ thì trả về như lúc mở. */
export default function IndicatorSettings({ id, config, onChange, onClose }: Props) {
  const tune = TUNES[id];
  const [before] = useState(config);
  const [tab, setTab] = useState<'inputs' | 'style'>(tune?.params.length ? 'inputs' : 'style');
  // ô số giữ nguyên chữ đang gõ, chỉ áp dụng khi là số hợp lệ
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [round, setRound] = useState(0);

  const lines = id === 'vol' ? VOLUME : (tune?.run([], tune.params.map(p => p[1]), []) ?? []).map((p, i) => ({
    name: tune!.lines[i], color: p.color, bar: p.bar, dots: p.dots,
  }));
  const setLine = (i: number, l: LineConfig) => onChange({ ...config, lines: { ...config.lines, [i]: { ...config.lines?.[i], ...l } } });
  const number = (key: string, value: number, apply: (n: number) => void, opts: { min: number; max: number; step: number }) => (
    <input key={`${key}-${round}`} type="number" {...opts} value={draft[key] ?? value} className={field}
      onChange={e => {
        setDraft(d => ({ ...d, [key]: e.target.value }));
        const n = Number(e.target.value);
        if (e.target.value !== '' && n >= opts.min && n <= opts.max && (opts.step < 1 || Number.isInteger(n))) apply(n);
      }}
      onBlur={() => setDraft(d => Object.fromEntries(Object.entries(d).filter(([k]) => k !== key)))} />
  );
  const row = 'flex items-center justify-between gap-4 py-2';

  return (
    <div className="absolute inset-0 z-40 grid place-items-center bg-black/30 p-4">
      <div role="dialog" aria-label={`Cài đặt ${STUDIES[id].name}`} onKeyDown={e => { if (e.key === 'Escape') { onChange(before); onClose(); } }}
        className="flex max-h-full w-full max-w-md flex-col rounded-lg border border-slate-700 bg-[var(--chart-dialog)] text-sm shadow-2xl">
        <div className="flex items-center justify-between px-5 py-4">
          <h2 className="text-lg font-bold">{STUDIES[id].name}</h2>
          <button onClick={() => { onChange(before); onClose(); }} aria-label="Đóng"><X size={20} /></button>
        </div>
        <div className="flex gap-6 border-b border-slate-700 px-5">
          {([['inputs', 'Thông số'], ['style', 'Kiểu']] as const).map(([k, l]) => (
            <button key={k} autoFocus={tab === k} onClick={() => setTab(k)} aria-pressed={tab === k} className={`border-b-2 pb-2 ${tab === k ? 'border-[#2962ff] font-bold' : 'border-transparent text-slate-400'}`}>{l}</button>
          ))}
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-3">
          {tab === 'inputs' ? <>
            {tune?.params.map(([label, def, step], i) => (
              <label key={label} className={row}>{label}
                {number(`p${i}`, config.p?.[i] ?? def, n => onChange({ ...config, p: tune.params.map((x, k) => (k === i ? n : config.p?.[k] ?? x[1])) }),
                  { min: step ?? 1, max: 500, step: step ?? 1 })}
              </label>
            ))}
            {tune?.source && (
              <label className={row}>Nguồn giá
                <select value={config.src ?? 'close'} onChange={e => onChange({ ...config, src: e.target.value as Source })} className={field}>
                  {Object.entries(SOURCES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                </select>
              </label>
            )}
            {id !== 'vol' && <label className={row}>Dịch ngang (số nến){number('offset', config.offset ?? 0, n => onChange({ ...config, offset: n }), { min: -500, max: 500, step: 1 })}</label>}
            {tune?.levels?.map((def, i) => (
              <label key={i} className={row}>{i ? 'Mức dưới' : 'Mức trên'}
                {number(`lv${i}`, config.levels?.[i] ?? def, n => onChange({ ...config, levels: tune.levels!.map((x, k) => (k === i ? n : config.levels?.[k] ?? x)) }),
                  { min: -10000, max: 10000, step: 0.1 })}
              </label>
            ))}
          </> : lines.map((line, i) => {
            const c = config.lines?.[i] ?? {};
            const bar = 'bar' in line && line.bar, dots = 'dots' in line && line.dots;
            return (
              <div key={line.name} className="flex items-center gap-2 py-2">
                <label className="flex min-w-0 flex-1 items-center gap-2">
                  {id !== 'vol' && <input type="checkbox" checked={!c.off} onChange={e => setLine(i, { off: !e.target.checked })} />}
                  <span className="truncate">{line.name}</span>
                </label>
                {!bar && <input type="color" aria-label={`Màu ${line.name}`} value={c.color ?? line.color ?? '#38bdf8'} onChange={e => setLine(i, { color: e.target.value })} className="h-7 w-10 bg-transparent" />}
                {id !== 'vol' && !bar && !dots && <>
                  <select aria-label={`Độ dày ${line.name}`} value={c.width ?? 1} onChange={e => setLine(i, { width: Number(e.target.value) as 1 })} className="rounded border border-slate-600 bg-slate-900 px-1 py-1">
                    {[1, 2, 3, 4].map(w => <option key={w} value={w}>{w}px</option>)}
                  </select>
                  <select aria-label={`Nét ${line.name}`} value={c.style ?? 0} onChange={e => setLine(i, { style: Number(e.target.value) })} className="rounded border border-slate-600 bg-slate-900 px-1 py-1">
                    {STYLES.map((s, k) => <option key={s} value={k}>{s}</option>)}
                  </select>
                </>}
              </div>
            );
          })}
        </div>

        <div className="flex items-center gap-2 border-t border-slate-700 px-5 py-3">
          <button onClick={() => { onChange({ hidden: config.hidden }); setDraft({}); setRound(r => r + 1); }} className="rounded border border-slate-600 px-3 py-1.5">Mặc định</button>
          <button onClick={() => { onChange(before); onClose(); }} className="ml-auto rounded border border-slate-600 px-4 py-1.5">Huỷ</button>
          <button onClick={onClose} className="rounded bg-[#2962ff] px-5 py-1.5 font-bold text-white">OK</button>
        </div>
      </div>
    </div>
  );
}
