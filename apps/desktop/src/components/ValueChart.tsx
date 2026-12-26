import { useRef, useState } from "react";
import { pct, usd } from "../api";

export type Point = { date: string; value: number; put: number; you: number; bench: number; dd: number };
const day = (d: string, o: Intl.DateTimeFormatOptions = { day: "numeric", month: "short", year: "numeric" }) => new Date(d + "T12:00").toLocaleDateString("en-GB", o);
/** Round steps for an axis: at most five lines between the lowest and the highest value. */
export function steps(lo: number, hi: number, most = 5): number[] {
  const raw = (hi - lo || 1) / most, p = 10 ** Math.floor(Math.log10(raw)), s = [1, 2, 2.5, 5, 10].map((k) => k * p).find((k) => k >= raw)!, out: number[] = [];
  for (let v = Math.ceil(lo / s) * s; v <= hi + s * 1e-9; v += s) out.push(Math.abs(v) < s * 1e-9 ? 0 : v);
  return out;
}
const short = (v: number) => (Math.abs(v) >= 1e6 ? `${v < 0 ? "−" : ""}$${(Math.abs(v) / 1e6).toFixed(1)}M` : Math.abs(v) >= 1000 ? `${v < 0 ? "−" : ""}$${+(Math.abs(v) / 1000).toFixed(1)}k` : usd(v));

/** What the account is worth, or how it did against the market, with the drop from the last high right below. Both share the same dates and the same pointer. */
export function ValueChart({ rows, mode, bench }: { rows: Point[]; mode: "value" | "perf"; bench: string }) {
  const box = useRef<HTMLDivElement>(null), [at, setAt] = useState<number | null>(null);
  if (rows.length < 2) return <p className="mut framewait" style={{ position: "static", flex: 1 }}>The chart starts after a few days of history.</p>;
  const a = rows.map((r) => (mode === "value" ? r.value : r.you)), b = rows.map((r) => (mode === "value" ? r.put : r.bench)), all = [...a, ...b], lo0 = Math.min(...all), hi0 = Math.max(...all), pad = (hi0 - lo0 || 1) * 0.06, lo = lo0 - pad, hi = hi0 + pad;
  const worst = Math.min(...rows.map((r) => r.dd)), now = rows[rows.length - 1].dd, deep = Math.min(worst * 1.08, -0.01), n = rows.length - 1;
  const X = (i: number) => (i / n) * 1000, Y = (v: number) => ((hi - v) / (hi - lo)) * 1000, D = (v: number) => (v / deep) * 1000;
  const path = (v: number[], y: (k: number) => number) => v.map((k, i) => `${X(i).toFixed(1)},${y(k).toFixed(1)}`).join(" ");
  const main = path(a, Y), dd = path(rows.map((r) => r.dd), D), col = mode === "value" ? "var(--accent)" : "var(--up)", h = at == null ? null : rows[at];
  const move = (x: number) => { const r = box.current?.getBoundingClientRect(); if (r) { const w = r.width - 56; setAt(Math.max(0, Math.min(n, Math.round(((x - r.left) / w) * n)))); } };
  const Lines = ({ v, y, f }: { v: number[]; y: (k: number) => number; f: (k: number) => string }) => <>{v.map((k) => <div key={k} className="gl2" style={{ top: `${y(k) / 10}%` }}><span>{f(k)}</span></div>)}</>;
  const show = mode === "value" ? short : (v: number) => pct(v, 0);
  return (
    <div className="vchart" ref={box} onMouseMove={(e) => move(e.clientX)} onMouseLeave={() => setAt(null)}>
      <div className="vmain"><Lines v={steps(lo, hi)} y={Y} f={show} />
        <svg viewBox="0 0 1000 1000" preserveAspectRatio="none" role="img" aria-label={mode === "value" ? `Portfolio value, now ${usd(a[n])}. Money put in ${usd(b[n])}.` : `Your return ${pct(a[n])}, ${bench} ${pct(b[n])}`}><polygon points={`0,1000 ${main} 1000,1000`} fill={col} opacity=".1" /><polyline points={path(b, Y)} className="ln" stroke="var(--mut)" strokeDasharray="5 5" /><polyline points={main} className="ln" stroke={col} /></svg>
        {at != null && <><u style={{ left: `calc((100% - 56px) * ${at / n})` }} /><em style={{ left: `calc((100% - 56px) * ${at / n})`, top: `${Y(a[at]) / 10}%`, background: col }} /></>}
        {h && at != null && <div className="vtip" style={at / n > 0.6 ? { right: `calc(100% - (100% - 56px) * ${at / n} + 12px)` } : { left: `calc((100% - 56px) * ${at / n} + 12px)` }}><b>{day(h.date)}</b>{mode === "value" ? <><span>Value <strong>{usd(h.value)}</strong></span><span>Money put in <strong>{usd(h.put)}</strong></span></> : <><span>You <strong>{pct(h.you)}</strong></span><span>{bench} <strong>{pct(h.bench)}</strong></span></>}<span>Below the high <strong>{h.dd > -0.0005 ? "At a high" : pct(h.dd)}</strong></span></div>}
      </div>
      <div className="vhead"><h3>Drawdown</h3><span className="mut">Now <b className={now < -0.0005 ? "down" : ""}>{now < -0.0005 ? pct(now) : "0%"}</b></span><span className="mut">Worst <b className="down">{pct(worst)}</b></span></div>
      <div className="vdd"><Lines v={steps(deep, 0, 3)} y={D} f={(v) => pct(v, Math.abs(deep) < 0.04 ? 1 : 0)} />
        <svg viewBox="0 0 1000 1000" preserveAspectRatio="none" role="img" aria-label={`How far below the last high. Now ${pct(now)}, worst ${pct(worst)}`}><polygon points={`0,0 ${dd} 1000,0`} fill="var(--down)" opacity=".13" /><polyline points={dd} className="ln" stroke="var(--down)" style={{ strokeWidth: 1.4 }} /></svg>{at != null && <u style={{ left: `calc((100% - 56px) * ${at / n})` }} />}</div>
      <div className="vdays">{[0, 0.5, 1].map((k) => { const d = rows[Math.round(n * k)].date; return <span key={k}>{k === 1 ? "Now" : day(d, n < 80 ? { day: "numeric", month: "short" } : { month: "short", year: "numeric" })}</span>; })}</div>
    </div>);
}
