"use client";

import { useEffect, useState } from 'react';
import type { Logical } from 'lightweight-charts';
import { MARKS, type ChartEvent } from '@/lib/chartEvents';
import type { Api } from './DrawingLayer';
import EventModal from '@/components/EventModal';

const SIZE = 20, STEP = 23, MAX = 6;
const day = (t: number) => new Date(t * 1000).toLocaleDateString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' });
const vnDate = (d: string) => d.split('-').reverse().join('-');

type Mark = { key: string; x: number; y: number; events: ChartEvent[]; letter: string; color: string };

/** Vị trí các dấu sự kiện theo khung nhìn hiện tại của biểu đồ. */
function place(a: Api, events: ChartEvent[]): Mark[] {
  const days = a.list.map(b => day(b.time));
  const byBar = new Map<number, ChartEvent[]>();
  for (const e of events) {
    // nến cuối cùng bắt đầu không sau ngày công bố (đúng cả khung tuần, tháng)
    let i = days.length - 1;
    while (i >= 0 && days[i] > e.date) i--;
    if (i >= 0) byBar.set(i, [...(byBar.get(i) ?? []), e]);
  }
  const width = a.chart.timeScale().width(), height = a.chart.panes()[0].getHeight();
  const marks: Mark[] = [];
  for (const [i, list] of byBar) {
    const x = a.chart.timeScale().logicalToCoordinate(i as Logical);
    if (x == null || x < 0 || x > width) continue;
    const top = list.filter(e => MARKS[e.kind].top);
    const high = a.main.priceToCoordinate(a.list[i].high);
    if (high != null) {
      const extra = top.length - MAX;
      top.slice(0, MAX).forEach((e, n) => {
        const more = extra > 0 && n === MAX - 1;
        marks.push({
          key: e.id, x, y: Math.max(SIZE, high - 18 - n * STEP), events: more ? top.slice(n) : [e],
          letter: more ? `+${extra + 1}` : MARKS[e.kind].letter, color: MARKS[e.kind].color,
        });
      });
    }
    // sự kiện doanh nghiệp nằm sát đáy, mỗi loại một dấu
    const bottom = list.filter(e => !MARKS[e.kind].top);
    [...new Set(bottom.map(e => e.kind))].forEach((k, n) => marks.push({
      key: `${i}-${k}`, x, y: height - 14 - n * STEP, events: [...new Map(bottom.filter(e => e.kind === k).map(e => [e.detail || e.title, e])).values()], letter: MARKS[k].letter, color: MARKS[k].color,
    }));
  }
  return marks;
}

export default function EventLayer({ api, events, links, ticker }: { ticker: string; api: React.RefObject<Api | null>; events: ChartEvent[]; links: boolean }) {
  const [marks, setMarks] = useState<Mark[]>([]);
  const [open, setOpen] = useState('');
  const [doc, setDoc] = useState<ChartEvent | null>(null); // công bố đang xem trong pop-up

  // Cập nhật khi người dùng kéo, thu phóng hoặc đổi thang giá
  useEffect(() => {
    let frame = 0, last = '';
    const watch = () => {
      const next = api.current ? place(api.current, events) : [];
      const key = next.map(m => `${m.key}:${Math.round(m.x)}:${Math.round(m.y)}`).join();
      if (key !== last) { last = key; setMarks(next); }
      frame = requestAnimationFrame(watch);
    };
    watch();
    return () => cancelAnimationFrame(frame);
  }, [api, events]);

  // bấm ra ngoài hoặc Esc thì đóng
  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => { if (!(e.target as Element).closest('[data-event]')) setOpen(''); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(''); };
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', outside, true); document.removeEventListener('keydown', esc); };
  }, [open]);

  const active = marks.find(m => m.key === open);
  const width = api.current?.chart.timeScale().width() ?? 0;

  return (
    <>
    {doc?.url && <EventModal ticker={ticker} onClose={() => setDoc(null)}
      event={{ id: doc.id, date: doc.date, time: '', source: 'Công bố', title: doc.title, summary: doc.detail ? [doc.detail] : [], url: doc.url, files: [] }} />}
    <div className="pointer-events-none absolute inset-0 z-[5] overflow-hidden">
      {marks.map(m => (
        <button key={m.key} aria-label={`${m.events.length} sự kiện ngày ${vnDate(m.events[0].date)}`}
          data-event aria-expanded={open === m.key} onClick={() => setOpen(o => (o === m.key ? '' : m.key))}
          className="pointer-events-auto absolute grid place-content-center rounded-full border border-white/30 text-[10px] font-bold text-white"
          style={{ left: m.x - SIZE / 2, top: m.y - SIZE / 2, width: SIZE, height: SIZE, background: m.color }}>
          {m.letter}
        </button>
      ))}
      {active && (
        <div data-event
          className="pointer-events-auto absolute max-h-64 w-72 overflow-y-auto rounded-lg border border-slate-600 bg-slate-800 p-3 text-xs shadow-2xl"
          style={{
            left: active.x + 310 > width ? Math.max(4, active.x - 298) : active.x + SIZE / 2,
            ...(MARKS[active.events[0].kind].top ? { top: Math.max(4, active.y - SIZE / 2) } : { bottom: 36 }),
          }}>
          <button onClick={() => setOpen('')} aria-label="Đóng" className="float-right text-slate-400">✕</button>
          {active.events.map(e => (
            <div key={e.id} className="mb-2 last:mb-0">
              <span className="block text-slate-400">{vnDate(e.date)}</span>
              {/* sự kiện doanh nghiệp có con số thì chỉ hiện con số; mua/bán hiện ai và khối lượng */}
              {(MARKS[e.kind].top || !e.detail) && <span className="block font-semibold text-slate-100">{e.title}</span>}
              {e.detail && <b style={{ color: MARKS[e.kind].color }}>{e.detail}</b>}
              {links && e.url && (MARKS[e.kind].top || !e.detail || e.detail.includes('công bố chưa ghi')) && (
                <button type="button" onClick={() => { setDoc(e); setOpen(''); }} className="mt-1 block text-blue-400 underline">
                  {/\.pdf($|\?)/i.test(e.url) ? 'Mở file PDF' : 'Mở công bố'}
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
    </>
  );
}
