"use client";
import { CSSProperties, useEffect, useRef, useState } from "react";

export type Stock = { symbol: string; sector: string; value: number; pct: number; buy: number; sell: number };
export type Trade = { time: string; symbol: string; side: "B" | "S"; qty: number; value: number };
type Props = { stocks?: Stock[]; trades?: Trade[]; index?: { value: number; change: number; pct: number } };
type Rect = { x: number; y: number; w: number; h: number };

const UP = "#19c964", DOWN = "#f0384a", FLAT = "#e8c20c";
const tone = (n: number) => (n > 0 ? UP : n < 0 ? DOWN : FLAT);
const fmt = (n: number, d = 1) => n.toLocaleString("vi-VN", { maximumFractionDigits: d });
const sum = <T,>(a: T[], f: (x: T) => number) => a.reduce((s, x) => s + f(x), 0);
const HUES = [205, 40, 140, 355, 265, 175, 300, 20, 230];
// [left, top, width, height] theo %, chừa trống vòng VN-Index ở giữa
const SLOTS = [[2, 28, 29, 40], [65, 4, 33, 33], [33, 66, 29, 32], [68, 42, 28, 28], [34, 2, 24, 27],
  [2, 72, 26, 26], [66, 74, 30, 24], [5, 3, 24, 21], [42, 31, 0, 0]].slice(0, 8);

// Treemap chia đôi theo giá trị, đơn vị %
function layout(items: Stock[], r: Rect): (Rect & { s: Stock })[] {
  if (items.length <= 1) return items.map((s) => ({ ...r, s }));
  const total = sum(items, (s) => s.value);
  let i = 1, acc = items[0].value;
  while (i < items.length - 1 && acc < total / 2) acc += items[i++].value;
  const k = acc / total, wide = r.w >= r.h;
  const a = wide ? { ...r, w: r.w * k } : { ...r, h: r.h * k };
  const b = wide ? { ...r, x: r.x + a.w, w: r.w - a.w } : { ...r, y: r.y + a.h, h: r.h - a.h };
  return [...layout(items.slice(0, i), a), ...layout(items.slice(i), b)];
}

// Dữ liệu mẫu để xem giao diện, không phải giá thật
const DEMO: Stock[] = ("Ngân hàng:ACB,VCB,TCB,VPB,MBB,HDB,BID,SHB|Bất động sản:VHM,VIC,VPI,NVL,DXG|" +
  "Chứng khoán:SSI,VIX,VCI,VND|Dầu khí:BSR,PVD,PLX,GAS|Thép:HPG,HSG,NKG|Thương mại:MWG,PNJ,FRT|" +
  "Thực phẩm:MSN,VNM,DBC|Vận tải:VSC,PVT,GMD").split("|").flatMap((g, j) => {
  const [sector, list] = g.split(":");
  return list.split(",").map((symbol, i) => {
    const value = Math.round((90 - j * 7) / (i * 0.6 + 1)) + 4;
    return { symbol, sector, value, pct: ((i * 7 + j * 3) % 9 - 6) / 2, buy: value * 0.1, sell: value * (0.12 + (i % 3) * 0.04) };
  });
});
const DEMO_TRADES: Trade[] = DEMO.slice(0, 12).map((s, i) => ({
  time: `09:55:${String(34 - i * 2).padStart(2, "0")}`, symbol: s.symbol, side: i % 4 ? "S" : "B", qty: 8000 + i * 900, value: 0.2 + (i % 5) * 0.15,
}));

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

