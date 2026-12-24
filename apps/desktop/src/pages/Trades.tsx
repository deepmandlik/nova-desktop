import { useMemo, useState } from "react";
import { Account, pct, Position, Tx, usd } from "../api";
import { Select } from "../components/Select";
import { Seg, Tile } from "../components/ui";

export type Trip = { acct: string; sym: string; name: string; from: string; buy: number; to: string; sell: number; strat: string; v: number; pct: number };
type By = "month" | "quarter" | "year";
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const T = (sym: string, name: string, from: string, buy: number, to: string, sell: number, strat: string, v: number, p: number): Trip => ({ acct: "paper-1", sym, name, from, buy, to, sell, strat, v, pct: p });
// Sample round trips until a broker sync brings real ones.
const TRIPS: Trip[] = [
  T("AMZN", "Amazon", "2026-10-01", 185, "2026-11-12", 208, "20-day breakout", 184, 12.4),
  T("TSLA", "Tesla", "2026-09-03", 221, "2026-09-20", 238, "Earnings drift", 51, 7.7),
  T("AMD", "AMD", "2026-07-09", 162, "2026-08-02", 141, "20-day breakout", -105, -13.0),
  T("GOOG", "Alphabet", "2026-05-06", 168, "2026-07-22", 181, "Quality on pullback", 130, 7.7),
  T("NVDA", "NVIDIA", "2026-03-04", 88, "2026-06-18", 131, "Quality on pullback", 860, 48.9),
  T("ADBE", "Adobe", "2026-04-15", 472, "2026-06-03", 441, "Quality on pullback", -93, -6.6),
  T("META", "Meta", "2026-02-12", 468, "2026-05-21", 472, "20-day breakout", 12, 0.9),
  T("COST", "Costco", "2026-01-08", 712, "2026-04-30", 801, "Quality on pullback", 267, 12.5),
  T("META", "Meta", "2025-10-02", 455, "2025-12-09", 431, "20-day breakout", -48, -5.3),
  T("TSLA", "Tesla", "2025-11-03", 262, "2025-11-20", 238, "Earnings drift", -72, -9.2),
  T("AMD", "AMD", "2025-09-15", 131, "2025-10-28", 158, "20-day breakout", 108, 20.6),
  T("AAPL", "Apple", "2025-07-08", 204, "2025-10-21", 228, "Quality on pullback", 96, 11.8),
  T("MSFT", "Microsoft", "2025-06-10", 392, "2025-09-04", 418, "Quality on pullback", 130, 6.6),
];
const day = (s: string) => `${MON[+s.slice(5, 7) - 1]} ${+s.slice(8, 10)}, ${s.slice(0, 4)}`;
const held = (t: Trip) => Math.round((Date.parse(t.to) - Date.parse(t.from)) / 864e5);
const signed = (v: number) => (v > 0 ? "+" : "") + usd(v);

/** Profit per month, quarter or year with the running total. Periods without a sale stay in, so the time line is even. */
export function periods(rows: { to: string; v: number }[], by: By) {
  if (!rows.length) return [];
  const step = { month: 1, quarter: 3, year: 12 }[by], id = (d: string) => Math.floor((+d.slice(0, 4) * 12 + +d.slice(5, 7) - 1) / step);
  const ids = rows.map((r) => id(r.to)), out: { label: string; v: number; n: number; sum: number }[] = [];
  let sum = 0;
  for (let i = Math.min(...ids); i <= Math.max(...ids); i++) {
    const inside = rows.filter((_, k) => ids[k] === i), v = inside.reduce((a, r) => a + r.v, 0), m = i * step, y = Math.floor(m / 12);
    const yy = `’${String(y).slice(2)}`;
    out.push({ label: by === "year" ? String(y) : by === "quarter" ? `Q${(m % 12) / 3 + 1} ${yy}` : `${MON[m % 12]} ${yy}`, v, n: inside.length, sum: (sum += v) });
  }
  return out;
}
const nice = (x: number) => { const p = 10 ** Math.floor(Math.log10(x || 1)); return p * ([1, 2, 2.5, 5, 10].find((m) => m * p >= x - 1e-9) ?? 10); };
/** Round steps that cover every value and always include zero. `up` and `down` count the steps on each side. */
export function scale(values: number[], steps = 4) {
  const hi = Math.max(0, ...values), lo = Math.min(0, ...values), step = nice((hi - lo) / steps || 1);
  return { step, up: Math.max(1, Math.ceil(hi / step - 1e-9)), down: Math.ceil(-lo / step - 1e-9) };
}

