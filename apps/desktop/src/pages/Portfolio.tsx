import { useState } from "react";
import { Account, NavRow, pct, Position, Summary, Tx, usd, useData } from "../api";
import { Header, LineChart, Loading, Seg, Tabs, Tile } from "../components/ui";

type T = "overview" | "holdings" | "returns" | "flows" | "trades";
type R = "1M" | "3M" | "YTD" | "1Y" | "All";
const COLORS = [1, 2, 3, 4, 5, 6, 7].map((i) => `var(--c${i})`);
// Sample headlines until a news source is connected. Only stories about what you hold are shown.
const NEWS: [string, string, string, string, string][] = [
  ["NVDA", "Raises its sales forecast for next quarter", "Earnings", "up", "2h ago"],
  ["MSFT", "Cloud growth slows a little and shares slip after hours", "Earnings", "down", "5h ago"],
  ["VOO", "Quarterly dividend declared", "Dividend", "", "Yesterday"],
  ["AVGO", "Signs a second big customer for its custom AI chips", "Deal", "up", "Yesterday"],
  ["COST", "Monthly sales up, helped by online orders", "Sales", "up", "2 days ago"],
];
// Sample round trips until a broker sync brings real ones.
const TRIPS: [string, string, string, string, string, string, number, number][] = [
  ["NVDA", "NVIDIA", "Mar 4 · $88", "Jun 18 · $131", "106 d", "Quality on pullback", 860, 48.9],
  ["AMD", "AMD", "Jul 9 · $162", "Aug 2 · $141", "24 d", "20-day breakout", -105, -13.0],
  ["META", "Meta", "Feb 12 · $468", "May 21 · $472", "99 d", "20-day breakout", 12, 0.9],
  ["COST", "Costco", "Jan 8 · $712", "Apr 30 · $801", "113 d", "Quality on pullback", 267, 12.5],
  ["TSLA", "Tesla", "Sep 3 · $221", "Sep 20 · $238", "17 d", "Earnings drift", 51, 7.7],
  ["ADBE", "Adobe", "Apr 15 · $472", "Jun 3 · $441", "49 d", "Quality on pullback", -93, -6.6],
  ["AMZN", "Amazon", "Oct 1 · $185", "Nov 12 · $208", "42 d", "20-day breakout", 184, 12.4],
  ["GOOG", "Alphabet", "May 6 · $168", "Jul 22 · $181", "77 d", "Quality on pullback", 130, 7.7],
];

function Stat({ t, v, s, tone }: { t: string; v: string; s?: string; tone?: "up" | "down" }) {
  return <section className="v2card"><span className="v2lbl">{t}</span><span className={"v2big " + (tone ?? "")} style={{ fontSize: 26 }}>{v}</span>{s && <span className="mut" style={{ fontSize: 12.5 }}>{s}</span>}</section>;
}
const sd = (a: number[]) => { const m = a.reduce((x, y) => x + y, 0) / (a.length || 1); return Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0) / (a.length || 1)); };

