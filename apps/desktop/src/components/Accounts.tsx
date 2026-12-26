import { Account, Limits, Order, pct, Position, Summary, usd, useData } from "../api";
import { coName, oneCompany } from "../companies";
import { Go } from "../tabs";
import { useGoal } from "./Goal";
import { Ic } from "./icons";

/** The list beside the portfolio: each account, brokers to connect, open orders, your limits and your goal. */
export function Accounts({ go, d, positions, close, settings }: { go: Go; d: Summary; positions: Position[]; close: () => void; settings: (t: string) => void }) {
  const accts = useData<Account[]>("/v1/accounts").data ?? [], orders = useData<Order[]>("/v1/orders").data ?? [], lim = useData<Limits>("/v1/limits").data, [goal] = useGoal();
  const open = orders.filter((o) => ["pending", "working", "submitted", "accepted", "approved"].includes(o.state)), live = accts.some((a) => a.kind === "live");
  const over = lim ? positions.filter((p) => oneCompany(p.symbol, p.sector) && p.value / d.total > lim.position_pct / 100).sort((a, b) => b.value - a.value) : [];
  return (
    <aside className="acside" aria-label="Accounts">
      <div className="phead"><h2>Accounts</h2><button className="ib" aria-label="Connect a broker" title="Connect a broker" onClick={() => go("brokers")}><Ic n="plus" /></button><button className="ib" aria-label="Close accounts" title="Close" onClick={close}><Ic n="x" /></button></div>
      <div className="acbody">
        {accts.map((a) => { const v = positions.filter((p) => p.account_id === a.id).reduce((n, p) => n + p.value, 0), one = !!a.tradable && accts.every((x) => x.id === a.id || !positions.some((p) => p.account_id === x.id)); return <section key={a.id} className={"accard" + (a.tradable ? " on" : "")}><div className="row"><span><b>{a.label}</b><small>{a.kind === "paper" ? "Practice money" : a.broker}</small></span><span className={"pill " + (a.tradable ? "acc" : "")}>{a.tradable ? "In use" : "Never traded"}</span></div>
          <dl><div><dt>{one ? "Value" : "Invested"}</dt><dd>{usd(one ? d.total : v)}</dd></div>{one && <div><dt>Cash</dt><dd>{usd(d.cash)}</dd></div>}{one && <div><dt>Today</dt><dd className={d.day_abs >= 0 ? "up" : "down"}>{d.day_abs >= 0 ? "+" : ""}{usd(d.day_abs)}</dd></div>}</dl></section>; })}
        {!live && <><h3>Your brokers</h3>{[["Interactive Brokers", "US stocks and funds"], ["Zerodha", "Indian stocks and funds"]].map(([n, s]) => <section key={n} className="accard row"><span><b>{n}</b><small>{s}</small></span><button className="btn" onClick={() => go("brokers")}>Connect</button></section>)}</>}
        <h3>Open orders</h3>
        {open.length ? open.map((o) => <section key={o.id} className="accard row"><span><b>{o.side === "buy" ? "Buy" : "Sell"} {o.qty} {o.symbol}</b><small>{o.limit_price ? `At ${usd(o.limit_price, 2)}` : "At the market price"}</small></span></section>) : <section className="accard"><b>No open orders</b><small>Orders you approve in Ideas show here.</small></section>}
        <h3>Your limits</h3>
        <button className="accard" onClick={() => settings("limits")}><b className={over.length ? "warn" : ""}>{over.length ? `${over.length} over your limit` : "All inside your limits"}</b><small>{over.length ? `${over.slice(0, 3).map((p) => `${coName(p.symbol)} ${pct(p.value / d.total, 1, false)}`).join(", ")}. The limit is ${lim!.position_pct}%.` : `No stock is over ${lim?.position_pct ?? 5}%.`}</small></button>
        <h3>Your goal</h3>
        <button className="accard" onClick={() => settings("limits")}>{goal ? <><b>{usd(goal)}</b><span className="meter"><i style={{ width: `${Math.min(100, (d.total / goal) * 100)}%` }} /></span><small>{pct(d.total / goal, 0, false)} of the way</small></> : <><b>No goal yet</b><small>Pick an amount to work towards.</small></>}</button>
      </div>
    </aside>);
}
