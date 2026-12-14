import { useEffect, useState } from "react";
import { Account, api, Call, Order, useData } from "../api";
import { Header } from "../components/ui";

export function Orders() {
  const calls = useData<Call[]>("/v1/calls");
  const accounts = useData<Account[]>("/v1/accounts");
  const orders = useData<Order[]>("/v1/orders");
  const [sel, setSel] = useState<string | null>(null);
  const [acct, setAcct] = useState("paper-1");
  const [draft, setDraft] = useState<Order | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const open = (calls.data ?? []).filter((c) => c.status === "new");
  const call = (calls.data ?? []).find((c) => c.id === sel) ?? open[0];
  useEffect(() => { setDraft(null); setErr(null); }, [sel, acct]);

  async function check() { setErr(null); try { setDraft(await api.post<Order>("/v1/orders/draft", { call_id: call!.id, account_id: acct })); } catch (e) { setErr((e as Error).message); } }
  async function place() {
    setConfirm(false);
    try {
      const o = await api.post<Order>(`/v1/orders/${draft!.id}/place`, { confirmed: true });
      setDraft(o); calls.reload(); orders.reload();
      window.nova.notify(o.state === "rejected" ? "Order rejected" : "Order " + o.state, `${o.side.toUpperCase()} ${o.qty} ${o.symbol}`);
    } catch (e) { setErr((e as Error).message); }
  }
  async function skip() { await api.post(`/v1/calls/${call!.id}/skip`); setSel(null); calls.reload(); }
  const rr = call && call.side === "buy" && call.target && call.stop ? (call.target - call.entry) / (call.entry - call.stop) : null;

  return (
    <div style={{ display: "flex", height: "100%" }}>
      <section style={{ width: 340, borderRight: "1px solid var(--line)", display: "flex", flexDirection: "column" }}>
        <Header title="Orders" />
        <div style={{ overflow: "auto" }}>
          <div className="mut" style={{ padding: "12px 16px 6px", fontSize: 11.5, fontWeight: 600 }}>NOVA'S CALLS · {open.length}</div>
          {open.length === 0 && <div className="empty">Nothing to do tonight.</div>}
          {open.map((c) => (
            <div key={c.id} className={"list-item" + (c.id === call?.id ? " on" : "")} onClick={() => setSel(c.id)} role="button" tabIndex={0}>
              <span className={"pill " + (c.side === "buy" ? "up" : c.side === "sell" ? "down" : "warn")}>{c.side.toUpperCase()}</span>
              <div style={{ flex: 1, minWidth: 0 }}><b>{c.symbol}</b><div className="mut" style={{ fontSize: 12, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{c.reasons[0]}</div></div>
            </div>))}
          <div className="mut" style={{ padding: "16px 16px 6px", fontSize: 11.5, fontWeight: 600 }}>HISTORY</div>
          {(orders.data ?? []).map((o) => (
            <div key={o.id} className="list-item" style={{ cursor: "default" }}><b style={{ width: 54 }}>{o.symbol}</b><span className="mut" style={{ flex: 1, fontSize: 12.5 }}>{o.side} {o.qty} @ {o.limit_price}</span>
              <span className={"pill " + (o.state === "filled" ? "up" : o.state === "blocked" || o.state === "rejected" ? "down" : "acc")}>{o.state}</span></div>))}
        </div>
      </section>
      <section style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column" }}>
        {!call ? <div className="empty" style={{ margin: "auto" }}>No calls waiting. Nova checks the market each evening.</div> : <>
          <header className="head drag"><h1>{call.side.toUpperCase()} {call.symbol}</h1><span className="mut nodrag" style={{ fontSize: 12.5 }}>{call.strategy}</span></header>
          <div className="page" style={{ maxWidth: 820 }}>
            <section className="card pad"><h2>Why {call.side} {call.symbol} now</h2>
              {call.reasons.map((r) => <div key={r} className="row" style={{ alignItems: "flex-start", padding: "6px 0" }}><span className="up">✓</span>{r}</div>)}</section>
            <div className="grid k4">
              <div className="card kpi"><span>Entry</span><b>{call.entry}</b></div>
              <div className="card kpi"><span>Stop</span><b className="down">{call.stop || "—"}</b></div>
              <div className="card kpi"><span>Target</span><b className="up">{call.target ?? "—"}</b></div>
              <div className="card kpi"><span>Quantity</span><b>{call.qty}</b><small>{rr ? `R:R ${rr.toFixed(1)}` : ""}</small></div>
            </div>
            {draft && <section className="card pad"><h2>Rule check {draft.state === "blocked" ? <span className="pill down">blocked</span> : <span className="pill up">{draft.state}</span>}</h2>
              {draft.checks.map((c) => <div key={c.rule} className="row" style={{ padding: "4px 0", fontSize: 13 }}><span className={c.ok ? "up" : "down"}>{c.ok ? "✓" : "✕"}</span><span style={{ width: 150 }}>{c.rule.replace(/_/g, " ")}</span><span className="mut">{c.detail}</span></div>)}
              {draft.reject_reason && <div className="err" style={{ marginTop: 8 }}>{draft.reject_reason}</div>}</section>}
            {err && <div className="err" role="alert">{err}</div>}
            <div className="row card pad">
              <label className="row" style={{ flex: 1 }}>Account
                <select value={acct} onChange={(e) => setAcct(e.target.value)} style={{ height: 34, borderRadius: 8, border: "1px solid var(--line)", background: "var(--bg)", padding: "0 8px" }}>
                  {(accounts.data ?? []).map((a) => <option key={a.id} value={a.id}>{a.label} · {a.kind}{a.tradable ? "" : " · locked"}</option>)}
                </select></label>
              <button className="btn" onClick={skip}>Skip</button>
              {!draft || draft.state === "blocked" ? <button className="btn" onClick={check}>Check rules</button> : null}
              <button className="btn primary" disabled={draft?.state !== "checked"} onClick={() => setConfirm(true)}>Place order</button>
            </div>
          </div>
        </>}
      </section>
      {confirm && draft && (
        <div role="dialog" aria-modal="true" style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,.35)", display: "grid", placeItems: "center" }}>
          <div className="card pad" style={{ width: 380 }}>
            <h2>Place this order?</h2>
            <p>{draft.side.toUpperCase()} {draft.qty} {draft.symbol} at {draft.limit_price}, stop {draft.stop}. Account: {accounts.data?.find((a) => a.id === draft.account_id)?.label}.</p>
            <div className="row" style={{ justifyContent: "flex-end" }}><button className="btn" onClick={() => setConfirm(false)}>Cancel</button><button className="btn primary" autoFocus onClick={place}>Place {draft.side} order</button></div>
          </div>
        </div>)}
    </div>
  );
}
