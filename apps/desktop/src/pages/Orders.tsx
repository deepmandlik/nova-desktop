import { useEffect, useMemo, useRef, useState } from "react";
import { api, cleanErr, Order, pct, Plan, Plans, Position, shares, usd, useData } from "../api";
import { coName } from "../companies";
import { sampleBars } from "../bars";
import { Comet } from "../components/Comet";
import { Ic } from "../components/icons";
import { Level, LiveChart, Span } from "../components/LiveChart";
import { Papers } from "../components/Nova";
import { Select } from "../components/Select";
import { market, useMarket } from "../market";
import { avg, Bars, beta, change, read, rsi, swing } from "../stats";
import { Go } from "../tabs";
import { Header, Loading, Seg, Stats, Tile } from "../components/ui";
import { debate, ICON, ideaTitle, mind, record, tally, View, views, Who } from "../ideas";

type Tab = "waiting" | "placed" | "skipped";
const tabOf = (c: Plan): Tab => (c.status === "new" ? "waiting" : c.status === "skipped" ? "skipped" : "placed");
const p1 = (n: number) => `${n.toFixed(1)}%`;
const signed = (n: number) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${usd(Math.abs(n))}`;
const failed = (c: Plan) => c.nova.checks.some((x) => !x.ok);
const blocked = (c: Plan) => failed(c) || c.nova.cash_change === 0;
const Icon = ({ d, s = 18 }: { d: string; s?: number }) => <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>;
/** Ideas: the list on the left, one idea with its live chart in the middle, its numbers on the right. Approving always needs one more confirm. */
export function Orders({ go, ask, onChange, first }: { go: Go; ask: (q: string) => void; onChange: () => void; first: string | null }) {
  const data = useData<Plans>("/v1/plans");
  const pos = useData<Position[]>("/v1/positions");
  const [view, setView] = useState<"work" | "list">("list");
  const [tab, setTab] = useState<Tab>("waiting");
  const [sel, setSel] = useState<string | null>(first);
  const [strat, setStrat] = useState("all");
  const [draft, setDraft] = useState<Order | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [party, setParty] = useState(false);
  const top = useRef<HTMLDivElement>(null);
  const d = data.data;
  useEffect(() => { if (first) { setSel(first); setView("list"); } }, [first]);
  useEffect(() => { setDraft(null); setErr(null); top.current?.scrollTo(0, 0); }, [sel, view]);
  const list = (d?.plans ?? []).filter((c) => tabOf(c) === tab && (strat === "all" || c.nova.strategy.name === strat));
  const plan = d?.plans.find((c) => c.id === sel) ?? list.find((c) => c.nova.verdict === "do") ?? list[0];
  useEffect(() => { if (plan && tabOf(plan) !== tab && plan.id === sel) setTab(tabOf(plan)); }, [sel]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!party) return; const t = setTimeout(() => setParty(false), 4000); return () => clearTimeout(t); }, [party]);
  useEffect(() => {
    if (!confirm) return;
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") setConfirm(false); };
    addEventListener("keydown", k); return () => removeEventListener("keydown", k);
  }, [confirm]);
  const refresh = () => { data.reload(); pos.reload(); onChange(); };

  async function run(fn: () => Promise<void>) {
    setBusy(true); setErr(null);
    try { await fn(); } catch (e) { setErr(cleanErr(e)); } finally { setBusy(false); }
  }
  const approve = () => run(async () => {
    const o = await api.post<Order>("/v1/orders/draft", { call_id: plan!.id, account_id: d!.account!.id });
    setDraft(o);
    if (o.state === "blocked") setErr(`Blocked by your rules: ${o.reject_reason}`); else setConfirm(true);
  });
  const place = () => { setConfirm(false); return run(async () => {
    const o = await api.post<Order>(`/v1/orders/${draft!.id}/place`, { confirmed: true });
    window.nova.notify(o.state === "rejected" ? "Paper order rejected" : "Paper order " + o.state, `${o.side.toUpperCase()} ${o.qty} ${o.symbol}`);
    if (o.state === "rejected") setErr(`The paper order was rejected${o.reject_reason ? `: ${o.reject_reason}` : "."}`); else setParty(true);
    refresh();
  }); };
  const skip = () => run(async () => { await api.post(`/v1/calls/${plan!.id}/skip`); refresh(); });
  const restore = () => run(async () => { await api.post(`/v1/calls/${plan!.id}/restore`); refresh(); });

  if (!d) return <><Header title="Ideas" />{data.error ? <div className="page"><div className="err" role="alert">Nova couldn't load your ideas: {data.error}</div><button className="btn" style={{ alignSelf: "flex-start" }} onClick={data.reload}>Try again</button></div> : <Loading />}</>;
  const of = (t: Tab) => d.plans.filter((c) => tabOf(c) === t).length;
  const open = d.plans.filter((c) => c.status === "new"), doing = list.filter((c) => c.nova.verdict === "do"), other = list.filter((c) => c.nova.verdict === "skip"), names = [...new Set(d.plans.map((c) => c.nova.strategy.name))];
  const groups: [string, Plan[]][] = tab === "waiting" ? [["Do these, in this order", doing], ["Better to skip", other]] : [[tab === "placed" ? "Approved" : "Skipped", list]];
  const n = (t: Tab, l: string) => `${l}${of(t) ? ` ${of(t)}` : ""}`;
  if (view === "work") return <Work d={d} open={open.length} holdings={new Set((pos.data ?? []).map((x) => x.symbol)).size} see={() => setView("list")} />;
  const next = open.find((c) => c.id !== plan?.id);
  return (
    <>
      <div className="tabbar"><h1>Ideas</h1><Seg items={[["waiting", n("waiting", "To decide")], ["placed", n("placed", "Approved")], ["skipped", n("skipped", "Skipped")]]} value={tab} onChange={(t) => { setTab(t); setSel(null); }} />
        <Select small label="Strategy" value={strat} onChange={(v) => { setStrat(v); setSel(null); }} options={[{ value: "all", label: "All strategies" }, ...names.map((x) => ({ value: x, label: x }))]} /><span className="sp" /><button className="btn" onClick={() => setView("work")}>How Nova found these</button><span className="pill warn">Sample data</span></div>
      <div className="ideas">
        <nav className="ilist2" aria-label="Ideas"><div>
          {groups.filter(([, r]) => r.length).map(([t, r]) => <section key={t}><h3>{t}</h3>{r.map((c) => <Row key={c.id} c={c} on={c.id === plan?.id} pick={() => setSel(c.id)} />)}</section>)}
          {!list.length && <p className="mut">{tab === "waiting" ? "All decided. Nova adds a new idea when it finds a good signal." : tab === "placed" ? "Ideas you approve show up here." : "Ideas you skip show up here."}</p>}</div>
          <Checkup d={d} n={open.filter((c) => c.nova.verdict === "do").length} />
        </nav>
        {plan ? <Idea key={plan.id} c={plan} d={d} go={go} pos={pos.data?.find((x) => x.symbol === plan.symbol && x.account_id === d.account?.id)} err={err} busy={busy} approve={approve} skip={skip} restore={restore} top={top}
          next={() => { setTab("waiting"); setSel(next?.id ?? null); }} nextT={next ? "Next idea" : "All ideas"}
          ask={() => ask(`Explain the idea to ${plan.side} ${plan.symbol}. Why now, and what could go wrong?`)} /> : <p className="mut framewait" style={{ position: "static", flex: 1 }}>Nothing to show here yet.</p>}
      </div>
      {confirm && draft && plan && <Confirm c={plan} account={d.account?.label ?? "paper"} cancel={() => setConfirm(false)} place={place} />}
      {party && <Papers />}
    </>);
}

/** What the whole portfolio looks like once the suggestions are done. */
function Checkup({ d, n }: { d: Plans; n: number }) {
  const b = d.before, a = d.after, rows: [string, number, number][] = [["Cash", b.cash, a.cash]];
  if (b.position && a.position) rows.push(["Biggest stock", b.position.pct, a.position.pct]);
  if (b.sector && a.sector) rows.push([b.sector.name === "Tech" ? "Technology" : b.sector.name, b.sector.pct, a.sector.pct]);
  return <section className="iafter"><h3>{n > 1 ? `If you approve all ${n}` : n ? "If you approve it" : "Your portfolio now"}</h3><dl>{rows.map(([t, x, y]) => <div key={t}><dt>{t}</dt><dd>{x.toFixed(1) !== y.toFixed(1) ? `${p1(x)} → ${p1(y)}` : p1(y)}</dd></div>)}</dl>
    {d.over_limit.length > 0 && <p className="mut">{d.over_limit.length} over your {d.position_limit}% limit now{d.over_after ? `, ${d.over_after} after. We go step by step.` : ", none after."}</p>}</section>;
}

function Row({ c, on, pick }: { c: Plan; on: boolean; pick: () => void }) {
  const n = c.nova, s = c.status, state = s === "skipped" ? "Skipped" : s !== "new" ? "Approved" : n.verdict === "skip" ? "Nova says skip" : n.wait ? "After the sales" : "Nova agrees";
  return <button className={on ? "on" : ""} aria-current={on || undefined} onClick={pick}><Tile symbol={c.symbol} size={32} /><span><b>{ideaTitle(c)}</b><small>{n.strategy.id === "limit" ? `Your ${/\d+%/.exec(n.strategy.rule)?.[0] ?? ""} limit`.replace("  ", " ") : n.strategy.name}</small></span>
    <span className="r"><b>{signed(n.cash_change)}</b><small className={s === "new" && n.verdict === "do" && !n.wait ? "up" : ""}>{state}</small></span></button>;
}

/** Its share of your money over the last year, and where the sale would bring it. */
function Share({ c, d }: { c: Plan; d: Plans }) {
  const all = useMemo(() => sampleBars(c.symbol, c.entry), [c.symbol, c.entry]), [w0, w1] = c.nova.impact.position, last = all[all.length - 1].close, h = all.filter((_, i) => (all.length - 1 - i) % 5 === 0).map((b) => (b.close / last) * w0);
  const done = c.status !== "new" && c.status !== "skipped", lo = Math.min(...h, w1, d.position_limit) * 0.8, hi = Math.max(...h) * 1.06, y = (v: number) => 8 + ((hi - v) / (hi - lo)) * 112, pts = h.map((v, i) => `${((i * 218) / (h.length - 1)).toFixed(1)} ${y(v).toFixed(1)}`).join("L");
  return <svg className="ishare" viewBox="0 0 320 146" fill="none" role="img" aria-label={`${p1(w0)} of your money now${done ? "" : `, ${p1(w1)} after the sale`}. Your limit is ${d.position_limit}%.`}>
    <path d={`M${pts}L218 128L0 128Z`} fill="var(--bar)" fillOpacity=".12" /><path d={`M${pts}`} stroke="var(--bar)" strokeWidth="2" strokeLinejoin="round" /><path d={`M0 ${y(d.position_limit)}H320`} stroke="var(--mut)" strokeDasharray="4 4" />
    <text x="0" y={Math.min(143, y(d.position_limit) + 15)} fontSize="11.5" fill="var(--mut)">Your {d.position_limit}% limit</text><circle cx="218" cy={y(w0)} r="4" fill="var(--bar)" /><text x="228" y={y(w0) - 6} fontSize="12.5" fontWeight="650" fill="var(--ink)">{p1(w0)} now</text>
    {!done && <><path d={`M218 ${y(w0)}C246 ${y(w0)} 246 ${y(w1)} 272 ${y(w1)}`} stroke="var(--up)" strokeWidth="2" strokeLinecap="round" strokeDasharray="1 5" /><circle cx="272" cy={y(w1)} r="4" fill="var(--up)" /><text x="318" y={Math.min(143, y(w1) + 17)} textAnchor="end" fontSize="12.5" fontWeight="650" fill="var(--up)">{p1(w1)} after</text></>}</svg>;
}

type IdeaProps = { c: Plan; d: Plans; go: Go; pos?: Position; ask: () => void; err: string | null; busy: boolean; approve: () => void; skip: () => void; restore: () => void; next: () => void; nextT: string; top: React.RefObject<HTMLDivElement | null> };
function Idea({ c, d, go, pos, ask, err, busy, approve, skip, restore, next, nextT, top }: IdeaProps) {
  const n = c.nova, s = n.strategy, yes = n.verdict === "do", open = c.status === "new", skipped = c.status === "skipped", settled = !open && !skipped, buy = c.side === "buy", no = blocked(c), name = coName(c.symbol);
  const base = debate(c, d), [mT, mX] = mind(c, d), held = pos?.qty ?? 0, after = settled ? held : Math.max(0, buy ? held + c.qty : held - c.qty), gain = pos ? (c.entry - pos.avg_cost) * Math.min(c.qty, held) : 0;
  const [span, setSpan] = useState<Span>("6M"), [tf, setTf] = useState("1D"), hist = useMarket<Bars>(`yahoo/chart?symbol=${encodeURIComponent(c.symbol)}&tf=1D`), bars = hist.data?.bars ?? null, [spy, setSpy] = useState<Bars | null>(null);
  useEffect(() => { let on = true; market<Bars>("yahoo/chart?symbol=SPY&tf=1D").then((x) => on && setSpy(x), () => {}); return () => { on = false; }; }, []);
  // The chart analyst reads the live chart as soon as it is here. Until then it shows its sample note.
  const seen = bars ? read(bars, (x) => usd(x, 2)) : null, rising = seen?.title.startsWith("Rising"), falls = seen?.title.startsWith("Still falling"), says = seen && { who: "Chart" as Who, t: `${seen.points[0].t}. ${seen.points[seen.points.length - 1].t}.` };
  const good = buy ? rising : falls, bad = buy ? falls : rising;
  const v = views(c, d).map((x): View => (x.who === "Chart" && seen ? { who: "Chart", v: good ? 1 : bad ? -1 : 0, h: seen.title, p: seen.points.slice(0, 2).map((q) => q.t).join(". ") + ".", from: "From: the live chart" } : x));
  const t = says ? { ...base, pro: [...base.pro.filter((x) => x.who !== "Chart"), ...(good ? [says] : [])], con: [...base.con.filter((x) => x.who !== "Chart"), ...(bad ? [says] : [])] } : base;
  const live = bars?.[bars.length - 1]?.close, far = live != null && Math.abs(c.entry / live - 1) > 0.03;
  const levels: Level[] = buy && live != null && !far ? [...(c.target ? [{ price: c.target, label: "Take profit", tone: "up" as const }] : []), { price: c.entry, label: "Buy", tone: "ink" as const }, ...(c.stop ? [{ price: c.stop, label: "Get out", tone: "down" as const }] : [])] : [];
  const arrow = ([a, b]: number[]) => (a.toFixed(1) !== b.toFixed(1) ? `${p1(a)} → ${p1(b)}` : p1(b)), sector = n.sector === "Tech" ? "Technology" : n.sector;
  const stats: [string, string, string, string?][] = [buy ? ["You pay", usd(-n.cash_change || c.qty * c.entry), "Before fees"] : [settled ? "Cash you got" : "Cash you get", `+${usd(n.cash_change)}`, "Before fees", "up"],
    buy ? ["If it works", n.reward != null ? `+${usd(n.reward)}` : "No target", n.risk != null ? `If it fails −${usd(n.risk)}` : "No exit set"] : c.side === "trim" ? ["You keep", shares(after), usd(after * c.entry)] : [gain >= 0 ? "Profit you lock in" : "Loss you take", signed(gain), `Paid ${usd(pos?.avg_cost ?? c.entry, 2)} each`, gain >= 0 ? "up" : "down"],
    ["Share of your money", arrow(n.impact.position), `Your limit is ${d.position_limit}%`], ...(n.impact.sector && n.sector !== "ETF" ? [[sector!, arrow(n.impact.sector), `Your limit is ${d.sector_limit}%`] as [string, string, string]] : []), ["Team vote", `${v.filter((x) => x.v > 0).length} of ${v.length}`, `For the ${c.side}`]];
  const foot = settled ? "Approved. The order went to your paper account." : skipped ? "Skipped. Nothing was sent." : n.wait ? "Approve the sales first. They make room for this one." : no ? "One of your safety limits stops this one." : "You get one last confirm before anything is sent.";
  const acts = open ? <><button className="btn" onClick={skip} disabled={busy}>Skip</button><button className={"btn" + (yes && !no ? " primary" : "")} onClick={approve} disabled={busy || !d.account || no}>{busy ? "Checking…" : n.wait ? "Sales first" : no ? "Blocked" : yes ? "Approve" : "Approve anyway"}</button></>
    : <>{skipped && <button className="btn" onClick={restore} disabled={busy}>Undo</button>}<button className="btn primary" onClick={next}>{nextT}</button></>;
  const a50 = bars && avg(bars, 50), a200 = bars && avg(bars, 200), year = bars && Math.max(...bars.slice(-252).map((b) => b.high)), r14 = bars && rsi(bars), sw = bars && swing(bars), bt = bars && spy ? beta(bars, spy.bars) : null;
  const nums: [string, number | null][] = bars && live != null ? [["Last month", change(bars, 21)], ["Last 3 months", change(bars, 63)], ["Against its 50-day average", a50 ? live / a50 - 1 : null], ["Against its 200-day average", a200 ? live / a200 - 1 : null], ["From its year high", year ? live / year - 1 : null]] : [];
  return (
    <>
      <div className="imid" ref={top}>
        <header className="cohead"><Tile symbol={c.symbol} size={38} /><div className="nm"><h1>{ideaTitle(c)}</h1><span className="mut">{buy ? "Buy" : "Sell"} {c.side === "trim" && !settled ? `${c.qty} of your ${held} shares` : shares(c.qty)} at about {usd(c.entry, 2)}</span></div><span className="sp" /><button className="btn" onClick={ask}>Ask Nova</button>{acts}</header>
        {(err || no || n.wait || !open) && <p className={"inote" + (err ? " bad" : "")} role={err ? "alert" : undefined}>{err ?? foot}</p>}
        <Stats rows={stats} />
        <div className="cotool"><Seg items={(["1M", "3M", "6M", "1Y"] as Span[]).map((x) => [x, x])} value={span} onChange={setSpan} /><Select small label="Candle size" value={tf} onChange={setTf} options={[{ value: "1D", label: "1D", note: "One candle a day" }, { value: "1W", label: "1W", note: "One candle a week" }]} /><span className="lg"><i style={{ background: "var(--amber)" }} />{tf === "1D" ? "50-day" : "10-week"} average</span><span className="sp" /><button className="btn ic" onClick={() => go("chart", { symbol: c.symbol })}>Open chart<Ic n="open" s={15} /></button></div>
        <div className="cochart">{bars ? <LiveChart bars={bars} span={span} weekly={tf === "1W"} theme={document.documentElement.dataset.theme ?? "light"} levels={levels} label={`${name} live prices, ${span}`} /> : <p className="mut framewait">{hist.error ? <>The live chart did not load.&nbsp;<button className="btn" onClick={hist.reload}>Try again</button></> : "Loading the live chart…"}</p>}</div>
        {far && <p className="inote">The chart is live. This sample idea was made at {usd(c.entry, 2)}, and {name} is at {usd(live!, 2)} now.</p>}
        <table className="t iteam"><thead><tr><th>My team argued about it</th><th>What they found</th><th>Proof</th><th className="r">Vote</th></tr></thead>
          <tbody>{v.map((k) => <tr key={k.who}><td><span className="row"><Icon d={ICON[k.who]} s={16} /><b>{k.who}</b></span></td><td>{k.h}</td><td className="mut">{k.p}<small>{k.from}</small></td><td className="r"><span className={"pill " + (k.v > 0 ? "up" : k.v < 0 ? "warn" : "")}>{k.v > 0 ? "For" : k.v < 0 ? "Against" : "Neutral"}</span></td></tr>)}</tbody></table>
        <section className="iargue"><div><h3>{t.sides[0]}</h3><ul>{t.pro.map((x) => <li key={x.t}><b>{x.who}</b> {x.t}</li>)}</ul></div><div><h3>{t.sides[1]}</h3><ul>{t.con.map((x) => <li key={x.t}><b>{x.who}</b> {x.t}</li>)}</ul></div><div><h3>{t.win}</h3><p>{t.because}</p></div></section>
        <section className="ifit"><h3>Before and after</h3><div><Meter t={name} v={n.impact.position} limit={d.position_limit} />{n.impact.sector && n.sector !== "ETF" && <Meter t={sector!} v={n.impact.sector} limit={d.sector_limit} />}<Meter t="Cash" v={n.impact.cash} /></div></section>
      </div>
      <aside className="coside">
        {c.side === "trim" ? <section><h3>Its share of your money</h3><p className="mut">Last 12 months, sample prices</p><Share c={c} d={d} /></section>
          : buy ? <section><h3>The plan</h3><dl>{c.target != null && <div><dt>Take profit at</dt><dd className="up">{usd(c.target, 2)}</dd></div>}<div><dt>Buy at about</dt><dd>{usd(c.entry, 2)}</dd></div>{c.stop > 0 && <div><dt>Get out at</dt><dd className="down">{usd(c.stop, 2)}</dd></div>}{n.risk && n.reward ? <div><dt>For each $1 at risk</dt><dd>{usd(n.reward / n.risk, 2)}</dd></div> : null}</dl></section>
            : <section><h3>The plan</h3><dl><div><dt>You paid</dt><dd>{usd(pos?.avg_cost ?? c.entry, 2)}</dd></div><div><dt>Sell at about</dt><dd>{usd(c.entry, 2)}</dd></div><div><dt>Shares left</dt><dd>{after}</dd></div></dl></section>}
        <section><h3>The numbers on {name}</h3><dl>{nums.map(([a, x]) => <div key={a}><dt>{a}</dt><dd className={x == null ? "" : x >= 0 ? "up" : "down"}>{x == null ? "—" : pct(x)}</dd></div>)}{bars && <><div><dt>RSI, 14 days</dt><dd>{r14 == null ? "—" : Math.round(r14)}</dd></div><div><dt>Yearly swing</dt><dd>{sw == null ? "—" : pct(sw, 0, false)}</dd></div><div><dt>Moves with the market</dt><dd>{bt == null ? "—" : `${bt.toFixed(1)}×`}</dd></div></>}</dl>{!bars && <p className="mut">{hist.error ? "No live prices right now." : "Loading…"}</p>}</section>
        <section><h3>If {name} falls 10%</h3><dl>{held > 0 && <div><dt>With {shares(held)}</dt><dd className="down">{signed(-held * c.entry * 0.1)}</dd></div>}{after !== held && <div><dt>With {shares(after)}</dt><dd className={after ? "down" : ""}>{after ? signed(-after * c.entry * 0.1) : "$0"}</dd></div>}</dl></section>
        <section><h3>{s.id === "limit" ? "The rule behind it" : s.name}</h3><p>{s.rule || c.reasons.join(" ")}</p>{(s.id === "limit" || record(c)) && <p className="mut">{s.id === "limit" ? "You set this rule in your safety limits." : record(c)}</p>}<h3 style={{ marginTop: 14 }}>{mT}</h3><p>{mX}</p></section>
        <section><div className="csay"><Comet size={48} /><div><h3 style={{ fontSize: 13.5 }}>{n.title}</h3><p className="mut">{n.why}</p></div></div></section>
      </aside>
    </>);
}

function Meter({ t, v, limit }: { t: string; v: [number, number]; limit?: number }) {
  const max = Math.max(v[0], v[1], limit ?? 0, 1) * 1.25, w = (x: number) => `${Math.min(100, (Math.max(0, x) / max) * 100)}%`;
  return <div className="fit"><div><span>{t}{limit != null && <span className="mut"> · Limit {limit}%</span>}</span><span>{v[0].toFixed(1) !== v[1].toFixed(1) && <span className="mut">{p1(v[0])} → </span>}<b>{p1(v[1])}</b></span></div>
    <div className="track"><i style={{ width: w(v[0]) }} /><i style={{ width: w(v[1]) }} />{limit != null && <u style={{ left: w(limit) }} />}</div></div>;
}

/** The steps behind every set of ideas. Steps that still run on sample data say so. */
function Work({ d, open, holdings, see }: { d: Plans; open: number; holdings: number; see: () => void }) {
  const big = d.over_limit[0], fit = d.plans.filter((c) => c.status === "new" && (!failed(c) || c.nova.wait)).length;
  const jobs: [string, string, string, string][] = [
    ["Read the market", "Sample", "Sample prices for now. This step needs a price source.", "M3 17l6-6 4 4 8-8M15 7h6v6"],
    ["Check your holdings", "Done", `All ${holdings} checked. ${big ? `${coName(big.symbol)} is ${p1(big.pct)}, over your ${d.position_limit}% limit.` : "Every one is inside your limit."}`, "M4 20h16M6 20V10M10 20V5M14 20v-8M18 20v-5"],
    ["Research the ideas", "Sample", "Sample notes for now. This step needs a news source.", "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-4-4"],
    ["Check your limits", "Done", open ? `${fit} of ${open} waiting idea${open > 1 ? "s" : ""} fit your stock, sector and stop loss limits.` : "Nothing is waiting to be checked.", ICON.Risk],
    ["Write it up", "Done", "Each idea comes with its reasons and its numbers.", ICON.News],
    ["You decide", open ? "Your turn" : "Done", open ? "Approve or skip each idea. Nova never trades on its own." : "All decided. Nothing is waiting for you.", "M5 12l5 5L20 7"]];
  return (
    <><div className="tabbar"><h1>How Nova found these</h1><span className="sp" /><span className="pill warn">Sample data</span><button className="btn" onClick={see}>Back to ideas</button></div><div className="page">
      <div className="iwork">
        <div className="l"><section className="v2card nv"><div className="thinkbox">{open ? "All done! I need you for the last step." : "All done! Nothing is waiting for you."}</div><Comet size={150} /><small>{open ? "Now: your turn" : "Now: resting"}</small><b>{open ? "Your ideas are ready" : "You decided everything"}</b>
          <div className="pr"><span><span>The briefing</span><b>{open ? 5 : 6} of 6 jobs done</b></span><div><i style={{ width: open ? "84%" : "100%" }} /></div></div></section>
          <section className="v2card ihero"><small>Right now</small><b>{open} idea{open === 1 ? "" : "s"} to decide</b><small>Nothing is bought or sold until you say yes.</small><div className="acts"><button className="okb" onClick={see}>See your ideas</button></div></section></div>
        <section className="v2card"><div className="row"><h2>The jobs</h2><span className="mut" style={{ marginLeft: "auto" }}>same steps every time</span></div>
          <ol>{jobs.map(([t, s, x, i], k) => <li key={t} className={s === "Your turn" ? "turn" : ""}><i className={s === "Done" ? "up" : ""}><Icon d={i} s={19} /></i><div><b>{t}</b><span className={"pill " + (s === "Done" ? "up" : "warn")}>{s}</span><p>{x}</p></div>{k === 5 && open > 0 && <button className="btn primary gl" onClick={see}>See your ideas</button>}</li>)}</ol></section>
      </div></div></>);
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
