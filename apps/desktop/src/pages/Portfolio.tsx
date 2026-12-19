import { useState } from "react";
import { NavRow, pct, Position, Summary, Tx, usd, useData } from "../api";
import { Header, Kpi, LineChart, Loading, Seg, Tabs, Tile } from "../components/ui";

type T = "overview" | "holdings" | "returns" | "flows" | "trades";
// Sample round trips until a broker sync brings real ones.
const TRIPS: [string, string, string, string, string, string, number, number][] = [
  ["NVDA", "NVIDIA", "Mar 4 · $88", "Jun 18 · $131", "106 d", "Quality pullback", 860, 48.9],
  ["AMD", "AMD", "Jul 9 · $162", "Aug 2 · $141", "24 d", "Breakout", -105, -13.0],
  ["META", "Meta", "Feb 12 · $468", "May 21 · $472", "99 d", "Breakout", 12, 0.9],
  ["COST", "Costco", "Jan 8 · $712", "Apr 30 · $801", "113 d", "Quality pullback", 267, 12.5],
  ["TSLA", "Tesla", "Sep 3 · $221", "Sep 20 · $238", "17 d", "Earnings drift", 51, 7.7],
  ["ADBE", "Adobe", "Apr 15 · $472", "Jun 3 · $441", "49 d", "Quality pullback", -93, -6.6],
  ["AMZN", "Amazon", "Oct 1 · $185", "Nov 12 · $208", "42 d", "Breakout", 184, 12.4],
  ["GOOG", "Alphabet", "May 6 · $168", "Jul 22 · $181", "77 d", "Quality pullback", 130, 7.7],
];
const COLORS = ["#0A66E8", "#16834A", "#8A5A10", "#7A4FD6", "#C8322B", "#2A9DA8", "#B4589A", "#6B6B70"];

