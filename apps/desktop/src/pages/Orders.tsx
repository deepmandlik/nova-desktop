import { useEffect, useMemo, useState } from "react";
import { Account, api, Call, cleanErr, Order, useData } from "../api";
import { Header, Tile } from "../components/ui";
import { sampleBars } from "./Chart";

type Tab = "waiting" | "placed" | "skipped";

/** Trade plans: Nova drafts, you read it in plain words, approve, then confirm. No order ticket. */
export function Orders() {
  const calls = useData<Call[]>("/v1/calls");
  const accounts = useData<Account[]>("/v1/accounts");
  const orders = useData<Order[]>("/v1/orders");
  const [tab, setTab] = useState<Tab>("waiting");
  const [sel, setSel] = useState<string | null>(null);
  const [draft, setDraft] = useState<Order | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const all = calls.data ?? [];
  const list = all.filter((c) => (tab === "waiting" ? c.status === "new" : tab === "skipped" ? c.status === "skipped" : c.status !== "new" && c.status !== "skipped"));
  const call = list.find((c) => c.id === sel) ?? list[0];
  const acct = (accounts.data ?? []).find((a) => a.kind === "paper" && a.tradable) ?? (accounts.data ?? [])[0];
  useEffect(() => { setDraft(null); setErr(null); }, [call?.id]);

  async function approve() {
    if (!call || !acct) return;
    setBusy(true); setErr(null);
    try {
      const d = await api.post<Order>("/v1/orders/draft", { call_id: call.id, account_id: acct.id });
      setDraft(d);
      if (d.state === "checked") setConfirm(true);
    } catch (e) { setErr(cleanErr(e)); } finally { setBusy(false); }
  }
  async function place() {
    setConfirm(false); setBusy(true);
    try {
      const o = await api.post<Order>(`/v1/orders/${draft!.id}/place`, { confirmed: true });
      setDraft(o); calls.reload(); orders.reload();
      window.nova.notify(o.state === "rejected" ? "Paper order rejected" : "Paper order " + o.state, `${o.side.toUpperCase()} ${o.qty} ${o.symbol}`);
    } catch (e) { setErr(cleanErr(e)); } finally { setBusy(false); }
  }
  async function skip() { if (!call) return; await api.post(`/v1/calls/${call.id}/skip`); setSel(null); calls.reload(); }

  const count = (t: Tab) => all.filter((c) => (t === "waiting" ? c.status === "new" : t === "skipped" ? c.status === "skipped" : c.status !== "new" && c.status !== "skipped")).length;
  return (
    <>
      <Header title="Trade plans">
        <div className="seg" role="tablist">{([["waiting", "Waiting"], ["placed", "Placed"], ["skipped", "Skipped"]] as [Tab, string][]).map(([k, l]) => (
          <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? "on" : ""} onClick={() => { setTab(k); setSel(null); }}>{l} · {count(k)}</button>))}</div>
      </Header>
      <div className="page">
        <p className="mut" style={{ margin: "-10px 0 0" }}>Nova drafts a plan when a stock fits your strategies. You read it and decide. Paper account only.</p>
        {list.length === 0 ? <section className="card empty">{tab === "waiting" ? "No plans waiting. Nova checks the market each evening." : "Nothing here yet."}</section> : <>
          <div className="plan-cards">{list.slice(0, 6).map((c) => (
            <button key={c.id} className={"card plan-card" + (c.id === call?.id ? " on" : "")} onClick={() => setSel(c.id)}>
              <span className="row" style={{ gap: 12 }}><Tile symbol={c.symbol} size={40} />
                <span style={{ flex: 1, textAlign: "left" }}><b>{c.symbol}</b><small className="mut">{c.strategy ?? "Nova"}</small></span>
                <span className={"pill " + tone(c.side)}>{c.side.toUpperCase()}</span></span>
              <span className="mut" style={{ fontSize: 12.5, textAlign: "left" }}>{rrText(c)}</span>
            </button>))}</div>
          {call && <PlanDetail call={call} draft={draft} err={err} busy={busy} acct={acct} onApprove={approve} onSkip={skip} waiting={call.status === "new"} />}
        </>}
      </div>
      {confirm && draft && (
        <div className="modal-back" role="dialog" aria-modal="true" aria-labelledby="cf-t">
          <div className="card pad" style={{ width: 400 }}>
            <h2 id="cf-t">Place this paper order?</h2>
            <p>{draft.side.toUpperCase()} {draft.qty} {draft.symbol} at {draft.limit_price}, exit if below {draft.stop}. Account: {acct?.label}. All rule checks passed.</p>
            <div className="row" style={{ justifyContent: "flex-end" }}><button className="btn" onClick={() => setConfirm(false)}>Cancel</button><button className="btn primary" autoFocus onClick={place}>Place paper order</button></div>
          </div>
        </div>)}
    </>
  );
}

const tone = (s: string) => (s === "buy" ? "up" : s === "sell" ? "down" : "warn");
const rr = (c: Call) => (c.target && c.stop && c.entry !== c.stop ? Math.abs(c.target - c.entry) / Math.abs(c.entry - c.stop) : null);
const rrText = (c: Call) => { const r = rr(c); return r ? `Aims to make $${r.toFixed(1)} for every $1 at risk` : c.side === "trim" ? `Trim ${c.qty} shares` : `${c.qty} shares`; };

