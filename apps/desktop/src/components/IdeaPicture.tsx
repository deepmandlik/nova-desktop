import { useMemo } from "react";
import { Plan, Plans, Position, usd } from "../api";
import { sampleBars } from "../bars";

const RIGHT = 430, END = 580, BOTTOM = 300;
type Tag = { v: number; t: string; n: string; c: string };

/** One picture per idea: candles with the plan beside them, or for a trim, its share of your money against your limit. */
export function IdeaPicture({ c, d, pos, title }: { c: Plan; d: Plans; pos?: Position; title: string }) {
  const all = useMemo(() => sampleBars(c.symbol, c.entry), [c.symbol, c.entry]);
  const trim = c.side === "trim", buy = c.side === "buy", n = c.nova, [w0, w1] = n.impact.position, settled = c.status !== "new" && c.status !== "skipped";
  let tags: Tag[], lo: number, hi: number, body: React.ReactNode, level: { v: number; t: string; wide?: boolean } | null = null;
  let y = (v: number) => v;
  if (trim) {
    const last = all[all.length - 1].close, h = all.filter((_, i) => (all.length - 1 - i) % 5 === 0).map((b) => (b.close / last) * w0);
    lo = Math.min(...h, w1, d.position_limit) * 0.85; hi = Math.max(...h, d.position_limit) * 1.08;
    y = (v) => 20 + ((hi - v) / (hi - lo)) * (BOTTOM - 30);
    const pts = h.map((v, i) => `${((i * RIGHT) / (h.length - 1)).toFixed(1)} ${y(v).toFixed(1)}`).join("L");
    level = { v: d.position_limit, t: `Your ${d.position_limit}% limit`, wide: true };
    tags = settled ? [{ v: w0, t: `${w0.toFixed(1)}%`, n: "now", c: "var(--ink)" }] : [{ v: w0, t: `${w0.toFixed(1)}%`, n: "today", c: "var(--ink)" }, { v: w1, t: `${w1.toFixed(1)}%`, n: "after the sale", c: "var(--up)" }];
    body = <><path d={`M${pts}L${RIGHT} 310L0 310Z`} fill="var(--bar)" fillOpacity=".1" /><path d={`M${pts}`} stroke="var(--bar)" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" />
      {!settled && <path d={`M${RIGHT} ${y(w0)}C500 ${y(w0)} 500 ${y(w1)} ${END - 2} ${y(w1)}`} stroke="var(--up)" strokeWidth="2.5" strokeLinecap="round" strokeDasharray="1 7" />}
      <circle cx={RIGHT} cy={y(w0)} r="7.5" fill="var(--bar)" stroke="var(--card)" strokeWidth="3" />{!settled && <circle cx={END - 2} cy={y(w1)} r="7.5" fill="var(--up)" stroke="var(--card)" strokeWidth="3" />}</>;
  } else {
    const N = buy ? 22 : 62, cap = n.strategy.id === "breakout" ? c.entry * 0.985 : Infinity;
    const b = all.slice(-N).map((k, i) => (i === N - 1 ? { ...k, low: Math.min(k.low, k.open, k.close) } : { ...k, open: Math.min(k.open, cap), close: Math.min(k.close, cap), high: Math.min(k.high, cap), low: Math.min(k.low, cap * 0.997) }));
    tags = [...(buy && c.target ? [{ v: c.target, t: usd(c.target, 2), n: `take profit${n.reward != null ? `, +${usd(n.reward)}` : ""}`, c: "var(--up)" }] : []), { v: c.entry, t: usd(c.entry, 2), n: buy ? "buy here" : "sell here", c: buy ? "var(--ink)" : "var(--up)" },
      ...(buy && c.stop ? [{ v: c.stop, t: usd(c.stop, 2), n: `get out${n.risk != null ? `, −${usd(n.risk)}` : ""}`, c: "var(--down)" }] : [])];
    lo = Math.min(...b.map((k) => k.low), ...tags.map((t) => t.v)); hi = Math.max(...b.map((k) => k.high), ...tags.map((t) => t.v));
    if (cap < Infinity) level = { v: cap, t: "20-day high" }; else if (!buy && pos && pos.avg_cost > lo && pos.avg_cost < hi) level = { v: pos.avg_cost, t: `You paid ${usd(pos.avg_cost, 2)}` };
    y = (v) => 20 + ((hi - v) / (hi - lo || 1)) * 222;
    const st = 424 / N, w = Math.min(12, st * 0.66), vm = Math.max(...b.map((k) => k.vol));
    const e = y(c.entry);
    body = <>
      {buy && c.target && <rect x={RIGHT} y={y(c.target)} width="150" height={Math.max(0, e - y(c.target) - 2)} rx="8" fill="var(--up-soft)" />}{buy && c.stop > 0 && <rect x={RIGHT} y={e + 2} width="150" height={Math.max(0, y(c.stop) - e - 2)} rx="8" fill="var(--down-soft)" />}
      {b.map((k, i) => { const x = st * (i + 0.5), col = k.close >= k.open ? "var(--candle-up)" : "var(--candle-down)", a = y(Math.max(k.open, k.close)), z = Math.max(y(Math.min(k.open, k.close)), a + 1.5), v = (k.vol / vm) * 40;
        return <g key={i}><path d={`M${x} ${y(k.high)}V${y(k.low)}`} stroke={col} strokeWidth="1.5" /><rect x={x - w / 2} y={a} width={w} height={z - a} fill={col} /><rect x={x - w / 2} y={306 - v} width={w} height={v} fill={col} fillOpacity=".45" /></g>; })}
      <text x={RIGHT + 12} y="300" fontSize="12" fill="var(--mut)">Shares traded</text></>;
  }
  // Labels never overlap, even when the exit sits close to the price.
  const at = tags.map((t) => y(t.v)); for (let i = 1; i < at.length; i++) at[i] = Math.max(at[i], at[i - 1] + 42);
  return (
    <svg className="ipic" viewBox="0 0 700 310" fill="none" role="img" aria-label={`${title}. ${tags.map((t) => `${t.t} ${t.n}`).join(", ")}`}>
      {body}
      {level && <><path d={`M0 ${y(level.v)}H${level.wide ? END : RIGHT}`} stroke="var(--ink)" strokeWidth="1.5" strokeDasharray="5 5" strokeOpacity=".55" /><text x="4" y={y(level.v) - 8} fontSize="12.5" fontWeight="600" fill="var(--ink)" stroke="var(--card)" strokeWidth="4" paintOrder="stroke">{level.t}</text></>}
      {tags.map((t, i) => <g key={t.n}><text x="592" y={at[i] + 1} fontSize="17" fontWeight="650" fill={t.c}>{t.t}</text><text x="592" y={at[i] + 17} fontSize="12" fill="var(--mut)">{t.n}</text></g>)}
    </svg>);
}