export function Trades({ accounts, positions, tx }: { accounts: Account[]; positions: Position[]; tx: Tx[] }) {
  const [view, setView] = useState<"trips" | "lots" | "fills">("trips");
  const [acct, setAcct] = useState("all"), [sym, setSym] = useState(""), [a, setA] = useState(""), [b, setB] = useState("");
  const ok = (s: string | null, account?: string, d?: string) => (acct === "all" || account === acct) && (s ?? "").toUpperCase().includes(sym.trim().toUpperCase()) && (!d || ((!a || d >= a) && (!b || d <= b)));
  const rows = TRIPS.filter((t) => ok(t.sym, t.acct, t.to));
  const lots = positions.filter((x) => ok(x.symbol, x.account_id));
  const fills = tx.filter((t) => t.type === "trade" && t.symbol && ok(t.symbol, t.account_id, t.ts.slice(0, 10)));
  const total = rows.reduce((s, r) => s + r.v, 0), won = rows.filter((r) => r.v > 0), lost = rows.filter((r) => r.v < 0), mean = (x: Trip[]) => (x.length ? x.reduce((s, r) => s + r.v, 0) / x.length : 0);
  const filtered = acct !== "all" || !!sym || !!a || !!b;
  return <>
    <section className="v2card tfilter" aria-label="Filter trades">
      <Seg value={view} onChange={setView} items={[["trips", "Round trips"], ["lots", "Open lots"], ["fills", "Fills"]]} />
      <span className="sep" />
      <div><span>Account</span><Select small label="Account" value={acct} onChange={setAcct} options={[{ value: "all", label: "All accounts" }, ...accounts.map((x) => ({ value: x.id, label: x.label }))]} /></div>
      <label><span>Symbol</span><input value={sym} onChange={(e) => setSym(e.target.value)} placeholder="AAPL…" maxLength={12} spellCheck={false} /></label>
      <label><span>From</span><input type="date" value={a} max={b || undefined} onChange={(e) => setA(e.target.value)} /></label>
      <label><span>To</span><input type="date" value={b} min={a || undefined} onChange={(e) => setB(e.target.value)} /></label>
      {filtered && <button className="btn sm" onClick={() => { setAcct("all"); setSym(""); setA(""); setB(""); }}>Clear</button>}
    </section>
    <div className="grid k4">
      <Stat t="Realized profit" v={usd(total)} s={`average win ${usd(mean(won))}, loss ${usd(mean(lost))}`} tone={total > 0 ? "up" : total < 0 ? "down" : undefined} />
      <Stat t="Win rate" v={rows.length ? pct(won.length / rows.length, 0, false) : "—"} s={`${won.length} won, ${lost.length} lost`} />
      <Stat t="Average hold" v={rows.length ? `${Math.round(rows.reduce((s, r) => s + held(r), 0) / rows.length)} days` : "—"} s="from buying to selling" />
      <Stat t="Trades closed" v={String(rows.length)} s={rows.length ? `${day(rows[rows.length - 1].to)} to ${day(rows[0].to)}` : "none for this filter"} />
    </div>
    <div className="tcharts"><ByPeriod rows={rows} /><BySymbol rows={rows} /></div>
    <section className="v2card">
      {view === "trips" && (rows.length ? <table className="t"><thead><tr><th>Stock</th><th>Bought</th><th>Sold</th><th>Held</th><th>Strategy</th><th className="r">Result</th></tr></thead>
        <tbody>{rows.map((r) => <tr key={r.sym + r.to}><td><div className="row" style={{ gap: 10 }}><Tile symbol={r.sym} size={28} /><div><b>{r.sym}</b><div className="mut" style={{ fontSize: 12 }}>{r.name}</div></div></div></td>
          <td>{day(r.from)} · {usd(r.buy)}</td><td>{day(r.to)} · {usd(r.sell)}</td><td>{held(r)} days</td><td>{r.strat}</td>
          <td className={"r " + (r.v >= 0 ? "up" : "down")}>{usd(r.v)} <span className="mut" style={{ fontSize: 12 }}>{pct(r.pct / 100)}</span></td></tr>)}</tbody></table> : <None t="No closed trades match these filters." />)}
      {view === "lots" && (lots.length ? <table className="t"><thead><tr><th>Stock</th><th className="r">Qty</th><th className="r">Avg cost</th><th className="r">Last</th><th className="r">Gain</th></tr></thead>
        <tbody>{lots.map((x) => <tr key={x.account_id + x.symbol}><td><div className="row" style={{ gap: 10 }}><Tile symbol={x.symbol} size={28} /><b>{x.symbol}</b></div></td><td className="r">{x.qty}</td><td className="r">{usd(x.avg_cost, 2)}</td><td className="r">{usd(x.last, 2)}</td><td className={"r " + (x.pnl >= 0 ? "up" : "down")}>{usd(x.pnl)}</td></tr>)}</tbody></table> : <None t="No open lots match these filters." />)}
      {view === "lots" && (a || b) && <div className="mut" style={{ fontSize: 12.5, marginTop: 10 }}>Dates filter closed trades and fills. Open lots show what you hold today.</div>}
      {view === "fills" && (fills.length ? <table className="t"><thead><tr><th>Date</th><th>Symbol</th><th className="r">Qty</th><th className="r">Price</th><th className="r">Amount</th></tr></thead>
        <tbody>{fills.map((t) => <tr key={t.id}><td>{day(t.ts)}</td><td>{t.symbol}</td><td className="r">{t.qty}</td><td className="r">{t.price != null ? usd(t.price, 2) : "—"}</td><td className="r">{usd(t.amount, 2)}</td></tr>)}</tbody></table>
        : <None t={filtered ? "No fills match these filters." : "No fills yet. Paper orders you approve in Ideas show up here."} />)}
    </section>
  </>;
}
const None = ({ t }: { t: string }) => <div className="mut" style={{ padding: 20, textAlign: "center" }}>{t}</div>;
function Stat({ t, v, s, tone }: { t: string; v: string; s: string; tone?: "up" | "down" }) {
  return <section className="v2card"><span className="v2lbl">{t}</span><span className={"v2big " + (tone ?? "")} style={{ fontSize: 26 }}>{v}</span><span className="mut" style={{ fontSize: 12.5 }}>{s}</span></section>;
}