function PlanDetail({ call, draft, err, busy, acct, onApprove, onSkip, waiting }: {
  call: Call; draft: Order | null; err: string | null; busy: boolean; acct?: Account; onApprove: () => void; onSkip: () => void; waiting: boolean;
}) {
  const bars = useMemo(() => sampleBars(call.symbol, call.entry).slice(-60), [call.symbol, call.entry]);
  const lo = Math.min(...bars.map((b) => b.low), call.stop || Infinity), hi = Math.max(...bars.map((b) => b.high), call.target ?? 0);
  const y = (p: number) => 250 - ((p - lo) / (hi - lo || 1)) * 230;
  const risk = call.stop ? Math.abs(call.entry - call.stop) * call.qty : 0, reward = call.target ? Math.abs(call.target - call.entry) * call.qty : 0;
  const pctOf = (p: number) => ((p / call.entry - 1) * 100).toFixed(1);
  return (
    <section className="card pad plan-detail">
      <div className="col" style={{ gap: 14, minWidth: 0 }}>
        <div className="row" style={{ gap: 12 }}><Tile symbol={call.symbol} size={44} /><div><h2 style={{ margin: 0, fontSize: 20 }}>{call.side === "buy" ? "Buy" : call.side === "sell" ? "Sell" : "Trim"} {call.symbol}</h2>
          <span className="mut" style={{ fontSize: 13 }}>{call.entry} · strategy {call.strategy ?? "Nova"}</span></div></div>
        <div className="plan-chart">
          <svg viewBox="0 0 600 260" preserveAspectRatio="none" role="img" aria-label={`${call.symbol} last 60 days with plan levels`}>
            {call.target && <rect x="0" y={y(call.target)} width="600" height={Math.max(0, y(call.entry) - y(call.target))} fill="var(--up-soft)" />}
            {call.stop > 0 && <rect x="0" y={y(call.entry)} width="600" height={Math.max(0, y(call.stop) - y(call.entry))} fill="var(--down-soft)" />}
            {bars.map((b, i) => { const x = i * 10 + 5, c = b.close >= b.open ? "var(--up)" : "var(--down)"; return <g key={i}><line x1={x} x2={x} y1={y(b.high)} y2={y(b.low)} stroke={c} /><rect x={x - 3} y={y(Math.max(b.open, b.close))} width="6" height={Math.max(1, Math.abs(y(b.open) - y(b.close)))} fill={c} /></g>; })}
            <line x1="0" x2="600" y1={y(call.entry)} y2={y(call.entry)} stroke="var(--ink)" strokeDasharray="5 4" vectorEffect="non-scaling-stroke" />
          </svg>
          {call.target && <span className="lvl up" style={{ top: `${(y(call.target) / 260) * 100}%` }}>Target {call.target} · +{pctOf(call.target)}%</span>}
          <span className="lvl" style={{ top: `${(y(call.entry) / 260) * 100}%` }}>{call.side === "buy" ? "Buy" : "Sell"} at {call.entry}</span>
          {call.stop > 0 && <span className="lvl down" style={{ top: `${(y(call.stop) / 260) * 100}%` }}>Exit if below {call.stop} · {pctOf(call.stop)}%</span>}
        </div>
        {risk > 0 && reward > 0 && <div>
          <div className="row" style={{ gap: 3, height: 12 }}><span style={{ flex: risk, height: 12, borderRadius: 6, background: "var(--down)" }} /><span style={{ flex: reward, height: 12, borderRadius: 6, background: "var(--up)" }} /></div>
          <div className="row mut" style={{ justifyContent: "space-between", fontSize: 12.5, marginTop: 6 }}><span>Could lose ${risk.toFixed(0)}</span><span>{rrText(call)}</span><span>Could make ${reward.toFixed(0)}</span></div>
        </div>}
      </div>
      <div className="col" style={{ gap: 14 }}>
        <div className="soft"><b>In plain words</b>{call.reasons.map((r) => <p key={r} className="mut" style={{ margin: "6px 0 0", lineHeight: 1.55 }}>{r}</p>)}</div>
        <div className="soft"><b>Fits your rules</b>
          {draft ? draft.checks.map((c) => <div key={c.rule} className="row" style={{ fontSize: 13, height: 28 }}><span className={c.ok ? "up" : "down"}>{c.ok ? "✓" : "✕"}</span><span style={{ flex: 1 }}>{c.rule.replace(/_/g, " ")}</span><span className="mut">{c.detail}</span></div>)
            : <p className="mut" style={{ margin: "6px 0 0", fontSize: 13 }}>Checked in code when you approve: position size, risk per trade, open risk, daily loss, NISA lock.</p>}
          {draft?.reject_reason && <div className="err" style={{ marginTop: 8 }}>{draft.reject_reason}</div>}
        </div>
        {err && <div className="err" role="alert">{err}</div>}
        {waiting ? <>
          <div className="row" style={{ marginTop: "auto", gap: 10 }}>
            <button className="btn" style={{ flex: 1, height: 46 }} onClick={onSkip} disabled={busy}>Skip</button>
            <button className="btn primary" style={{ flex: 2, height: 46 }} onClick={onApprove} disabled={busy || !acct || draft?.state === "blocked"}>{busy ? "Checking…" : draft?.state === "blocked" ? "Blocked by your rules" : "Approve plan"}</button>
          </div>
          <span className="mut" style={{ fontSize: 12, textAlign: "center" }}>Approving checks your rules, then asks you once more before anything is sent.</span>
        </> : <span className="pill" style={{ alignSelf: "flex-start" }}>{call.status}</span>}
      </div>
    </section>
  );
}