export function Portfolio() {
  const [tab, setTab] = useState<T>("overview");
  const [tsub, setTsub] = useState<"trips" | "lots" | "fills">("trips");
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
  let putIn = n[0]?.value ?? 0;
  const putInSeries = n.map((r, i) => (i === 0 ? putIn : (putIn += r.net_flow)));
  const top = [...p].sort((a, b) => b.value - a.value).slice(0, 6);
  const divs = flows.filter((t) => t.type === "dividend");
  return (
    <>
      <Header title="Portfolio"><span className="pill warn">Sample data</span></Header>
      <Tabs tabs={[["overview", "Overview"], ["holdings", "Holdings & allocation"], ["returns", "Returns & risk"], ["flows", "Deposits & income"], ["trades", "Trades"]]} value={tab} onChange={setTab} />
      <div className="page">
        {tab === "overview" && <>
          <div className="grid k5">
            <Kpi label="Total value" value={usd(total)} note={`${usd(d.cash)} cash`} />
            <Kpi label="Today" value={pct(d.day_pct, 2)} tone={d.day_pct >= 0 ? "up" : "down"} note={usd(d.day_abs)} />
            <Kpi label="Return (TWR)" value={pct(d.twr)} tone="up" note="flows removed" />
            <Kpi label="vs SPY" value={pct(d.twr - d.bench_twr)} tone={d.twr >= d.bench_twr ? "up" : "down"} note={`SPY ${pct(d.bench_twr)}`} />
            <Kpi label="NAV per unit" value={d.nav_per_unit.toFixed(2)} note={`max drawdown ${pct(-d.max_dd)}`} />
          </div>
          <div className="ov-grid">
          <section className="card pad">
            <div className="row" style={{ marginBottom: 4 }}>
              <div style={{ flex: 1 }}><h2 style={{ margin: 0 }}>{mode === "value" ? "Value" : "Performance"}</h2>
                <span className="mut" style={{ fontSize: 13 }}>{mode === "value" ? "What your account is worth vs the money you put in" : "Return on your money with deposits removed, vs SPY"}</span></div>
              <Seg items={[["value", "Value"], ["perf", "Performance"]]} value={mode} onChange={setMode} />
            </div>
            <div className="row mut" style={{ gap: 16, fontSize: 12.5, margin: "8px 0" }}>
              {mode === "value" ? <><span className="row" style={{ gap: 6 }}><i className="key" style={{ background: "var(--accent)" }} />Value <b style={{ color: "var(--ink)" }}>{usd(total)}</b></span>
                <span className="row" style={{ gap: 6 }}><i className="key dash" />Money put in <b style={{ color: "var(--ink)" }}>{usd(putInSeries[putInSeries.length - 1] ?? 0)}</b></span></>
                : <><span className="row" style={{ gap: 6 }}><i className="key" style={{ background: "var(--up)" }} />You <b className="up">{pct(d.twr)}</b></span>
                <span className="row" style={{ gap: 6 }}><i className="key dash" />SPY <b style={{ color: "var(--ink)" }}>{pct(d.bench_twr)}</b></span></>}
            </div>
            <LineChart height={300} series={mode === "value" ? [{ values: n.map((r) => r.value), color: "var(--accent)" }, { values: putInSeries, color: "var(--mut)", dash: true }] : [
              { values: navs.map((v) => v / navs[0] - 1), color: "var(--up)" },
              { values: n.map((r) => (r.benchmark ?? 0) / (n[0].benchmark || 1) - 1), color: "var(--mut)", dash: true },
            ]} />
          </section>
          <section className="card pad">
            <div className="row"><h2 style={{ flex: 1, margin: 0 }}>Top holdings</h2><button className="linkbtn" onClick={() => setTab("holdings")}>All {p.length}</button></div>
            {top.map((x) => <div key={x.symbol} className="row" style={{ height: 52, gap: 12 }}><Tile symbol={x.symbol} size={34} />
              <div style={{ flex: 1 }}><b>{x.symbol}</b><div className="mut" style={{ fontSize: 12 }}>{pct(x.value / total, 1, false)} of book</div></div>
              <div style={{ textAlign: "right" }}><b>{usd(x.value)}</b><div className={x.pnl >= 0 ? "up" : "down"} style={{ fontSize: 12 }}>{pct(x.last / x.avg_cost - 1)}</div></div></div>)}
          </section>
          </div>
        </>}
        {tab === "holdings" && <>
          <div className="ov-grid">
          <section className="card pad">
            <h2>By position</h2>
            <div className="treemap">{[...p].sort((a, b) => b.value - a.value).map((x) => (
              <div key={x.symbol} style={{ flex: `${x.value} 1 ${(x.value / total) * 190}%`, background: x.pnl >= 0 ? "var(--up-soft)" : "var(--down-soft)" }} title={`${x.symbol} ${pct(x.value / total, 1, false)}`}>
                <b>{x.symbol}</b><span className={x.pnl >= 0 ? "up" : "down"}>{pct(x.last / x.avg_cost - 1)}</span></div>))}</div>
          </section>
          <section className="card pad">
            <h2>By sector</h2>
            <div className="row" style={{ gap: 22 }}>
              <Donut parts={sectors.map(([k, v], i) => ({ label: k, value: v / total, color: COLORS[i % COLORS.length] }))} center={`${sectors.length}`} sub="sectors" />
              <div className="col" style={{ flex: 1, gap: 4 }}>{sectors.map(([k, v], i) => <span key={k} className="row" style={{ gap: 8, fontSize: 12.5, height: 20 }}><i className="key sq" style={{ background: COLORS[i % COLORS.length] }} /><span style={{ flex: 1 }}>{k}</span><b>{pct(v / total, 1, false)}</b></span>)}</div>
            </div>
          </section>
          </div>
          <section className="card" style={{ overflow: "hidden" }}>
            <table className="t"><thead><tr><th>Symbol</th><th>Sector</th><th className="r">Qty</th><th className="r">Avg cost</th><th className="r">Last</th><th className="r">Value</th><th className="r">Weight</th><th className="r">P&amp;L</th></tr></thead>
              <tbody>{p.map((x) => { const w = x.value / total; return (
                <tr key={x.symbol}><td><span className="row" style={{ gap: 10 }}><Tile symbol={x.symbol} size={26} /><b>{x.symbol}</b></span></td><td className="mut">{x.sector}</td><td className="r">{x.qty}</td><td className="r">{usd(x.avg_cost, 2)}</td><td className="r">{usd(x.last, 2)}</td><td className="r">{usd(x.value)}</td>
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
        {tab === "trades" && <>
          <div className="grid k4">
            <Kpi label="Realised this year" value={usd(TRIPS.reduce((a, r) => a + r[6], 0))} tone="up" />
            <Kpi label="Win rate" value={pct(TRIPS.filter((r) => r[6] > 0).length / TRIPS.length, 0, false)} />
            <Kpi label="Average hold" value={`${Math.round(TRIPS.reduce((a, r) => a + parseInt(r[4]), 0) / TRIPS.length)} days`} />
            <Kpi label="Trades closed" value={String(TRIPS.length)} />
          </div>
          <div className="card">
            <div className="row" style={{ marginBottom: 10 }}><Seg value={tsub} onChange={setTsub} items={[["trips", "Round trips"], ["lots", "Open lots"], ["fills", "Fills"]]} /></div>
            {tsub === "trips" && <table className="t"><thead><tr><th>Stock</th><th>Bought</th><th>Sold</th><th>Held</th><th>Strategy</th><th className="r">Result</th></tr></thead>
              <tbody>{TRIPS.map((r) => <tr key={r[0]}><td><div className="row" style={{ gap: 10 }}><Tile symbol={r[0]} size={28} /><div><b>{r[0]}</b><div className="mut" style={{ fontSize: 12 }}>{r[1]}</div></div></div></td>
                <td>{r[2]}</td><td>{r[3]}</td><td>{r[4]}</td><td>{r[5]}</td>
                <td className={"r " + (r[6] >= 0 ? "up" : "down")}>{usd(r[6])} <span className="mut" style={{ fontSize: 12 }}>{r[7] > 0 ? "+" : ""}{r[7]}%</span></td></tr>)}</tbody></table>}
            {tsub === "lots" && <table className="t"><thead><tr><th>Stock</th><th className="r">Qty</th><th className="r">Avg cost</th><th className="r">Last</th><th className="r">P&amp;L</th></tr></thead>
              <tbody>{p.map((x) => <tr key={x.symbol}><td><div className="row" style={{ gap: 10 }}><Tile symbol={x.symbol} size={28} /><b>{x.symbol}</b></div></td><td className="r">{x.qty}</td><td className="r">{usd(x.avg_cost, 2)}</td><td className="r">{usd(x.last, 2)}</td><td className={"r " + (x.pnl >= 0 ? "up" : "down")}>{usd(x.pnl)}</td></tr>)}</tbody></table>}
            {tsub === "fills" && ((tx.data ?? []).filter((t) => t.type === "trade").length
              ? <table className="t"><thead><tr><th>Date</th><th>Symbol</th><th className="r">Qty</th><th className="r">Price</th><th className="r">Amount</th></tr></thead>
                <tbody>{(tx.data ?? []).filter((t) => t.type === "trade").map((t) => <tr key={t.id}><td>{t.ts.slice(0, 10)}</td><td>{t.symbol}</td><td className="r">{t.qty}</td><td className="r">{t.price != null ? usd(t.price, 2) : "—"}</td><td className="r">{usd(t.amount, 2)}</td></tr>)}</tbody></table>
              : <div className="mut" style={{ padding: 20, textAlign: "center" }}>No fills yet. Paper orders you place from Trade plans show up here.</div>)}
          </div>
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

/** Ring chart for shares of a whole (sector allocation). */
function Donut({ parts, center, sub }: { parts: { label: string; value: number; color: string }[]; center: string; sub: string }) {
  let acc = 0;
  return (
    <div style={{ position: "relative", width: 160, height: 160, flexShrink: 0 }}>
      <svg width="160" height="160" viewBox="0 0 42 42" role="img" aria-label={"Sector allocation: " + parts.map((p) => `${p.label} ${(p.value * 100).toFixed(0)}%`).join(", ")}>
        {parts.map((p) => { const v = p.value * 100; const el = <circle key={p.label} cx="21" cy="21" r="15.9" fill="none" stroke={p.color} strokeWidth="6.5" strokeDasharray={`${Math.max(0.1, v - 0.6)} ${100 - v + 0.6}`} strokeDashoffset={25 - acc} />; acc += v; return el; })}
      </svg>
      <div style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", textAlign: "center" }}><div><b style={{ fontSize: 20 }}>{center}</b><div className="mut" style={{ fontSize: 11.5 }}>{sub}</div></div></div>
    </div>
  );
}