export default function MoneyFlowDashboard({ stocks = DEMO, trades = DEMO_TRADES, index = { value: 1589.99, change: -15.6, pct: -0.97 } }: Props) {
  const [top, setTop] = useState(100);
  const [hover, setHover] = useState<Stock | null>(null);
  const list = [...stocks].sort((a, b) => b.value - a.value).slice(0, top);
  const sectors = Array.from(new Set(list.map((s) => s.sector))).map((name) => {
    const items = list.filter((s) => s.sector === name);
    const value = sum(items, (s) => s.value);
    return { name, items, value, pct: sum(items, (s) => s.pct * s.value) / value, net: sum(items, (s) => s.buy - s.sell) };
  }).sort((a, b) => b.value - a.value);
  const shown = sectors.slice(0, SLOTS.length);
  const maxSide = Math.max(1, ...sectors.map((s) => sum(s.items, (x) => x.buy + x.sell)));

  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: 12, padding: 12, background: "#080a24", color: "#e8eaff", font: "12px system-ui" }}>
      <div style={{ flex: "1 1 700px", overflowX: "auto" }}>
        <div style={{ ...panel, display: "flex", gap: 16, flexWrap: "wrap", alignItems: "center" }}>
          <b>Dòng tiền</b>
          <select value={top} onChange={(e) => setTop(+e.target.value)} style={{ background: "#1b1f52", color: "inherit" }}>
            {[30, 50, 100].map((n) => <option key={n} value={n}>Top {n} thanh khoản</option>)}
          </select>
          <span>Tăng / giảm / đứng: <b style={{ color: UP }}>{list.filter((s) => s.pct > 0).length}</b> / <b style={{ color: DOWN }}>{list.filter((s) => s.pct < 0).length}</b> / <b style={{ color: FLAT }}>{list.filter((s) => s.pct === 0).length}</b></span>
          {hover && <span><b>{hover.symbol}</b> {fmt(hover.pct)}% · GT {fmt(hover.value)} tỷ · Mua {fmt(hover.buy)} / Bán {fmt(hover.sell)}</span>}
        </div>
        <div style={{ position: "relative", minWidth: 700, height: 660 }}>
          <Flow targets={shown.map((s, i) => ({ x: SLOTS[i][0] + SLOTS[i][2] / 2, y: SLOTS[i][1] + SLOTS[i][3] / 2, color: tone(s.net) }))} />
          {shown.map((sec, i) => {
            const [l, t, w, h] = SLOTS[i], hue = `hsl(${HUES[i]} 80% 55%)`;
            return (
              <section key={sec.name} style={{ position: "absolute", left: `${l}%`, top: `${t}%`, width: `${w}%`, height: `${h}%`, display: "flex", flexDirection: "column", border: `1px solid ${hue}`, borderRadius: 8, overflow: "hidden", boxShadow: `0 0 18px ${hue}` }}>
                <header style={{ display: "flex", justifyContent: "space-between", padding: "3px 8px", background: `hsl(${HUES[i]} 70% 28%)`, fontWeight: 700 }}>
                  <span>{sec.name}</span><span>{fmt(sec.value, 0)} tỷ · {fmt(sec.pct, 2)}%</span>
                </header>
                <div style={{ position: "relative", flex: 1 }}>
                  {layout(sec.items, { x: 0, y: 0, w: 100, h: 100 }).map(({ s, ...r }) => (
                    <button key={s.symbol} onMouseEnter={() => setHover(s)} onFocus={() => setHover(s)} onMouseLeave={() => setHover(null)}
                      style={{ position: "absolute", left: `${r.x}%`, top: `${r.y}%`, width: `${r.w}%`, height: `${r.h}%`, background: tone(s.pct), border: "1px solid #080a24", color: "#fff", padding: 0, overflow: "hidden", fontSize: r.w * r.h > 800 ? 14 : 9, textShadow: "0 1px 2px #000" }}>
                      <b>{s.symbol}</b><br />{fmt(s.pct)}%
                    </button>
                  ))}
                </div>
              </section>
            );
          })}
          <div style={{ position: "absolute", left: "50%", top: "50%", translate: "-50% -50%", width: 120, height: 120, borderRadius: "50%", display: "grid", placeContent: "center", textAlign: "center", background: "#12143a", border: `3px solid ${tone(index.change)}`, boxShadow: `0 0 40px ${tone(index.change)}` }}>
            VN-INDEX<b style={{ fontSize: 22 }}>{fmt(index.value, 2)}</b>
            <span style={{ color: tone(index.change) }}>{fmt(index.change, 2)} ({fmt(index.pct, 2)}%)</span>
          </div>
        </div>
      </div>
      <aside style={{ flex: "1 0 260px", maxWidth: 340, display: "grid", gap: 12, alignContent: "start" }}>
        <div style={panel}>
          <b>Mua / bán chủ động theo ngành (tỷ)</b>
          {[...sectors].sort((a, b) => b.net - a.net).map((s) => (
            <div key={s.name} style={{ display: "grid", gridTemplateColumns: "90px 1fr 48px", gap: 8, alignItems: "center", marginTop: 8 }}>
              <span>{s.name}</span>
              <span style={{ display: "flex", height: 5 }}>
                <i style={{ width: `${sum(s.items, (x) => x.buy) / maxSide * 100}%`, background: UP }} />
                <i style={{ width: `${sum(s.items, (x) => x.sell) / maxSide * 100}%`, background: DOWN }} />
              </span>
              <span style={{ color: tone(s.net), textAlign: "right" }}>{fmt(s.net)}</span>
            </div>
          ))}
        </div>
        <div style={panel}>
          <b>Lệnh khớp lớn (≥ 0,2 tỷ)</b>
          {trades.filter((t) => t.value >= 0.2).slice(0, 15).map((t, i) => (
            <div key={i} style={{ display: "flex", justifyContent: "space-between", marginTop: 6 }}>
              <span>{t.time} <b>{t.symbol}</b></span>
              <span style={{ color: t.side === "B" ? UP : DOWN }}>{t.side === "B" ? "Mua" : "Bán"} {fmt(t.qty, 0)}</span>
              <span>{fmt(t.value, 2)} tỷ</span>
            </div>
          ))}
        </div>
      </aside>
    </div>
  );
}
