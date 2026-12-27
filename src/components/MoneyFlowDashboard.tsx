"use client";
import { CSSProperties, useEffect, useRef, useState } from "react";
import { getSector } from "@/lib/sectors";
import type { StockIndicatorResult } from "@/types";

type Stock = { symbol: string; sector: string; value: number; pct: number; price: number; change: number | null; volume: number; avg: number | null; rel: number | null };
type Rect = { x: number; y: number; w: number; h: number };

const UP = "#19c964", DOWN = "#f0384a", FLAT = "#e8c20c";
export const tone = (n: number) => (n > 0 ? UP : n < 0 ? DOWN : FLAT);
const fmt = (n: number, d = 1) => n.toLocaleString("vi-VN", { maximumFractionDigits: d });
const sum = <T,>(a: T[], f: (x: T) => number) => a.reduce((s, x) => s + f(x), 0);
const HUES = [205, 40, 140, 355, 265, 175, 300, 20, 230];
// [left, top, width, height] theo %, chừa trống vòng VN-Index ở giữa
const SLOTS = [[2, 28, 29, 40], [65, 4, 33, 33], [33, 66, 29, 32], [68, 42, 28, 28], [34, 2, 24, 27],
  [2, 72, 26, 26], [66, 74, 30, 24], [5, 3, 24, 21], [42, 31, 0, 0]].slice(0, 8);

// Treemap chia đôi theo giá trị, đơn vị %
export function layout<T extends { value: number }>(items: T[], r: Rect): (Rect & { s: T })[] {
  if (items.length <= 1) return items.map((s) => ({ ...r, s }));
  const total = sum(items, (s) => s.value);
  let i = 1, acc = items[0].value;
  while (i < items.length - 1 && acc < total / 2) acc += items[i++].value;
  const k = acc / total, wide = r.w >= r.h;
  const a = wide ? { ...r, w: r.w * k } : { ...r, h: r.h * k };
  const b = wide ? { ...r, x: r.x + a.w, w: r.w - a.w } : { ...r, y: r.y + a.h, h: r.h - a.h };
  return [...layout(items.slice(0, i), a), ...layout(items.slice(i), b)];
}

const panel: CSSProperties = { background: "rgba(14,16,48,.85)", border: "1px solid #2a2f6b", borderRadius: 10, padding: 12 };

function Flow({ targets }: { targets: { x: number; y: number; color: string }[] }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const key = JSON.stringify(targets);
  useEffect(() => {
    const c = ref.current, g = c?.getContext("2d");
    if (!c || !g || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const list: { x: number; y: number; color: string }[] = JSON.parse(key);
    let id = 0;
    const draw = (t: number) => {
      const W = (c.width = c.clientWidth), H = (c.height = c.clientHeight);
      list.forEach((p, j) => {
        for (let i = 0; i < 24; i++) {
          let k = (t / 4000 + i / 24 + j * 0.13) % 1;
          if (p.color === UP) k = 1 - k; // mua ròng chảy vào tâm, bán ròng chảy ra
          const off = Math.sin(i * 12.9) * 22 * k;
          g.globalAlpha = 1 - k * 0.6;
          g.fillStyle = p.color;
          g.beginPath();
          g.arc(W / 2 + (p.x / 100 * W - W / 2) * k + off, H / 2 + (p.y / 100 * H - H / 2) * k - off, 1 + (i % 3), 0, 7);
          g.fill();
        }
      });
      id = requestAnimationFrame(draw);
    };
    id = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(id);
  }, [key]);
  return <canvas ref={ref} style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }} />;
}

