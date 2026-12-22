import { ReactNode, useEffect, useRef, useState } from "react";
import { api, cleanErr, Order, Plan, planTitle, Plans, shares, STRAT_COLOR, usd, useData } from "../api";
import { Buddy } from "../components/Buddy";
import { Page } from "../components/Sidebar";
import { Header, Loading, Seg, Tile } from "../components/ui";

type Tab = "waiting" | "placed" | "skipped";
const tabOf = (c: Plan): Tab => (c.status === "new" ? "waiting" : c.status === "skipped" ? "skipped" : "placed");
const p1 = (n: number) => `${n.toFixed(1)}%`;

/** Plans: Nova reads the signals, checks each against the real portfolio and explains it. You approve, then confirm. */
export function Orders({ go, onChange }: { go: (p: Page) => void; onChange: () => void }) {
  const data = useData<Plans>("/v1/plans");
  const [tab, setTab] = useState<Tab>("waiting");
  const [sel, setSel] = useState<string | null>(null);
  const [draft, setDraft] = useState<Order | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const d = data.data;
  const list = (d?.plans ?? []).filter((c) => tabOf(c) === tab);
  const plan = list.find((c) => c.id === sel) ?? list[0];
  useEffect(() => { setDraft(null); setErr(null); }, [plan?.id]);
  useEffect(() => {
    if (!confirm) return;
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") setConfirm(false); };
    addEventListener("keydown", k); return () => removeEventListener("keydown", k);
  }, [confirm]);
  const refresh = () => { data.reload(); onChange(); };

  async function run(fn: () => Promise<void>) {
    setBusy(true); setErr(null); setDone(null);
    try { await fn(); } catch (e) { setErr(cleanErr(e)); } finally { setBusy(false); }
  }
  const approve = () => run(async () => {
    const o = await api.post<Order>("/v1/orders/draft", { call_id: plan!.id, account_id: d!.account!.id });
    setDraft(o);
    if (o.state === "checked") setConfirm(true);
  });
  const place = () => { setConfirm(false); return run(async () => {
    const o = await api.post<Order>(`/v1/orders/${draft!.id}/place`, { confirmed: true });
    setDone(o.state === "rejected" ? `The paper order for ${o.symbol} was rejected${o.reject_reason ? `: ${o.reject_reason}` : "."}` : `${planTitle(plan!)} is approved. It is in your Approved list.`);
    window.nova.notify(o.state === "rejected" ? "Paper order rejected" : "Paper order " + o.state, `${o.side.toUpperCase()} ${o.qty} ${o.symbol}`);
    setSel(null); refresh();
  }); };
  const skip = () => run(async () => { await api.post(`/v1/calls/${plan!.id}/skip`); setDone(`${planTitle(plan!)} is skipped. You can bring it back from the Skipped list.`); setSel(null); refresh(); });
  const restore = () => run(async () => { await api.post(`/v1/calls/${plan!.id}/restore`); setSel(null); refresh(); });

  if (!d) return <><Header title="Plans" />{data.error ? <div className="page"><div className="err" role="alert">Nova couldn't load your plans: {data.error}</div><button className="btn" style={{ alignSelf: "flex-start" }} onClick={data.reload}>Try again</button></div> : <Loading />}</>;
  const count = (t: Tab) => d.plans.filter((c) => tabOf(c) === t).length;
  const doing = list.filter((c) => c.nova.verdict === "do"), skipping = list.filter((c) => c.nova.verdict === "skip");
  const row = (c: Plan) => <PlanRow key={c.id} c={c} on={c.id === plan?.id} pick={() => { setSel(c.id); setDone(null); }} />;
  return (
    <>
      <Header title="Plans"><span className="pill warn">Sample data</span>
        <Seg items={[["waiting", `To decide · ${count("waiting")}`], ["placed", "Approved"], ["skipped", "Skipped"]]} value={tab} onChange={(t) => { setTab(t); setSel(null); setDone(null); }} />
      </Header>
      <div className="page">
        <p className="mut" style={{ margin: "-8px 0 0" }}>Nova reads the signals, checks them against your portfolio and explains each trade. You decide.</p>
        {tab === "waiting" && <Checkup d={d} doing={doing.length} />}
        {done && <div className="soft" role="status">{done}</div>}
        {!plan ? <section className="card empty fill">{tab === "waiting" ? "Nothing to decide. Nova will add a new plan when it finds a good signal." : tab === "placed" ? "Nothing approved yet." : "Nothing skipped yet."}{err && <div className="err" role="alert">{err}</div>}</section>
          : <div className="split fill">
            <section className="v2card plist">
              {tab === "waiting" ? <>
                {doing.length > 0 && <h3>Do these, in this order<span>cash in or out</span></h3>}{doing.map(row)}
                {skipping.length > 0 && <h3>Better to skip</h3>}{skipping.map(row)}
              </> : list.map(row)}
            </section>
            <Detail c={plan} limit={d.position_limit}>
              {draft?.state === "blocked" && <div className="err" style={{ marginTop: 14 }}>Blocked by your rules: {draft.reject_reason}</div>}
              {err && <div className="err" role="alert" style={{ marginTop: 14 }}>{err}</div>}
              <div className="pfoot">
                {tab === "waiting" && <span className="mut">You get one last confirm before anything is sent. Paper money only.</span>}
                <button className="btn" onClick={() => { sessionStorage.setItem("talk.ask", `Explain the plan to ${plan.side} ${plan.symbol}. Why now, and what could go wrong?`); go("talk"); }}>Ask Nova</button>
                {tab === "waiting" && <><button className="btn" onClick={skip} disabled={busy}>Skip</button>
                  <button className="btn primary" onClick={approve} disabled={busy || !d.account || blocked(plan)}>{busy ? "Checking…" : blocked(plan) ? "Blocked by your rules" : "Approve"}</button></>}
                {tab === "skipped" && <button className="btn primary" onClick={restore} disabled={busy}>Bring it back</button>}
              </div>
            </Detail>
          </div>}
      </div>
      {confirm && draft && plan && <Confirm c={plan} account={d.account?.label ?? "paper"} cancel={() => setConfirm(false)} place={place} />}
    </>
  );
}

const blocked = (c: Plan) => c.nova.checks.some((x) => !x.ok) || c.nova.cash_change === 0;

function Checkup({ d, doing }: { d: Plans; doing: number }) {
  const n = d.over_limit.length, b = d.before, a = d.after;
  const title = !n ? "Your portfolio is in good shape" : `${n} holding${n > 1 ? "s are" : " is"} over your ${d.position_limit}% limit`;
  const body = !n ? "Every holding is inside your limit, so nothing needs a rebalance." : `The biggest is ${d.over_limit[0].symbol} at ${p1(d.over_limit[0].pct)}. ${doing ? `Follow my ${doing} suggestion${doing > 1 ? "s" : ""} and ${d.over_after ? `${d.over_after} stay${d.over_after === 1 ? "s" : ""} over, so we go step by step.` : "everything fits again."}` : "I have no trim to suggest right now."}`;
  const stats: [string, string, string, string][] = [];
  if (b.position && a.position) stats.push(["Biggest holding", p1(b.position.pct), p1(a.position.pct), `${a.position.name}, limit ${d.position_limit}%`]);
  if (b.sector && a.sector) stats.push(["Biggest sector", p1(b.sector.pct), p1(a.sector.pct), b.sector.name]);
  stats.push(["Cash", p1(b.cash), p1(a.cash), "of your money"]);
  return (
    <section className="hero" aria-label="Portfolio check"><Buddy mood={n ? "think" : "happy"} size={78} />
      <div className="tx"><b>{title}</b><p>{body}</p></div>
      {stats.map(([t, x, y, s]) => <div key={t} className="stat"><small>{t}</small><b>{x === y ? x : <><span>{x} → </span>{y}</>}</b><small>{s}</small></div>)}
    </section>);
}

export function StratTag({ s }: { s: { id: string; name: string } }) {
  return <><i className="sdot" style={{ background: STRAT_COLOR[s.id] ?? STRAT_COLOR.other }} />{s.name}</>;
}

function PlanRow({ c, on, pick }: { c: Plan; on: boolean; pick: () => void }) {
  const n = c.nova, ok = n.verdict === "do";
  return (
    <button className={"prow" + (on ? " on" : "")} aria-pressed={on} onClick={pick}><Tile symbol={c.symbol} size={38} />
      <span className="tx"><b>{planTitle(c)}</b><small><StratTag s={n.strategy} /></small></span>
      <span className="end"><b>{n.cash_change > 0 ? "+" : ""}{usd(n.cash_change)}</b>
        <small className={c.status !== "new" ? "" : ok ? "up" : "warn"}>{c.status === "new" ? (ok ? "Nova agrees" : "Nova says skip") : c.status === "skipped" ? "Skipped" : "Approved"}</small></span>
    </button>);
}

function Meter({ t, v, limit, note }: { t: string; v: [number, number]; limit?: number; note?: string }) {
  const max = Math.max(v[0], v[1], limit ?? 0, 1) * 1.12, w = (x: number) => `${Math.min(100, (Math.max(0, x) / max) * 100)}%`;
  return <div className="meter"><div className="top"><span>{t}</span><span>{v[0] !== v[1] && <span className="mut">{p1(v[0])} → </span>}<b>{p1(v[1])}</b></span></div>
    <div className="track"><i style={{ width: w(Math.max(...v)) }} /><i style={{ width: w(Math.min(...v)) }} />{limit != null && <u style={{ left: w(limit) }} />}</div>{note && <small>{note}</small>}</div>;
}

function Detail({ c, limit, children }: { c: Plan; limit: number; children: ReactNode }) {
  const n = c.nova, s = n.strategy, ok = n.verdict === "do", waiting = c.status === "new", settled = !waiting && c.status !== "skipped";
  const facts: [string, string, string?][] = c.side === "buy"
    ? [["You pay", usd(-n.cash_change)], ["Leave if it falls below", c.stop ? usd(c.stop, 2) : "Not set"], ...(n.risk != null ? [["You could lose", usd(n.risk), "down"] as [string, string, string]] : []), ...(n.reward != null ? [["You could make", usd(n.reward), "up"] as [string, string, string]] : [])]
    : [["You get", usd(n.cash_change), "up"], ...(settled ? [] : [["After this", `${p1(n.impact.position[1])} in ${c.symbol}`], ["If you wait", `It stays at ${p1(n.impact.position[0])}`]] as [string, string][])];
  const record = s.win != null && s.n ? `${s.win}% of ${s.n} sample trades won` : s.avg != null && s.n ? `${s.n} sample buys, ${s.avg > 0 ? "+" : ""}${s.avg}% on average` : s.rule;
  const failed = n.checks.filter((x) => !x.ok).length;
  return (
    <section className="v2card">
      <div className="row" style={{ gap: 14 }}><Tile symbol={c.symbol} size={46} />
        <div style={{ flex: 1 }}><h2 style={{ margin: 0, fontSize: 22, letterSpacing: -.4 }}>{planTitle(c)}</h2><span className="mut" style={{ fontSize: 13.5 }}>{c.side === "buy" ? "Buy" : "Sell"} {shares(c.qty)} at about {usd(c.entry, 2)}</span></div>
        <span className="pill">{c.side === "trim" ? "Rebalance" : c.side === "sell" ? "Exit" : "New buy"}</span></div>
      <div className="p3">
        <div className={"pbox " + (ok ? "do" : "skip")}><small>Nova's advice</small><b>{n.title}</b><p>{n.why}</p>
          <div className="foot">{n.points.filter((x) => x.text !== n.why).map((x) => <div key={x.text} className="pt"><span aria-hidden="true">{x.ok ? "✓" : "!"}</span>{x.text}</div>)}</div></div>
        <div className="pbox"><small>{s.id === "limit" ? "The rule behind it" : "The signal behind it"}</small><b><StratTag s={s} /></b>{c.reasons.map((r) => <p key={r}>{r}</p>)}<div className="foot mut">{record}</div></div>
        <div className="pbox"><small>Your portfolio</small><b>{settled ? "Right now" : "Before and after"}</b>
          <Meter t={c.symbol} v={n.impact.position} limit={limit} note={`Limit ${limit}%`} />
          {n.impact.sector && <Meter t={n.sector!} v={n.impact.sector} note="Whole sector" />}
          <Meter t="Cash" v={n.impact.cash} /></div>
      </div>
      <div className="facts">{facts.map(([t, v, tone]) => <div key={t}><small>{t}</small><b className={tone}>{v}</b></div>)}</div>
      {waiting && <details key={c.id} className="checks"><summary>{failed ? `${failed} of ${n.checks.length} safety checks failed` : `All ${n.checks.length} safety checks pass`}</summary>
        {n.checks.map((x) => <div key={x.rule}><span className={x.ok ? "up" : "down"}>{x.ok ? "✓" : "✕"}</span><span style={{ textTransform: "capitalize" }}>{x.rule.replace(/_/g, " ")}</span><span className="mut">{x.detail}</span></div>)}</details>}
      {children}
    </section>);
}

function Confirm({ c, account, cancel, place }: { c: Plan; account: string; cancel: () => void; place: () => void }) {
  const first = useRef<HTMLButtonElement>(null);
  useEffect(() => first.current?.focus(), []);
  return (
    <div className="modal-back" role="dialog" aria-modal="true" aria-labelledby="cf-t" onMouseDown={(e) => e.target === e.currentTarget && cancel()}>
      <div className="card pad" style={{ width: 420 }}>
        <h2 id="cf-t">Place this paper order?</h2>
        <p>{c.side === "buy" ? "Buy" : "Sell"} {shares(c.qty)} of {c.symbol} at about {usd(c.entry, 2)}{c.side === "buy" && c.stop ? `. Leave if it falls below ${usd(c.stop, 2)}` : ""}. Account: {account}. {c.nova.verdict === "skip" ? "Nova suggested skipping this one. " : ""}Your safety checks passed.</p>
        <div className="row" style={{ justifyContent: "flex-end" }}><button ref={first} className="btn" onClick={cancel}>Cancel</button><button className="btn primary" onClick={place}>Place paper order</button></div>
      </div>
    </div>);
}
