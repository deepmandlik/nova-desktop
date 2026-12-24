import type { IChartApi, ISeriesApi } from "lightweight-charts";
import { PointerEvent, useEffect, useReducer, useState } from "react";

export type Tool = "cursor" | "trend" | "level" | "box" | "measure";
type Pt = { t: number; p: number };
export type Drawing = { id: string; kind: "trend" | "level" | "box"; a: Pt; b: Pt };
type Bar = { time: number };

/** Lines and boxes over the chart. Points are kept as date + price, so they stay put when the chart moves. */
export function Drawings({ chart, series, bars, tool, done, items, save, sel, setSel }: { chart: IChartApi; series: ISeriesApi<never>; bars: Bar[]; tool: Tool; done: () => void; items: Drawing[]; save: (d: Drawing[]) => void; sel: string | null; setSel: (id: string | null) => void }) {
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  const [live, setLive] = useState<{ a: Pt; b: Pt } | null>(null);
  const [fixed, setFixed] = useState(false);
  useEffect(() => { setLive(null); setFixed(false); }, [tool, bars]);
  useEffect(() => {
    // The library has no "price axis moved" event, so also follow the pointer while it is on the chart.
    let f = 0; const go = () => { cancelAnimationFrame(f); f = requestAnimationFrame(redraw); };
    const box = chart.chartElement(), ts = chart.timeScale();
    ts.subscribeVisibleLogicalRangeChange(go); ts.subscribeSizeChange(go); go();
    for (const e of ["pointermove", "wheel", "dblclick"]) box.addEventListener(e, go, { passive: true });
    return () => { cancelAnimationFrame(f); try { ts.unsubscribeVisibleLogicalRangeChange(go); ts.unsubscribeSizeChange(go); } catch { /* chart already removed */ } for (const e of ["pointermove", "wheel", "dblclick"]) box.removeEventListener(e, go); };
  }, [chart]);
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === "Escape" && tool !== "cursor") { e.stopPropagation(); done(); } }; addEventListener("keydown", k, true); return () => removeEventListener("keydown", k, true); }, [tool, done]);

  const near = (t: number) => { let lo = 0, hi = bars.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (bars[m].time < t) lo = m + 1; else hi = m; } return lo > 0 && t - bars[lo - 1].time < bars[lo].time - t ? lo - 1 : lo; };
  const xy = (q: Pt) => { const x = chart.timeScale().logicalToCoordinate(near(q.t) as never), y = series.priceToCoordinate(q.p); return x == null || y == null ? null : { x: x as number, y: y as number }; };
  const at = (e: PointerEvent): Pt | null => {
    const r = e.currentTarget.getBoundingClientRect(), i = chart.timeScale().coordinateToLogical(e.clientX - r.left), p = series.coordinateToPrice(e.clientY - r.top);
    return i == null || p == null ? null : { t: bars[Math.max(0, Math.min(bars.length - 1, Math.round(i as number)))].time, p: p as number };
  };
  const down = (e: PointerEvent) => {
    const q = at(e); if (!q) return;
    if (tool === "level") { save([...items, { id: crypto.randomUUID(), kind: "level", a: q, b: q }]); done(); }
    else if (!live || fixed) { setLive({ a: q, b: q }); setFixed(false); }
    else if (tool === "measure") { setLive({ ...live, b: q }); setFixed(true); }
    else if (tool === "trend" || tool === "box") { save([...items, { id: crypto.randomUUID(), kind: tool, a: live.a, b: q }]); done(); }
  };
  const w = chart.timeScale().width(), h = chart.panes()[0]?.getHeight() ?? 0;
  const shape = (d: { kind: string; a: Pt; b: Pt }, on: boolean, extra: object = {}) => {
    const a = xy(d.a), b = xy(d.b); if (!a || !b) return null;
    const c = { stroke: "var(--accent)", strokeWidth: on ? 3 : 2, fill: "none", ...extra };
    if (d.kind === "level") return <g {...extra}><line x1="0" x2={w} y1={a.y} y2={a.y} {...c} /><text x={w - 8} y={a.y - 6} textAnchor="end" fontSize="12" fontWeight="600" fill="var(--accent)">{d.a.p.toFixed(2)}</text></g>;
    if (d.kind === "trend") return <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} {...c} />;
    return <rect x={Math.min(a.x, b.x)} y={Math.min(a.y, b.y)} width={Math.abs(a.x - b.x)} height={Math.abs(a.y - b.y)} rx="2" {...c} fill="var(--accent)" fillOpacity=".1" />;
  };
  const m = tool === "measure" && live ? { a: xy(live.a), b: xy(live.b) } : null;
  return (
    <svg className="tv-draw" width={w} height={h} style={{ pointerEvents: tool === "cursor" ? "none" : "all", cursor: tool === "cursor" ? undefined : "crosshair" }} onPointerDown={down} onPointerMove={(e) => { if (live && !fixed) { const q = at(e); if (q) setLive({ ...live, b: q }); } }}>
      {items.map((d) => <g key={d.id}>{shape(d, d.id === sel)}{tool === "cursor" && shape(d, false, { stroke: "transparent", strokeWidth: 14, fill: "none", fillOpacity: 0, style: { pointerEvents: "stroke", cursor: "pointer" }, onPointerDown: (e: PointerEvent) => { e.stopPropagation(); setSel(d.id === sel ? null : d.id); } })}</g>)}
      {live && (tool === "trend" || tool === "box") && shape({ kind: tool, ...live }, false, { strokeDasharray: "5 4" })}
      {m?.a && m.b && live && (() => { const ch = live.b.p - live.a.p, up = ch >= 0, n = Math.abs(near(live.b.t) - near(live.a.t)), tx = Math.min(w - 170, Math.max(4, (m.a.x + m.b.x) / 2 - 80)), ty = Math.max(4, Math.min(h - 50, Math.min(m.a.y, m.b.y) - 52));
        return <g><rect x={Math.min(m.a.x, m.b.x)} y={Math.min(m.a.y, m.b.y)} width={Math.abs(m.a.x - m.b.x)} height={Math.abs(m.a.y - m.b.y)} fill={up ? "var(--up)" : "var(--down)"} fillOpacity=".14" stroke={up ? "var(--up)" : "var(--down)"} />
          <rect x={tx} y={ty} width="164" height="44" rx="10" fill="var(--btn)" /><text x={tx + 82} y={ty + 19} textAnchor="middle" fontSize="13" fontWeight="600" fill="var(--btn-ink)">{up ? "+" : "−"}{Math.abs(ch).toFixed(2)} ({up ? "+" : "−"}{Math.abs((ch / live.a.p) * 100).toFixed(1)}%)</text><text x={tx + 82} y={ty + 35} textAnchor="middle" fontSize="11.5" fill="var(--btn-ink)" opacity=".75">{n} candle{n === 1 ? "" : "s"}</text></g>; })()}
    </svg>);
}