export default function MoneyFlowDashboard({ data, compact = false }: { data: StockIndicatorResult[]; compact?: boolean }) {
  const [top, setTop] = useState(compact ? 50 : 100);
  const [hover, setHover] = useState<{ symbol: string; x: number; y: number } | null>(null);
  const list: Stock[] = data
    .filter((d) => !d.error && d.price > 0 && d.volume > 0)
    .map((d) => ({ symbol: d.ticker, sector: getSector(d.ticker), value: (d.price * d.volume) / 1e9, pct: d.changePct ?? 0,
      price: d.price, change: d.change ?? null, volume: d.volume, avg: d.avgVolume20d ?? null, rel: d.relVolume ?? null }))
    .sort((a, b) => b.value - a.value)
    .slice(0, top);
  const tip = list.find((s) => s.symbol === hover?.symbol); // đọc từ list để tooltip đổi theo lần làm mới
  const avgPct = list.length ? sum(list, (s) => s.pct) / list.length : 0;
  const sectors = Array.from(new Set(list.map((s) => s.sector))).map((name) => {
    const items = list.filter((s) => s.sector === name);
    const value = sum(items, (s) => s.value);
    return { name, items, value, pct: sum(items, (s) => s.pct * s.value) / value };
  }).sort((a, b) => b.value - a.value);
  const shown = sectors.slice(0, SLOTS.length);

  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: 12, padding: 12, background: "#080a24", color: "#e8eaff", font: "12px system-ui" }}>
      <div style={{ flex: compact ? "1 1 100%" : "1 1 700px", overflowX: "auto" }}>
        <div style={{ ...panel, display: "flex", gap: 16, flexWrap: "wrap", alignItems: "center" }}>
          <b>Dòng tiền</b>
          <select value={top} onChange={(e) => setTop(+e.target.value)} style={{ background: "#1b1f52", color: "inherit" }}>
            {[30, 50, 100].map((n) => <option key={n} value={n}>Top {n} thanh khoản</option>)}
          </select>
          <span>Tăng / giảm / đứng: <b style={{ color: UP }}>{list.filter((s) => s.pct > 0).length}</b> / <b style={{ color: DOWN }}>{list.filter((s) => s.pct < 0).length}</b> / <b style={{ color: FLAT }}>{list.filter((s) => s.pct === 0).length}</b></span>
        </div>
        <div style={{ position: "relative", minWidth: compact ? 480 : 700, height: compact ? 460 : 660 }}>
          <Flow targets={shown.map((s, i) => ({ x: SLOTS[i][0] + SLOTS[i][2] / 2, y: SLOTS[i][1] + SLOTS[i][3] / 2, color: tone(s.pct) }))} />
          {shown.map((sec, i) => {
            const [l, t, w, h] = SLOTS[i], hue = `hsl(${HUES[i]} 80% 55%)`;
            return (
              <section key={sec.name} style={{ position: "absolute", left: `${l}%`, top: `${t}%`, width: `${w}%`, height: `${h}%`, display: "flex", flexDirection: "column", border: `1px solid ${hue}`, borderRadius: 8, overflow: "hidden", boxShadow: `0 0 18px ${hue}` }}>
                <header style={{ display: "flex", justifyContent: "space-between", padding: "3px 8px", background: `hsl(${HUES[i]} 70% 28%)`, fontWeight: 700 }}>
                  <span>{sec.name}</span><span>{!compact && `${fmt(sec.value, 0)} tỷ · `}{fmt(sec.pct, 2)}%</span>
                </header>
                <div style={{ position: "relative", flex: 1 }}>
                  {layout(sec.items, { x: 0, y: 0, w: 100, h: 100 }).map(({ s, ...r }) => (
                    <button key={s.symbol} onMouseMove={(e) => setHover({ symbol: s.symbol, x: e.clientX, y: e.clientY })} onMouseLeave={() => setHover(null)} onBlur={() => setHover(null)}
                      onFocus={(e) => { const b = e.currentTarget.getBoundingClientRect(); setHover({ symbol: s.symbol, x: b.right, y: b.bottom }); }}
                      style={{ position: "absolute", left: `${r.x}%`, top: `${r.y}%`, width: `${r.w}%`, height: `${r.h}%`, background: tone(s.pct), border: "1px solid #080a24", color: "#fff", padding: 0, overflow: "hidden", fontSize: r.w * r.h > 800 ? 14 : 9, textShadow: "0 1px 2px #000" }}>
                      <b>{s.symbol}</b><br />{fmt(s.pct)}%
                    </button>
                  ))}
                </div>
              </section>
            );
          })}
          <div style={{ position: "absolute", left: "50%", top: "50%", translate: "-50% -50%", width: 120, height: 120, borderRadius: "50%", display: "grid", placeContent: "center", textAlign: "center", background: "#12143a", border: `3px solid ${tone(avgPct)}`, boxShadow: `0 0 40px ${tone(avgPct)}` }}>
            TB {list.length} mã<b style={{ fontSize: 22, color: tone(avgPct) }}>{fmt(avgPct, 2)}%</b>
            <span>GT {fmt(sum(list, (s) => s.value), 0)} tỷ</span>
          </div>
        </div>
      </div>
      {!compact && <aside style={{ ...panel, flex: "1 0 240px", maxWidth: 340, alignSelf: "start" }}>
        <b>Giá trị khớp theo ngành (ước tính)</b>
        {sectors.map((s) => (
          <div key={s.name} style={{ display: "flex", justifyContent: "space-between", gap: 8, marginTop: 8 }}>
            <span style={{ flex: 1 }}>{s.name}</span><span>{fmt(s.value, 0)} tỷ</span>
            <span style={{ color: tone(s.pct), width: 56, textAlign: "right" }}>{fmt(s.pct, 2)}%</span>
          </div>
        ))}
      </aside>}
      {tip && hover && (
        <div role="tooltip" style={{ ...panel, position: "fixed", zIndex: 50, pointerEvents: "none", width: 250, font: "13px system-ui",
          left: Math.max(8, Math.min(hover.x + 14, window.innerWidth - 260)), top: hover.y > window.innerHeight - 260 ? hover.y - 240 : hover.y + 14 }}>
          <div style={{ color: tone(tip.pct), fontSize: 15 }}>
            <b>{tip.symbol}</b> {fmt(tip.price / 1000, 2)} {tip.change !== null && fmt(tip.change / 1000, 2)} ({fmt(tip.pct, 2)}%)
          </div>
          <div style={{ color: "#9aa0d0", marginBottom: 6 }}>{tip.sector}</div>
          {[
            ["KL khớp", fmt(tip.volume, 0)],
            ["GT khớp (ước)", `${fmt(tip.value)} tỷ`],
            ["KL TB 20 phiên", tip.avg === null ? "—" : fmt(tip.avg, 0)],
            ["So với TB 20 phiên", tip.rel === null ? "—" : `${fmt(tip.rel, 2)} lần`],
            ["Mua chủ động", "—"], ["Bán chủ động", "—"], ["Tỷ lệ mua", "—"],
          ].map(([label, v]) => (
            <div key={label} style={{ display: "flex", justifyContent: "space-between", marginTop: 3 }}><span style={{ color: "#9aa0d0" }}>{label}</span><span>{v}</span></div>
          ))}
        </div>
      )}
    </div>
  );
}