export function Portfolio() {
  const [tab, setTab] = useState<T>("overview");
  const [tsub, setTsub] = useState<"trips" | "lots" | "fills">("trips");
  const [mode, setMode] = useState<"value" | "perf">("value");
  const [range, setRange] = useState<R>("All");
  const s = useData<Summary>("/v1/summary");
  const nav = useData<NavRow[]>("/v1/nav");
  const pos = useData<Position[]>("/v1/positions");
  const tx = useData<Tx[]>("/v1/transactions");
  const accts = useData<Account[]>("/v1/accounts");
  if (!s.data || !nav.data || !pos.data) return <><Header title="Portfolio" /><Loading /></>;
  const d = s.data, all = nav.data, p = pos.data, total = d.total;
  const acctName = (id: string) => accts.data?.find((a) => a.id === id)?.label ?? id;

  // money put in, over the whole history
  let run = all[0]?.value ?? 0;
  const putAll = all.map((r, i) => (i === 0 ? run : (run += r.net_flow)));
  const putIn = putAll[putAll.length - 1] ?? 0;
  const lastDate = all[all.length - 1]?.date ?? "";
  const from = { "1M": 21, "3M": 63, "1Y": 252, All: all.length, YTD: all.filter((r) => r.date.slice(0, 4) === lastDate.slice(0, 4)).length }[range];
  const n = all.slice(-from), put = putAll.slice(-from);
  const navs = n.map((r) => r.nav_per_unit);
  const ytd = all.filter((r) => r.date.slice(0, 4) === lastDate.slice(0, 4));
  const ytdR = ytd.length ? ytd[ytd.length - 1].nav_per_unit / ytd[0].nav_per_unit - 1 : 0;
  const ytdB = ytd.length && ytd[0].benchmark ? (ytd[ytd.length - 1].benchmark ?? 0) / ytd[0].benchmark - 1 : 0;

  const sectors = Object.entries(p.reduce<Record<string, number>>((a, x) => ({ ...a, [x.sector ?? "Other"]: (a[x.sector ?? "Other"] ?? 0) + x.value }), { Cash: d.cash })).sort((a, b) => b[1] - a[1]);

  const rets = all.map((r, i) => (i ? r.nav_per_unit / all[i - 1].nav_per_unit - 1 : 0)).slice(1);
  const brets = all.map((r, i) => (i && all[i - 1].benchmark ? (r.benchmark ?? 0) / (all[i - 1].benchmark ?? 1) - 1 : 0)).slice(1);
  const vol = sd(rets) * Math.sqrt(252), bvol = sd(brets) * Math.sqrt(252);
  const mean = rets.reduce((a, b) => a + b, 0) / (rets.length || 1);
  const sharpe = vol ? (mean * 252 - 0.05) / vol : 0;
  const bm = brets.reduce((a, b) => a + b, 0) / (brets.length || 1);
  const beta = bvol ? rets.reduce((a, r, i) => a + (r - mean) * (brets[i] - bm), 0) / rets.length / (sd(brets) ** 2) : 0;
  const year = all.filter((r) => r.date.slice(0, 4) === lastDate.slice(0, 4));
  const months = Object.values(year.reduce<Record<string, NavRow[]>>((a, r) => ({ ...a, [r.date.slice(0, 7)]: [...(a[r.date.slice(0, 7)] ?? []), r] }), {}))
    .map((rows) => ({ m: rows[0].date.slice(5, 7), r: rows[rows.length - 1].nav_per_unit / rows[0].nav_per_unit - 1, b: rows[0].benchmark ? (rows[rows.length - 1].benchmark ?? 0) / rows[0].benchmark - 1 : 0 }));
  const mmax = Math.max(0.01, ...months.flatMap((m) => [Math.abs(m.r), Math.abs(m.b)]));
  const ynav = year.map((r) => r.nav_per_unit);
  const dd = ynav.map((v, i) => v / Math.max(...ynav.slice(0, i + 1)) - 1);
  const worst = Math.min(0, ...dd);
  const worstMonth = year[dd.indexOf(worst)]?.date ? new Date(year[dd.indexOf(worst)].date).toLocaleString(undefined, { month: "long" }) : "";

  const txs = tx.data ?? [];
  const flows = txs.filter((t) => t.type !== "trade");
  const divs = flows.filter((t) => t.type === "dividend");
  const fees = flows.filter((t) => t.type === "fee").reduce((a, t) => a + Math.abs(t.amount), 0);
  const divTotal = divs.reduce((a, t) => a + t.amount, 0);
  // Same source as the "Money put in" total, so the bars add up to it. The first row is what the account opened with.
  const byQ = Object.entries(all.reduce<Record<string, number>>((a, r, i) => { const v = i ? r.net_flow : r.value; if (!v) return a; const q = `${r.date.slice(2, 4)} Q${Math.floor((+r.date.slice(5, 7) - 1) / 3) + 1}`; return { ...a, [q]: (a[q] ?? 0) + v }; }, {})).slice(-10);
  const qmax = Math.max(1, ...byQ.map(([, v]) => v));
  let dsum = 0; const divRun = divs.slice().sort((a, b) => a.ts.localeCompare(b.ts)).map((t) => (dsum += t.amount));
  const payers = Object.entries(divs.reduce<Record<string, number>>((a, t) => ({ ...a, [t.symbol ?? "?"]: (a[t.symbol ?? "?"] ?? 0) + t.amount }), {})).sort((a, b) => b[1] - a[1]).slice(0, 4);
  const byAcct = Object.entries(p.reduce<Record<string, number>>((a, x) => ({ ...a, [x.account_id]: (a[x.account_id] ?? 0) + x.value }), {})).sort((a, b) => b[1] - a[1]);
  const colorOf = (k: string, i: number) => (k === "Cash" ? "var(--c8)" : COLORS[i % COLORS.length]);
  const invested = byAcct.reduce((a, [, v]) => a + v, 0) || 1;

  return (
    <>
      <Header title="Portfolio"><span className="pill warn">Sample data</span></Header>
      <Tabs tabs={[["overview", "Overview"], ["holdings", "Holdings"], ["returns", "Performance"], ["flows", "Cash flow"], ["trades", "Trades"]]} value={tab} onChange={setTab}>
        {tab === "overview" && <Seg items={(["1M", "3M", "YTD", "1Y", "All"] as R[]).map((r) => [r, r])} value={range} onChange={setRange} />}
      </Tabs>
      <div className="page">
        {tab === "overview" && <>
          <div style={{ display: "grid", gridTemplateColumns: "1.3fr 1fr 1fr 1fr", gap: 18 }}>
            <section className="v2card" style={{ background: "var(--hero)", color: "var(--hero-ink)", border: 0 }}><span style={{ fontSize: 13, color: "var(--hero-mut)" }}>Portfolio value</span><span className="v2big">{usd(total)}</span><span style={{ fontSize: 12.5, color: "var(--hero-mut)" }}>{p.length} positions · {usd(d.cash)} cash</span></section>
            <Stat t="Money put in" v={usd(putIn)} s={`${all.filter((r) => r.net_flow > 0).length + 1} deposits`} />
            <Stat t="Gain" v={usd(total - putIn)} s="value minus money put in" tone={total >= putIn ? "up" : "down"} />
            <Stat t="This year" v={pct(ytdR)} s={`SPY ${pct(ytdB)}`} tone={ytdR >= 0 ? "up" : "down"} />
          </div>
          <div className="fill" style={{ display: "grid", gridTemplateColumns: "minmax(0,1.55fr) minmax(0,1fr)", gap: 18 }}>
            <section className="v2card">
              <div className="row" style={{ marginBottom: 4 }}>
                <div style={{ flex: 1 }}><h2 style={{ margin: 0 }}>{mode === "value" ? "Value" : "Performance"}</h2>
                  <span className="mut" style={{ fontSize: 13 }}>{mode === "value" ? "What your account is worth vs the money you put in" : "Return with deposits removed, vs SPY"}</span></div>
                <Seg items={[["value", "Value"], ["perf", "Performance"]]} value={mode} onChange={setMode} />
              </div>
              <div className="row mut" style={{ gap: 16, fontSize: 12.5, margin: "8px 0" }}>
                {mode === "value" ? <><span className="row" style={{ gap: 6 }}><i className="key" style={{ background: "var(--accent)" }} />Value <b style={{ color: "var(--ink)" }}>{usd(n[n.length - 1]?.value ?? 0)}</b></span>
                  <span className="row" style={{ gap: 6 }}><i className="key dash" />Money put in <b style={{ color: "var(--ink)" }}>{usd(put[put.length - 1] ?? 0)}</b></span></>
                  : <><span className="row" style={{ gap: 6 }}><i className="key" style={{ background: "var(--up)" }} />You <b className="up">{pct(navs[navs.length - 1] / navs[0] - 1)}</b></span>
                  <span className="row" style={{ gap: 6 }}><i className="key dash" />SPY <b style={{ color: "var(--ink)" }}>{pct((n[n.length - 1]?.benchmark ?? 0) / (n[0]?.benchmark || 1) - 1)}</b></span></>}
              </div>
              <LineChart height={300} fill series={mode === "value" ? [{ values: n.map((r) => r.value), color: "var(--accent)" }, { values: put, color: "var(--mut)", dash: true }] : [
                { values: navs.map((v) => v / navs[0] - 1), color: "var(--up)" },
                { values: n.map((r) => (r.benchmark ?? 0) / (n[0].benchmark || 1) - 1), color: "var(--mut)", dash: true },
              ]} />
            </section>
            <section className="v2card">
              <div className="row"><h2 style={{ flex: 1, margin: 0 }}>Portfolio news</h2><span className="pill warn">Sample</span></div>
              <span className="mut" style={{ fontSize: 13, margin: "3px 0 8px" }}>Only stories about what you hold</span>
              {NEWS.filter(([k]) => p.some((x) => x.symbol === k)).map(([k, h, tag, t, when]) => (
                <div key={k} className="newsrow"><Tile symbol={k} size={34} /><div><b>{h}</b><small><span className={"pill " + t}>{k} · {tag}</span>{when}</small></div></div>))}
            </section>
          </div>
        </>}
        {tab === "holdings" && <>
          <div style={{ display: "grid", gridTemplateColumns: "1.5fr 1fr", gap: 18 }}>
            <section className="v2card">
              <div className="row"><h2 style={{ flex: 1, margin: 0 }}>By position</h2><span className="mut" style={{ fontSize: 12 }}>Size = weight · colour = gain</span></div>
              <div className="treemap" style={{ marginTop: 12, height: 220 }}>{[...p].sort((a, b) => b.value - a.value).map((x) => (
                <div key={x.symbol} style={{ flex: `${x.value} 1 ${(x.value / total) * 190}%`, background: x.pnl >= 0 ? "var(--up-soft)" : "var(--down-soft)" }} title={`${x.symbol} ${pct(x.value / total, 1, false)}`}>
                  <b>{x.symbol}</b><span className={x.pnl >= 0 ? "up" : "down"}>{pct(x.value / total, 1, false)} · {pct(x.last / x.avg_cost - 1)}</span></div>))}</div>
            </section>
            <section className="v2card">
              <h2 style={{ marginTop: 0 }}>By sector</h2>
              <div className="row" style={{ gap: 22 }}>
                <Donut parts={sectors.map(([k, v], i) => ({ label: k, value: v / total, color: colorOf(k, i) }))} center={`${sectors.filter(([k]) => k !== "Cash").length}`} sub="sectors" />
                <div className="col" style={{ flex: 1, gap: 4 }}>{sectors.map(([k, v], i) => <span key={k} className="row" style={{ gap: 8, fontSize: 12.5, height: 20 }}><i className="key sq" style={{ background: colorOf(k, i) }} /><span style={{ flex: 1 }}>{k}</span><b>{pct(v / total, 1, false)}</b></span>)}</div>
              </div>
            </section>
          </div>
          <section className="v2card" style={{ padding: "4px 0" }}>
            <table className="t"><thead><tr><th>Symbol</th><th>Account</th><th>Sector</th><th className="r">Qty</th><th className="r">Paid</th><th className="r">Price</th><th className="r">Value</th><th className="r">Weight</th><th className="r">Unrealized</th><th>Nova</th></tr></thead>
              <tbody>{p.map((x) => { const w = x.value / total; const nisa = x.account_id.includes("nisa"); return (
                <tr key={x.account_id + x.symbol}><td><span className="row" style={{ gap: 10 }}><Tile symbol={x.symbol} size={26} /><b>{x.symbol}</b></span></td><td className="mut">{acctName(x.account_id)}</td><td className="mut">{x.sector}</td>
                  <td className="r">{x.qty}</td><td className="r">{usd(x.avg_cost, 2)}</td><td className="r">{usd(x.last, 2)}</td><td className="r">{usd(x.value)}</td>
                  <td className="r"><span className={w > 0.05 ? "warn" : ""}>{pct(w, 1, false)}</span></td><td className={"r " + (x.pnl >= 0 ? "up" : "down")}>{usd(x.pnl)}</td>
                  <td><span className={"pill " + (nisa ? "" : w > 0.05 ? "warn" : "up")}>{nisa ? "Never traded" : w > 0.05 ? "Over 5% limit" : "Hold"}</span></td></tr>); })}</tbody>
              <tfoot><tr><td colSpan={6}><b>Total · {p.length} positions + cash {usd(d.cash)}</b></td><td className="r"><b>{usd(total)}</b></td><td className="r"><b>100%</b></td><td className={"r " + (d.unrealized >= 0 ? "up" : "down")}><b>{usd(d.unrealized)}</b></td><td /></tr></tfoot></table>
          </section>
        </>}
        {tab === "returns" && <>
          <div className="grid k4">
            <Stat t="Return this year" v={pct(ytdR)} s={`SPY ${pct(ytdB)}`} tone={ytdR >= 0 ? "up" : "down"} />
            <Stat t="Volatility" v={pct(vol, 1, false)} s={`SPY ${pct(bvol, 1, false)}`} />
            <Stat t="Sharpe ratio" v={sharpe.toFixed(2)} s="Above 1 is good" />
            <Stat t="Beta to SPY" v={beta.toFixed(2)} s={beta > 1 ? "Moves a bit more than the market" : "Moves less than the market"} />
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 18 }}>
            <section className="v2card">
              <div className="row"><h2 style={{ flex: 1, margin: 0 }}>Monthly returns</h2><span className="mut" style={{ fontSize: 12 }}>{lastDate.slice(0, 4)} vs SPY</span></div>
              <div style={{ display: "flex", alignItems: "center", gap: 6, height: 220, marginTop: 12 }}>{months.map((m) => (
                <div key={m.m} title={`${m.m}: ${pct(m.r)} · SPY ${pct(m.b)}`} style={{ flex: 1, height: "100%", display: "flex", flexDirection: "column" }}>
                  <div style={{ flex: 1, display: "flex", alignItems: "flex-end", gap: 2 }}>{[m.r, m.b].map((v, j) => <i key={j} style={{ flex: 1, height: `${(Math.max(v, 0) / mmax) * 100}%`, background: j ? "var(--line2)" : "var(--up)", borderRadius: 3 }} />)}</div>
                  <div style={{ flex: 1, display: "flex", alignItems: "flex-start", gap: 2 }}>{[m.r, m.b].map((v, j) => <i key={j} style={{ flex: 1, height: `${(Math.max(-v, 0) / mmax) * 100}%`, background: j ? "var(--line2)" : "var(--down)", borderRadius: 3 }} />)}</div>
                  <span className="mut" style={{ fontSize: 10.5, textAlign: "center" }}>{new Date(2000, +m.m - 1).toLocaleString(undefined, { month: "narrow" })}</span>
                </div>))}</div>
            </section>
            <section className="v2card">
              <div className="row"><h2 style={{ flex: 1, margin: 0 }}>Drawdown</h2><span className="mut" style={{ fontSize: 12 }}>Worst {pct(worst)}{worstMonth && ` in ${worstMonth}`}</span></div>
              <LineChart height={220} series={[{ values: dd, color: "var(--down)" }]} />
            </section>
          </div>
        </>}
        {tab === "trades" && <>
          <div className="grid k4">
            <Stat t="Realised this year" v={usd(TRIPS.reduce((a, r) => a + r[6], 0))} tone="up" />
            <Stat t="Win rate" v={pct(TRIPS.filter((r) => r[6] > 0).length / TRIPS.length, 0, false)} />
            <Stat t="Average hold" v={`${Math.round(TRIPS.reduce((a, r) => a + parseInt(r[4]), 0) / TRIPS.length)} days`} />
            <Stat t="Trades closed" v={String(TRIPS.length)} />
          </div>
          <div className="v2card">
            <div className="row" style={{ marginBottom: 10 }}><Seg value={tsub} onChange={setTsub} items={[["trips", "Round trips"], ["lots", "Open lots"], ["fills", "Fills"]]} /></div>
            {tsub === "trips" && <table className="t"><thead><tr><th>Stock</th><th>Bought</th><th>Sold</th><th>Held</th><th>Strategy</th><th className="r">Result</th></tr></thead>
              <tbody>{TRIPS.map((r) => <tr key={r[0]}><td><div className="row" style={{ gap: 10 }}><Tile symbol={r[0]} size={28} /><div><b>{r[0]}</b><div className="mut" style={{ fontSize: 12 }}>{r[1]}</div></div></div></td>
                <td>{r[2]}</td><td>{r[3]}</td><td>{r[4]}</td><td>{r[5]}</td>
                <td className={"r " + (r[6] >= 0 ? "up" : "down")}>{usd(r[6])} <span className="mut" style={{ fontSize: 12 }}>{r[7] > 0 ? "+" : ""}{r[7]}%</span></td></tr>)}</tbody></table>}
            {tsub === "lots" && <table className="t"><thead><tr><th>Stock</th><th className="r">Qty</th><th className="r">Avg cost</th><th className="r">Last</th><th className="r">Gain</th></tr></thead>
              <tbody>{p.map((x) => <tr key={x.symbol}><td><div className="row" style={{ gap: 10 }}><Tile symbol={x.symbol} size={28} /><b>{x.symbol}</b></div></td><td className="r">{x.qty}</td><td className="r">{usd(x.avg_cost, 2)}</td><td className="r">{usd(x.last, 2)}</td><td className={"r " + (x.pnl >= 0 ? "up" : "down")}>{usd(x.pnl)}</td></tr>)}</tbody></table>}
            {tsub === "fills" && ((tx.data ?? []).filter((t) => t.type === "trade").length
              ? <table className="t"><thead><tr><th>Date</th><th>Symbol</th><th className="r">Qty</th><th className="r">Price</th><th className="r">Amount</th></tr></thead>
                <tbody>{(tx.data ?? []).filter((t) => t.type === "trade").map((t) => <tr key={t.id}><td>{t.ts.slice(0, 10)}</td><td>{t.symbol}</td><td className="r">{t.qty}</td><td className="r">{t.price != null ? usd(t.price, 2) : "—"}</td><td className="r">{usd(t.amount, 2)}</td></tr>)}</tbody></table>
              : <div className="mut" style={{ padding: 20, textAlign: "center" }}>No fills yet. Paper orders you approve in Plans show up here.</div>)}
          </div>
        </>}
        {tab === "flows" && <>
          <div className="grid k4">
            <Stat t="Gain on your money" v={usd(total - putIn)} s={`Value ${usd(total)} minus money put in`} tone={total >= putIn ? "up" : "down"} />
            <Stat t="Money put in" v={usd(putIn)} s={`${all.filter((r) => r.net_flow > 0).length + 1} deposits`} />
            <Stat t="Dividends received" v={usd(divTotal, 0)} s="after withholding" tone="up" />
            <Stat t="Fees and costs" v={usd(fees, 0)} s="commissions, data, FX" tone="down" />
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1.5fr 1fr", gap: 18 }}>
            <section className="v2card">
              <h2 style={{ marginTop: 0 }}>Money put in, by quarter</h2>
              <div style={{ display: "flex", alignItems: "flex-end", gap: 10, height: 200 }}>{byQ.map(([q, v]) => (
                <div key={q} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", gap: 6, height: "100%", justifyContent: "flex-end" }}>
                  <span className="mut" style={{ fontSize: 11 }}>{usd(v)}</span><i style={{ width: "100%", height: `${(v / qmax) * 80}%`, background: "var(--bar)", borderRadius: 6 }} /><span className="mut" style={{ fontSize: 11 }}>{q}</span></div>))}</div>
            </section>
            <section className="v2card">
              <div className="row"><h2 style={{ flex: 1, margin: 0 }}>Dividends</h2><span className="mut" style={{ fontSize: 12 }}>after withholding</span></div>
              <span className="v2big" style={{ fontSize: 24 }}>{usd(divTotal, 0)}</span>
              {divRun.length > 1 && <LineChart height={90} series={[{ values: divRun, color: "var(--bar)" }]} />}
              <span className="v2lbl" style={{ margin: "8px 0 4px" }}>Top payers</span>
              {payers.map(([k, v]) => <div key={k} className="row" style={{ gap: 8, fontSize: 13, height: 26 }}><b style={{ width: 52 }}>{k}</b><i style={{ height: 8, borderRadius: 4, background: "var(--bar)", width: `${(v / (payers[0]?.[1] || 1)) * 60}%` }} /><span style={{ marginLeft: "auto" }}>{usd(v, 0)}</span></div>)}
            </section>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1.5fr 1fr", gap: 18 }}>
            <section className="v2card" style={{ padding: 0, overflow: "hidden" }}>
              <h2 style={{ margin: "20px 24px 8px" }}>Recent deposits, dividends and fees</h2>
              <table className="t"><thead><tr><th>Date</th><th>Type</th><th>Symbol</th><th className="r">Amount</th></tr></thead>
                <tbody>{flows.slice(0, 8).map((t) => <tr key={t.id}><td>{t.ts.slice(0, 10)}</td><td><span className={"pill " + (t.type === "dividend" ? "up" : t.type === "fee" ? "down" : "acc")}>{t.type}</span></td><td>{t.symbol ?? "—"}</td><td className="r">{usd(t.amount, 2)}</td></tr>)}</tbody></table>
            </section>
            <section className="v2card">
              <h2 style={{ marginTop: 0 }}>Each account's share</h2>
              <div className="allocbar">{byAcct.map(([k, v], i) => <span key={k} style={{ width: `${(v / invested) * 100}%`, background: COLORS[i % COLORS.length] }} />)}</div>
              {byAcct.map(([k, v], i) => <div key={k} className="row" style={{ padding: "6px 0", fontSize: 13.5 }}><span style={{ width: 10, height: 10, borderRadius: 3, background: COLORS[i % COLORS.length] }} /><span style={{ flex: 1 }}>{acctName(k)}</span><b>{usd(v)}</b><span className="mut" style={{ width: 52, textAlign: "right" }}>{pct(v / invested, 0, false)}</span></div>)}
            </section>
          </div>
        </>}
      </div>
    </>
  );
}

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
