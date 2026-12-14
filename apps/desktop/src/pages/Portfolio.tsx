import { useState } from "react";
import { NavRow, pct, Position, Summary, Tx, usd, useData } from "../api";
import { Header, Kpi, LineChart, Loading, Seg, Tabs } from "../components/ui";

type T = "overview" | "holdings" | "returns" | "flows";
const COLORS = ["#0A66E8", "#16834A", "#8A5A10", "#7A4FD6", "#C8322B", "#2A9DA8", "#B4589A", "#6B6B70"];

export function Portfolio() {
  const [tab, setTab] = useState<T>("overview");
  const [mode, setMode] = useState<"value" | "perf">("value");
  const s = useData<Summary>("/v1/summary");
  const nav = useData<NavRow[]>("/v1/nav");
  const pos = useData<Position[]>("/v1/positions");
  const tx = useData<Tx[]>("/v1/transactions");
  if (!s.data || !nav.data || !pos.data) return <><Header title="Portfolio" /><Loading /></>;
  const d = s.data, n = nav.data, p = pos.data;
  const total = d.total;
  const sectors = Object.entries(p.reduce<Record<string, number>>((a, x) => ({ ...a, [x.sector ?? "Other"]: (a[x.sector ?? "Other"] ?? 0) + x.value }), { Cash: d.cash })).sort((a, b) => b[1] - a[1]);
  const navs = n.map((r) => r.nav_per_unit);
  const monthly = Object.values(n.reduce<Record<string, NavRow[]>>((a, r) => ({ ...a, [r.date.slice(0, 7)]: [...(a[r.date.slice(0, 7)] ?? []), r] }), {}))
    .map((rows) => ({ m: rows[0].date.slice(0, 7), r: rows[rows.length - 1].nav_per_unit / rows[0].nav_per_unit - 1 }));
  const dd = navs.map((v, i) => v / Math.max(...navs.slice(0, i + 1)) - 1);
  const flows = (tx.data ?? []).filter((t) => t.type !== "trade");
  const divs = flows.filter((t) => t.type === "dividend");
  return (
    <>
      <Header title="Portfolio"><span className="pill warn">Sample data</span></Header>
      <Tabs tabs={[["overview", "Overview"], ["holdings", "Holdings & allocation"], ["returns", "Returns & risk"], ["flows", "Deposits & income"]]} value={tab} onChange={setTab} />
      <div className="page">
        {tab === "overview" && <>
          <div className="grid k5">
            <Kpi label="Total value" value={usd(total)} note={`${usd(d.cash)} cash`} />
            <Kpi label="Today" value={pct(d.day_pct, 2)} tone={d.day_pct >= 0 ? "up" : "down"} note={usd(d.day_abs)} />
            <Kpi label="Return (TWR)" value={pct(d.twr)} tone="up" note="flows removed" />
            <Kpi label="vs SPY" value={pct(d.twr - d.bench_twr)} tone={d.twr >= d.bench_twr ? "up" : "down"} note={`SPY ${pct(d.bench_twr)}`} />
            <Kpi label="NAV per unit" value={d.nav_per_unit.toFixed(2)} note={`max drawdown ${pct(-d.max_dd)}`} />
          </div>
          <section className="card pad">
            <div className="row" style={{ marginBottom: 8 }}><h2 style={{ flex: 1, margin: 0 }}>{mode === "value" ? "Total value" : "Performance vs SPY"}</h2><Seg items={[["value", "Total value"], ["perf", "Performance vs SPY"]]} value={mode} onChange={setMode} /></div>
            <LineChart height={320} series={mode === "value" ? [{ values: n.map((r) => r.value), color: "var(--accent)" }] : [
              { values: navs.map((v) => v / navs[0] - 1), color: "var(--accent)" },
              { values: n.map((r) => (r.benchmark ?? 0) / (n[0].benchmark || 1) - 1), color: "var(--mut)", dash: true },
            ]} />
          </section>
        </>}
        {tab === "holdings" && <>
          <section className="card pad">
            <h2>Allocation</h2>
            <div style={{ display: "flex", height: 26, borderRadius: 8, overflow: "hidden" }}>{sectors.map(([k, v], i) => <div key={k} title={`${k} ${pct(v / total, 1, false)}`} style={{ width: `${(v / total) * 100}%`, background: COLORS[i % COLORS.length] }} />)}</div>
            <div className="row" style={{ flexWrap: "wrap", marginTop: 10, gap: 16 }}>{sectors.map(([k, v], i) => <span key={k} className="row" style={{ gap: 6, fontSize: 12.5 }}><i style={{ width: 10, height: 10, borderRadius: 3, background: COLORS[i % COLORS.length] }} />{k} <b>{pct(v / total, 1, false)}</b></span>)}</div>
          </section>
          <section className="card" style={{ overflow: "hidden" }}>
            <table className="t"><thead><tr><th>Symbol</th><th>Sector</th><th className="r">Qty</th><th className="r">Avg cost</th><th className="r">Last</th><th className="r">Value</th><th className="r">Weight</th><th className="r">P&amp;L</th></tr></thead>
              <tbody>{p.map((x) => { const w = x.value / total; return (
                <tr key={x.symbol}><td><b>{x.symbol}</b></td><td className="mut">{x.sector}</td><td className="r">{x.qty}</td><td className="r">{usd(x.avg_cost, 2)}</td><td className="r">{usd(x.last, 2)}</td><td className="r">{usd(x.value)}</td>
                  <td className="r"><span className={w > 0.05 ? "warn" : ""}>{pct(w, 1, false)}</span></td><td className={"r " + (x.pnl >= 0 ? "up" : "down")}>{usd(x.pnl)}</td></tr>); })}</tbody></table>
          </section>
        </>}
        {tab === "returns" && <>
          <div className="grid k4">
            <Kpi label="Time-weighted return" value={pct(d.twr)} tone="up" />
            <Kpi label="SPY same period" value={pct(d.bench_twr)} />
            <Kpi label="Max drawdown" value={pct(-d.max_dd)} tone="down" />
            <Kpi label="Best month" value={pct(Math.max(...monthly.map((m) => m.r)))} tone="up" note={`worst ${pct(Math.min(...monthly.map((m) => m.r)))}`} />
          </div>
          <section className="card pad"><h2>Drawdown</h2><LineChart height={160} series={[{ values: dd, color: "var(--down)" }]} /></section>
          <section className="card pad"><h2>Monthly returns</h2>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(12, 1fr)", gap: 6 }}>{monthly.slice(-24).map((m) => (
              <div key={m.m} title={m.m} style={{ borderRadius: 8, padding: "8px 4px", textAlign: "center", fontSize: 12, background: m.r >= 0 ? "var(--up-soft)" : "var(--down-soft)", color: m.r >= 0 ? "var(--up)" : "var(--down)" }}>
                <div className="mut" style={{ fontSize: 10.5 }}>{m.m.slice(2)}</div>{pct(m.r)}</div>))}</div>
          </section>
        </>}
        {tab === "flows" && <>
          <div className="grid k3">
            <Kpi label="Net deposits" value={usd(flows.filter((t) => t.type === "deposit" || t.type === "withdrawal").reduce((a, t) => a + t.amount, 0))} />
            <Kpi label="Dividends" value={usd(divs.reduce((a, t) => a + t.amount, 0), 2)} tone="up" note={`${divs.length} payments`} />
            <Kpi label="Monthly deposits (NAV)" value={usd(n.reduce((a, r) => a + r.net_flow, 0))} note="unitized, not counted as return" />
          </div>
          <section className="card" style={{ overflow: "hidden" }}>
            <table className="t"><thead><tr><th>Date</th><th>Type</th><th>Symbol</th><th className="r">Amount</th></tr></thead>
              <tbody>{flows.map((t) => <tr key={t.id}><td>{t.ts.slice(0, 10)}</td><td><span className={"pill " + (t.type === "dividend" ? "up" : "acc")}>{t.type}</span></td><td>{t.symbol ?? "—"}</td><td className="r">{usd(t.amount, 2)}</td></tr>)}</tbody></table>
          </section>
        </>}
      </div>
    </>
  );
}