/** Bars read on the left axis, the running total on the right one. Both axes share the same zero line. */
function ByPeriod({ rows }: { rows: Trip[] }) {
  const [by, setBy] = useState<By>("month"), [at, setAt] = useState<number | null>(null);
  const d = useMemo(() => periods(rows, by), [rows, by]);
  const L = scale(d.map((x) => x.v)), sums = d.map((x) => x.sum);
  if (Math.min(0, ...sums) < 0 && !L.down) L.down = 1;
  const right = nice(Math.max(Math.max(0, ...sums) / L.up, L.down ? -Math.min(0, ...sums) / L.down : 0) || L.step);
  const n = L.up + L.down, ticks = Array.from({ length: n + 1 }, (_, i) => L.up - i), top = (v: number, step: number) => ((L.up - v / step) / n) * 100;
  const x = (i: number) => ((i + 0.5) / d.length) * 100, every = Math.ceil(d.length / 9), h = at === null ? null : d[at];
  return (
    <section className="v2card">
      <div className="row"><h2 style={{ flex: 1, margin: 0 }}>Realized profit by {by}</h2><Seg value={by} onChange={(k) => { setBy(k); setAt(null); }} items={[["month", "Monthly"], ["quarter", "Quarterly"], ["year", "Yearly"]]} /></div>
      {!d.length ? <None t="No closed trades match these filters." /> : <>
        <div className="pplot" role="group" aria-label={`Realized profit by ${by}, ${usd(sums[sums.length - 1])} in total`} onMouseLeave={() => setAt(null)}>
          {ticks.map((t) => <div key={t} className={"gridl" + (t ? "" : " zero")} style={{ top: `${top(t, 1)}%` }}><span>{usd(t * L.step)}</span><span>{usd(t * right)}</span></div>)}
          <div className="plot">
            {d.map((p, i) => <div key={p.label} className="slot" tabIndex={0} aria-label={`${p.label}: ${signed(p.v)}, total so far ${usd(p.sum)}`} style={{ left: `${(i / d.length) * 100}%`, width: `${100 / d.length}%` }} onMouseEnter={() => setAt(i)} onFocus={() => setAt(i)} onBlur={() => setAt(null)}>
              {p.v !== 0 && <i className={p.v > 0 ? "win" : "loss"} style={{ top: `${top(Math.max(0, p.v), L.step)}%`, height: `${(Math.abs(p.v) / L.step / n) * 100}%` }} />}
              {i % every === 0 && <small>{p.label}</small>}</div>)}
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">{["6", "2.2"].map((w, k) => <polyline key={w} points={d.map((p, i) => `${x(i)},${top(p.sum, right)}`).join(" ")} fill="none" stroke={k ? "var(--bar)" : "var(--card)"} strokeWidth={w} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />)}</svg>
            {d.map((p, i) => (i === at || d.length === 1) && <em key={p.label} style={{ left: `${x(i)}%`, top: `${top(p.sum, right)}%` }} />)}
            {h && at !== null && <div className="ptip" style={{ left: `${x(at)}%`, transform: `translateX(${x(at) > 70 ? "calc(-100% - 14px)" : "14px"})` }}><b>{h.label}</b><span>Profit <strong>{signed(h.v)}</strong></span><span>Total so far <strong>{usd(h.sum)}</strong></span><span>{h.n} {h.n === 1 ? "sale" : "sales"}</span></div>}
          </div>
        </div>
        <div className="row mut plegend"><span><i className="key" style={{ background: "var(--up)" }} />Profit</span><span><i className="key" style={{ background: "var(--down)" }} />Loss</span><span><i className="key" style={{ background: "var(--bar)" }} />Running total (right side)</span></div>
      </>}
    </section>);
}

