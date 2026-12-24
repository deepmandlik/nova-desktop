import { Perf, pct, useData } from "../api";
import { coName } from "../companies";
import { Loading, Tile } from "../components/ui";

const MON = Array.from({ length: 12 }, (_, i) => new Date(2000, i).toLocaleString("en-US", { month: "short" }));
const x2 = (n: number | null) => (n == null ? "—" : n.toFixed(2));
const p1 = (n: number | null) => (n == null ? "—" : pct(n, 1, false));
const tone = (n: number) => (n > 0 ? "up" : n < 0 ? "down" : "");
const day = (d: string) => new Date(d + "T00:00").toLocaleDateString("en-US", { month: "short", year: "numeric" });

/** Every performance number Nova tracks, each with a line that says what it means. */
export function Performance({ bench }: { bench: string }) {
  const q = useData<Perf>("/v1/performance", [bench]);
  if (q.error) return <div className="err" role="alert">Nova couldn't load your performance: {q.error}</div>;
  if (!q.data) return <Loading />;
  const r = q.data.report;
  if (!r) return <section className="v2card empty">Nova needs a few days of history before it can measure your performance.</section>;
  const { you, them } = r, mix = q.data.mix;
  const kpi: [string, string, string, string?][] = [
    ["Return per year", pct(you.yearly), `${r.bench} ${pct(them.yearly)}`, tone(you.yearly)],
    ["Sharpe ratio", x2(you.sharpe), `${r.bench} ${x2(them.sharpe)} · above 1 is good`],
    ["Sortino ratio", x2(you.sortino), `${r.bench} ${x2(them.sortino)} · counts only bad days`],
    ["Worst drop", pct(-you.max_dd), `${r.bench} ${pct(-them.max_dd)}`, "down"]];
  const groups: [string, [string, string, string][]][] = [
    ["Return", [["Total return", "Since you started, deposits removed", pct(you.total)], ["Alpha per year", `What you earned beyond the risk you took vs ${r.bench}`, pct(r.alpha)], ["Calmar ratio", "Yearly return divided by the worst drop", x2(you.calmar)],
      ["Green days", "Share of days that ended higher", pct(r.green_days, 0, false)], ["Best day", "Your biggest one-day gain", pct(r.best_day)], ["Worst day", "Your biggest one-day loss", pct(r.worst_day)]]],
    ["Risk", [["Volatility", `How much it swings in a year. ${r.bench} ${p1(them.vol)}`, p1(you.vol)], ["Downside volatility", "The same, counting only bad days", p1(you.down_vol)], ["Value at risk, 95%", "On 19 of 20 days you lose less than this", p1(r.var95)],
      ["Average bad day (CVaR)", "Average loss on the worst 1 in 20 days", p1(r.cvar95)], ["Longest time below a peak", "Trading days it took, at worst", `${r.longest_dd} days`], ["Below your peak now", "How far you are from your best value", pct(r.now_dd)]]],
    [`Against ${r.bench}`, [["Beta", `If ${r.bench} moves 1%, you tend to move this much`, `${r.beta.toFixed(2)}%`], ["Correlation", "1 means you move together, 0 means no link", x2(r.corr)], ["Tracking error", `How far you drift from ${r.bench} in a year`, p1(r.tracking)],
      ["Information ratio", "Extra return for each unit of drift", x2(r.info)], ["Up days", `Your share of ${r.bench}'s gains`, r.up_capture == null ? "—" : pct(r.up_capture, 0, false)], ["Down days", `Your share of ${r.bench}'s losses. Lower is better`, r.down_capture == null ? "—" : pct(r.down_capture, 0, false)]]]];
  const years = [...new Set(r.months.map((m) => m.m.slice(0, 4)))].reverse();
  const at = (k: string) => r.months.find((m) => m.m === k);
  const yr = (y: string, k: "you" | "them") => r.months.filter((m) => m.m.startsWith(y)).reduce((a, m) => a * (1 + m[k]), 1) - 1;
  const top = Math.max(0.01, ...r.months.map((m) => Math.abs(m.you)));
  const shade = (v: number) => `color-mix(in srgb, var(${v >= 0 ? "--h5" : "--heat-down"}) ${Math.round(12 + (Math.abs(v) / top) * 58)}%, transparent)`;
  const low = Math.min(...r.drawdown.map((d) => d.v), -0.01), W = 1000, H = 200;
  const pts = r.drawdown.map((d, i) => `${((i / (r.drawdown.length - 1)) * W).toFixed(1)},${((d.v / low) * (H - 6)).toFixed(1)}`).join(" ");
  const hmax = Math.max(...r.hist.map((h) => h.n), 1), cut = r.hist.findIndex((h) => -r.var95 < h.lo + 0.005);
  const mid = r.drawdown[Math.floor(r.drawdown.length / 2)];
  return (
    <>
      <div className="grid k4">{kpi.map(([t, v, s, c]) => <section key={t} className="v2card"><span className="v2lbl">{t}</span><span className={"v2big " + (c ?? "")} style={{ fontSize: 26 }}>{v}</span><span className="mut" style={{ fontSize: 12.5 }}>{s}</span></section>)}</div>
      <section className="v2card">
        <div className="row"><h2 style={{ flex: 1, margin: 0 }}>Return by month</h2><span className="mut" style={{ fontSize: 12.5 }}>Stronger colour means a bigger move</span></div>
        <table className="months"><thead><tr><th><span className="sr">Year</span></th>{MON.map((m) => <th key={m}>{m}</th>)}<th>Year</th><th>{r.bench}</th></tr></thead>
          <tbody>{years.map((y) => <tr key={y}><th>{y}</th>{MON.map((_, i) => { const m = at(`${y}-${String(i + 1).padStart(2, "0")}`); return <td key={i}>{m ? <span style={{ background: shade(m.you) }} title={`${MON[i]} ${y}: you ${pct(m.you)}, ${r.bench} ${pct(m.them)}`}>{pct(m.you)}</span> : <span className="none" />}</td>; })}
            <td className="sum"><b className={tone(yr(y, "you"))}>{pct(yr(y, "you"))}</b></td><td className="sum mut">{pct(yr(y, "them"))}</td></tr>)}</tbody></table>
      </section>
      <div className="grid k3" style={{ gap: 18 }}>{groups.map(([t, rows]) => (
        <section key={t} className="v2card"><h2 style={{ margin: "0 0 4px" }}>{t}</h2>{rows.map(([a, b, v]) => <div key={a} className="metric"><span><b>{a}</b><small>{b}</small></span><strong>{v}</strong></div>)}</section>))}</div>
      <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1.6fr) minmax(0,1fr)", gap: 18 }}>
        <section className="v2card">
          <h2 style={{ margin: 0 }}>How far below your peak</h2><span className="mut" style={{ fontSize: 12.5 }}>Zero means a new high. The deeper the dip, the longer it takes to climb back.</span>
          <div className="axis"><div><span>0%</span><span>{pct(low / 2)}</span><span>{pct(low)}</span></div>
            <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={`Worst drop ${pct(low)}`}>{[0, 0.5, 1].map((g) => <line key={g} x1="0" x2={W} y1={g * (H - 6)} y2={g * (H - 6)} stroke="var(--line)" vectorEffect="non-scaling-stroke" />)}
              <polygon points={`0,0 ${pts} ${W},0`} fill="var(--down)" opacity=".12" /><polyline points={pts} fill="none" stroke="var(--down)" strokeWidth="1.8" vectorEffect="non-scaling-stroke" /></svg></div>
          <div className="xlab"><span>{day(r.drawdown[0].d)}</span><span>{day(mid.d)}</span><span>Now</span></div>
        </section>
        <section className="v2card">
          <h2 style={{ margin: 0 }}>Your days, sorted</h2><span className="mut" style={{ fontSize: 12.5 }}>How many days ended with each gain or loss</span>
          <div className="hist" role="img" aria-label="Number of days by daily return">{r.hist.map((h, i) => <i key={h.lo} title={`${h.n} days between ${pct(h.lo)} and ${pct(h.lo + 0.005)}`} style={{ height: `${(h.n / hmax) * 100}%`, background: h.lo < -1e-9 ? "var(--heat-down)" : "var(--h5)", opacity: i <= cut ? 1 : h.lo < -1e-9 ? 0.55 : 0.8 }} />)}</div>
          <div className="xlab"><span>−3% or worse</span><span>0%</span><span>+3% or more</span></div>
          <p className="mut" style={{ margin: "10px 0 0", fontSize: 12.5 }}>The solid red bars are your worst 1 in 20 days. They cost {p1(r.cvar95)} on average.</p>
        </section>
      </div>
      {mix.vol != null && mix.even_vol != null && <section className="v2card">
        <div className="row"><h2 style={{ flex: 1, margin: 0 }}>Where your risk comes from</h2>{q.data.sample && <span className="pill warn">Sample swings</span>}</div>
        <p style={{ margin: "6px 0 14px", fontSize: 14, lineHeight: 1.55, maxWidth: 760 }}>{coName(mix.rows[0].symbol)} is {pct(mix.rows[0].weight, 0, false)} of what you hold but causes {pct(mix.rows[0].risk, 0, false)} of the swings. Your holdings swing about {p1(mix.vol)} a year. If each one caused the same share, that would be {p1(mix.even_vol)}.</p>
        <table className="t risk"><thead><tr><th>Holding</th><th>Share of money and share of swings</th><th className="r">Money</th><th className="r">Swings</th><th className="r">Even-risk mix</th><th className="r">Change</th></tr></thead>
          <tbody>{mix.rows.map((m) => { const mx = Math.max(...mix.rows.map((k) => Math.max(k.weight, k.risk))), ch = m.even - m.weight; return <tr key={m.symbol}><td><span className="row" style={{ gap: 10 }}><Tile symbol={m.symbol} size={26} /><b>{m.symbol}</b></span></td>
            <td><span className="two"><i style={{ width: `${(m.weight / mx) * 100}%`, background: "var(--bar)" }} /><i style={{ width: `${(m.risk / mx) * 100}%`, background: "var(--c3)" }} /></span></td>
            <td className="r">{p1(m.weight)}</td><td className="r"><b>{p1(m.risk)}</b></td><td className="r">{p1(m.even)}</td><td className="r">{Math.abs(ch) < 0.005 ? "Same" : `${ch > 0 ? "+" : "−"}${Math.abs(ch * 100).toFixed(1)} pts`}</td></tr>; })}</tbody></table>
        <p className="mut" style={{ margin: "12px 0 0", fontSize: 12.5 }}><i className="key sq" style={{ background: "var(--bar)" }} /> Money &nbsp; <i className="key sq" style={{ background: "var(--c3)" }} /> Swings. The even-risk mix is one way to spread risk. It says nothing about returns, and Nova will not trade it for you.</p>
      </section>}
    </>
  );
}
