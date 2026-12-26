import { useEffect, useRef, useState } from "react";
import { Account, api, errCode, McpList, McpRow, Position, Summary, usd, useData } from "../api";
import { Ic } from "../components/icons";
import { Loading, Tabs } from "../components/ui";

export const BROKERS: { id: string; name: string; what: string; find: RegExp }[] = [
  { id: "ibkr", name: "Interactive Brokers", what: "US stocks, funds and options", find: /ibkr|interactive/i }, { id: "zerodha", name: "Zerodha", what: "Indian stocks and funds", find: /zerodha|kite/i },
  { id: "dhan", name: "Dhan", what: "Indian stocks and funds", find: /dhan/i }, { id: "indmoney", name: "INDmoney", what: "US and Indian stocks", find: /ind\s?money/i }];

/** The brokers Nova can look at, through the AI's connectors. Shared by this page, Settings and the connect window. */
export function useBrokers() {
  const [list, setList] = useState<McpList | null>(null), [use, setUse] = useState<string[]>([]), [busy, setBusy] = useState(true), [err, setErr] = useState<string | null>(null), n = useRef(0);
  const load = async () => { const id = ++n.current; setBusy(true); setErr(null); try { const [l, u] = await Promise.all([api.get<McpList>("/v1/claude/mcp"), api.get<{ value: string[] | null }>("/v1/settings/mcp_use")]); if (id === n.current) { setList(l); setUse(u.value ?? []); } return l; } catch (e) { if (id === n.current) setErr(errCode(e).message); return null; } finally { if (id === n.current) setBusy(false); } };
  useEffect(() => { load(); return () => { n.current = -1; }; }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const row = (b: (typeof BROKERS)[number]) => list?.servers.find((s) => b.find.test(`${s.label} ${s.name}`)), offer = (b: (typeof BROKERS)[number]) => list?.suggested.find((s) => b.find.test(`${s.label} ${s.id}`));
  const flip = async (key: string, on: boolean) => { const next = on ? [...new Set([...use, key])] : use.filter((x) => x !== key); await api.put("/v1/settings/mcp_use", { value: next }); setUse(next); };
  return { list, use, busy, err, load, row, offer, flip };
}
type Links = ReturnType<typeof useBrokers>;

/** Your account, and the real brokers Nova can read. */
export function Brokers({ first }: { first?: string | null }) {
  const accts = useData<Account[]>("/v1/accounts"), sum = useData<Summary>("/v1/summary"), pos = useData<Position[]>("/v1/positions"), [connect, setConnect] = useState<string | null>(first ?? null), links = useBrokers();
  if (!accts.data || !sum.data) return accts.error || sum.error ? <><Tabs title="Brokers" tabs={[]} value="" onChange={() => {}} /><div className="page"><div className="err" role="alert">Nova couldn't load your accounts: {accts.error ?? sum.error}</div></div></> : <Loading />;
  const d = sum.data, open = accts.data.filter((a) => a.tradable), rest = accts.data.filter((a) => !a.tradable);
  return <><Tabs title="Brokers" tabs={[]} value="" onChange={() => {}}><span className="sp" /><span className="pill warn">Sample data</span></Tabs>
    <div className="bpage"><div><h2>{open.length > 1 ? "Your accounts" : "Your account"}</h2>
      {open.map((a) => <section key={a.id} className="bacc"><div className="row"><span><b>{a.label}</b><small>{a.kind === "paper" ? "Practice money. Your ideas go here." : a.broker}</small></span><span className="pill acc">In use</span></div>
        <div className="bnum"><span>Value<b>{usd(d.total)}</b></span><span>Cash<b>{usd(d.cash)}</b></span><span>Today<b className={d.day_abs >= 0 ? "up" : "down"}>{d.day_abs >= 0 ? "+" : ""}{usd(d.day_abs)}</b></span></div></section>)}
      {rest.map((a) => { const v = (pos.data ?? []).filter((p) => p.account_id === a.id).reduce((n, p) => n + p.value, 0); return <div key={a.id} className="brow"><span><b>{a.label}</b><small>Nova only looks at this one. {usd(v)} invested.</small></span><span className="pill">Never traded</span></div>; })}
      <h2 style={{ marginTop: 38 }}>Add your real broker</h2><p className="mut">Nova reads what you own, so its ideas fit you.</p>
      <BrokerRows links={links} connect={setConnect} />
      <div className="bcan"><span><Ic n="check" s={16} w={2.3} />Sees your holdings</span><span><Ic n="check" s={16} w={2.3} />Never sees your password</span><span className="no"><Ic n="x" s={16} w={2.3} />Cannot trade real money</span></div></div></div>
    {connect && <Connect id={connect} links={links} close={() => setConnect(null)} />}</>;
}

export function BrokerRows({ links, connect }: { links: Links; connect: (id: string) => void }) {
  const [err, setErr] = useState<string | null>(null);
  return <>{BROKERS.map((b) => { const r = links.row(b), on = !!r && r.state === "connected" && links.use.includes(r.key); return <div key={b.id} className="brow"><span><b>{b.name}</b><small>{b.what}</small></span>
    {on ? <><span className="pill up">Nova can read it</span><button className="btn" onClick={() => links.flip(r!.key, false).catch((e) => setErr(errCode(e).message))}>Stop</button></> : <button className="btn" onClick={() => connect(b.id)}>Connect</button>}</div>; })}{err && <p className="err" role="alert">{err}</p>}</>;
}

/** Three steps: add it, sign in on the broker's own page, and let Nova read. */
export function Connect({ id, links, close }: { id: string; links: Links; close: () => void }) {
  const b = BROKERS.find((x) => x.id === id) ?? BROKERS[0], r: McpRow | undefined = links.row(b), offer = links.offer(b), [work, setWork] = useState(false), [msg, setMsg] = useState<string | null>(null), [sent, setSent] = useState(false), box = useRef<HTMLDivElement>(null);
  const on = !!r && r.state === "connected" && links.use.includes(r.key), step = on ? 4 : r?.state === "connected" ? 3 : r ? 2 : 1;
  useEffect(() => { box.current?.focus(); const k = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); close(); } }; addEventListener("keydown", k, true); return () => removeEventListener("keydown", k, true); }, [close]);
  const act = async (f: () => Promise<unknown>) => { setWork(true); setMsg(null); try { await f(); } catch (e) { setMsg(errCode(e).message); } finally { setWork(false); } };
  const steps: [string, string][] = [["Add it to Nova", step > 1 ? "Nova found it on this Mac." : offer ? "It is the broker's own server. Nova can only look." : "Nova needs a connector for this one."], ["Sign in there", "On the broker's own page. Your password stays with them."], ["Let Nova read it", "Your holdings and cash. It cannot place orders."]];
  const [label, go]: [string, (() => void) | null] = step === 4 ? ["Done", close] : step === 3 ? ["Let Nova read it", () => act(() => links.flip(r!.key, true))]
    : step === 2 ? (sent ? ["I have signed in", () => act(async () => { const l = await links.load(); if (l?.servers.find((s) => s.key === r!.key)?.state !== "connected") setMsg("Nova cannot see the sign-in yet. Finish it in the other window, then press this again."); })] : [r!.state === "needs_auth" ? "Sign in" : "Check again", () => act(async () => { if (r!.state === "needs_auth") { await api.post("/v1/claude/mcp/login", { id: r!.key }); setSent(true); } else await links.load(); })])
      : offer ? ["Add it", () => act(async () => { await api.post("/v1/claude/mcp/add", { id: offer.id }); await links.load(); })] : ["Check again", () => act(links.load)];
  return <div className="modal-back" onMouseDown={(e) => e.target === e.currentTarget && close()}><div className="bconnect" role="dialog" aria-modal="true" aria-label={`Connect ${b.name}`} tabIndex={-1} ref={box}>
    <div className="row"><h2>Connect {b.name}</h2><button className="ib" aria-label="Close" onClick={close}><Ic n="x" /></button></div>
    <ol>{steps.map(([t, s], i) => <li key={t} className={i + 1 < step ? "ok" : i + 1 === step ? "now" : ""}><i>{i + 1 < step ? <Ic n="check" s={15} w={2.8} /> : i + 1}</i><span><b>{t}</b><small>{s}</small></span></li>)}</ol>
    {links.busy && !work ? <p className="mut" role="status">Looking for {b.name} on this Mac…</p> : null}{(msg ?? links.err) && <p className="err" role="alert">{msg ?? links.err}</p>}
    {step === 1 && !offer && !links.busy && <p className="mut">Add the {b.name} connector to your Claude account first, then press Check again. You can also search for one in Settings, under Connectors.</p>}
    <button className="btn primary wide" disabled={work || (links.busy && step < 3)} onClick={go ?? undefined}>{work ? "One moment…" : label}</button></div></div>;
}