/** Which stocks made or lost the money, biggest gain first. Past 12 stocks, the smallest ones fold into "Others". */
function BySymbol({ rows }: { rows: Trip[] }) {
  const all = Object.entries(rows.reduce<Record<string, number>>((o, r) => ({ ...o, [r.sym]: (o[r.sym] ?? 0) + r.v }), {})).sort((p, q) => Math.abs(q[1]) - Math.abs(p[1]));
  const rest = all.length > 12 ? all.slice(11) : [], list = (rest.length ? all.slice(0, 11) : all).sort((p, q) => q[1] - p[1]);
  if (rest.length) list.push(["Others", rest.reduce((s, r) => s + r[1], 0)]);
  const S = scale(list.map((r) => r[1])), n = S.up + S.down, left = (v: number) => ((v / S.step + S.down) / n) * 100;
  return (
    <section className="v2card">
      <h2 style={{ margin: 0, lineHeight: "36px" }}>Profit by stock</h2>
      {!list.length ? <None t="Nothing to show yet." /> : <div className="cplot">
        <div className="grid-x">{Array.from({ length: n + 1 }, (_, i) => <i key={i} className={i === S.down ? "zero" : ""} style={{ left: `${(i / n) * 100}%` }}><span>{usd((i - S.down) * S.step)}</span></i>)}</div>
        {list.map(([s, v]) => <div key={s} className="crow" tabIndex={0} aria-label={`${s}: ${signed(v)}`}><span>{s}</span><div><i className={v >= 0 ? "win" : "loss"} style={{ left: `${left(Math.min(0, v))}%`, width: `${(Math.abs(v) / S.step / n) * 100}%` }} /><b style={v >= 0 && left(v) < 80 ? { left: `calc(${left(v)}% + 7px)` } : v >= 0 ? { right: `calc(${100 - left(v)}% + 7px)`, color: "var(--card)" } : { left: `calc(${left(0)}% + 7px)` }}>{signed(v)}</b></div></div>)}
      </div>}
    </section>);
}
