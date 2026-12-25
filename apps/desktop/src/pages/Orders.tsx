import { useEffect, useRef, useState } from "react";
import { api, cleanErr, Order, Plan, Plans, Position, shares, usd, useData } from "../api";
import { coName } from "../companies";
import { IdeaPicture } from "../components/IdeaPicture";
import { Nova, Papers } from "../components/Nova";
import { Page } from "../components/Sidebar";
import { Header, Loading, Seg, Tile } from "../components/ui";
import { debate, ICON, ideaTitle, mind, record, tally, View, views, Who } from "../ideas";

type Tab = "waiting" | "placed" | "skipped";
const tabOf = (c: Plan): Tab => (c.status === "new" ? "waiting" : c.status === "skipped" ? "skipped" : "placed");
const p1 = (n: number) => `${n.toFixed(1)}%`;
const signed = (n: number) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${usd(Math.abs(n))}`;
const failed = (c: Plan) => c.nova.checks.some((x) => !x.ok);
const blocked = (c: Plan) => failed(c) || c.nova.cash_change === 0;
const Icon = ({ d, s = 18 }: { d: string; s?: number }) => <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>;
const Back = ({ label, onClick }: { label: string; onClick: () => void }) => <button className="iback" aria-label={label} title={label} onClick={onClick}><Icon d="M19 12H5M11 6l-6 6 6 6" /></button>;
const Dots = ({ v }: { v: View[] }) => <span className="vdots" aria-hidden="true">{v.map((x) => <i key={x.who} className={x.v > 0 ? "up" : x.v < 0 ? "no" : ""} />)}</span>;

/** Ideas: opens on what Nova did, then the list to decide on, and one page per idea. Approving always needs one more confirm. */
export function Orders({ go, onChange, start = "work" }: { go: (p: Page) => void; onChange: () => void; start?: "work" | "list" }) {
  const data = useData<Plans>("/v1/plans");
  const pos = useData<Position[]>("/v1/positions");
  const [view, setView] = useState<"work" | "list" | "idea">(start);
  const [tab, setTab] = useState<Tab>("waiting");
  const [sel, setSel] = useState<string | null>(null);
  const [draft, setDraft] = useState<Order | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [party, setParty] = useState(false);
  const top = useRef<HTMLDivElement>(null);
  const d = data.data;
  const plan = d?.plans.find((c) => c.id === sel);
  useEffect(() => { setDraft(null); setErr(null); top.current?.scrollTo(0, 0); }, [sel, view]);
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
  const of = (t: Tab) => d.plans.filter((c) => tabOf(c) === t);
  const open = of("waiting"), list = of(tab), doing = list.filter((c) => c.nova.verdict === "do"), other = list.filter((c) => c.nova.verdict === "skip");
  const pick = (c: Plan) => { setSel(c.id); setView("idea"); };
  const groups: [string, Plan[]][] = tab === "waiting" ? [["Do these, in this order", doing], ["Better to skip", other]] : [[tab === "placed" ? "Approved" : "Skipped", list]];

  if (view === "work") return <Work d={d} open={open.length} holdings={new Set((pos.data ?? []).map((x) => x.symbol)).size} see={() => setView("list")} />;
  if (view === "idea" && plan) {
    const next = open.find((c) => c.id !== plan.id);
    return (
      <>
        <div className="page" ref={top}>
          <Idea c={plan} d={d} pos={pos.data?.find((x) => x.symbol === plan.symbol && x.account_id === d.account?.id)} back={() => setView("list")} err={err} busy={busy} approve={approve} skip={skip} restore={restore}
            next={next ? () => pick(next) : () => { setView("list"); setTab("waiting"); }} nextT={next ? "Next idea" : "Back to all ideas"}
            ask={() => { sessionStorage.setItem("talk.ask", `Explain the idea to ${plan.side} ${plan.symbol}. Why now, and what could go wrong?`); go("talk"); }} />
        </div>
        {confirm && draft && <Confirm c={plan} account={d.account?.label ?? "paper"} cancel={() => setConfirm(false)} place={place} />}
        {party && <Papers />}
      </>);
  }
  return (
    <div className="page" ref={top}>
      <div className="ihead"><Back label="What Nova did" onClick={() => setView("work")} /><div><h1>You decide</h1><p>Pick an idea to see why. Then approve it or skip it.</p></div><span className="pill warn">Sample data</span>
        <Seg items={[["waiting", `Waiting${open.length ? ` · ${open.length}` : ""}`], ["placed", `Approved${of("placed").length ? ` · ${of("placed").length}` : ""}`], ["skipped", `Skipped${of("skipped").length ? ` · ${of("skipped").length}` : ""}`]]} value={tab} onChange={setTab} /></div>
      <Checkup d={d} doing={open.filter((c) => c.nova.verdict === "do")} />
      <section className="v2card ilist" aria-label="Ideas">
        {groups.filter(([, r]) => r.length).map(([t, r]) => <div key={t}><h3>{t}</h3>{r.map((c) => <Row key={c.id} c={c} d={d} pick={() => pick(c)} />)}</div>)}
        {!list.length && <p className="mut">{tab === "waiting" ? "All decided. Nova will add a new idea when it finds a good signal." : tab === "placed" ? "Ideas you approve show up here." : "Ideas you skip show up here."}</p>}
      </section>
    </div>);
}

function Checkup({ d, doing }: { d: Plans; doing: Plan[] }) {
  const over = d.over_limit, b = d.before, a = d.after, names = over.slice(0, 3).map((x) => coName(x.symbol)), more = over.length - names.length;
  const list = more > 0 ? `${names.join(", ")} and ${more} more` : names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}` : names[0];
  const stats: [string, number, number, string][] = [];
  if (b.position && a.position) stats.push(["Biggest stock", b.position.pct, a.position.pct, `limit ${d.position_limit}%`]);
  if (b.sector && a.sector) stats.push([b.sector.name === "Tech" ? "Technology" : b.sector.name, b.sector.pct, a.sector.pct, `limit ${d.sector_limit}%`]);
  stats.push(["Cash", b.cash, a.cash, ""]);
  return (
    <section className="v2card icheck" aria-label="Portfolio check">
      <div className="inova" aria-hidden="true"><Nova act="point" size={66} /></div>
      <div className="tx"><b>{over.length ? "Your portfolio needs a rebalance" : "Your portfolio is in good shape"}</b>
        <p>{over.length ? `${list} ${over.length > 1 ? "are" : "is"} over your ${d.position_limit}% limit.` : "Every stock is inside your limit."}{doing.length ? ` The numbers on the right show what my ${doing.length === 1 ? "suggestion changes" : `${doing.length} suggestions change`}.${d.over_after ? ` ${d.over_after} would still be over, so we go step by step.` : ""}` : ""}</p></div>
      {stats.map(([t, x, y, l]) => <div key={t} className="st"><small>{t}</small><span>{x.toFixed(1) !== y.toFixed(1) && <span className="mut">{p1(x)} → </span>}<b>{p1(y)}</b></span>{l && <small>{l}</small>}</div>)}
    </section>);
}

function Row({ c, d, pick }: { c: Plan; d: Plans; pick: () => void }) {
  const n = c.nova, v = views(c, d), s = c.status;
  const state = s === "skipped" ? "Skipped" : s !== "new" ? "Approved" : n.verdict === "skip" ? "Nova says skip" : n.wait ? "After the sales above" : "Nova agrees";
  return (
    <button className="irow" onClick={pick}><Tile symbol={c.symbol} size={46} />
      <span className="tx"><b>{ideaTitle(c)}</b><small>{c.reasons[0]}</small></span>
      <span className="vote"><b className={s === "skipped" ? "mut" : s === "new" && (n.verdict === "skip" || n.wait) ? "warn" : "up"}>{state}</b><small><Dots v={v} />{tally(v)}</small></span>
      <span className="amt"><b>{signed(n.cash_change)}</b><small>{n.cash_change < 0 ? "cash out" : "cash in"}</small></span><Icon d="M9 6l6 6-6 6" /></button>);
}

type IdeaProps = { c: Plan; d: Plans; pos?: Position; back: () => void; ask: () => void; err: string | null; busy: boolean; approve: () => void; skip: () => void; restore: () => void; next: () => void; nextT: string };
function Idea({ c, d, pos, back, ask, err, busy, approve, skip, restore, next, nextT }: IdeaProps) {
  const n = c.nova, s = n.strategy, go = n.verdict === "do", open = c.status === "new", skipped = c.status === "skipped", settled = !open && !skipped;
  const v = views(c, d), t = debate(c, d), [mT, mX] = mind(c, d), buy = c.side === "buy", no = blocked(c);
  const big = c.side === "trim" ? `${coName(c.symbol)} grew past the limit you set` : c.reasons[0].replace(/\.$/, "");
  const cap = c.side === "trim" ? "Its share of your money over the last year, with the shares you hold now. Sample prices." : buy ? "Each candle is one day. The plan is on the right. Sample prices." : "Each candle is one trading day. Sample prices.";
  const held = pos?.qty ?? 0, gain = pos ? (c.entry - pos.avg_cost) * Math.min(c.qty, held) : 0;
  const facts: [string, string][] = buy ? [["If it works", n.reward != null ? `+${usd(n.reward)}` : "No target"], ["If it fails", n.risk != null ? `−${usd(n.risk)}` : "No exit set"]]
    : settled ? [["Cash you got", usd(n.cash_change)], ["Share of your money", p1(n.impact.position[0])]]
      : [["Cash you get", usd(n.cash_change)], c.side === "trim" ? ["Shares you keep", `${Math.max(0, held - c.qty)} of ${held}`] : [gain >= 0 ? "Profit you lock in" : "Loss you take", signed(gain)]];
  const sum = buy ? (n.risk && n.reward ? `You risk $1 to try to make ${usd(n.reward / n.risk, 2)}.` : "") : c.side === "trim" ? "You take some money off the table and keep the rest." : "This keeps to the plan you started with.";
  const foot = settled ? "Approved. The order went to your paper account." : skipped ? "Skipped. Nothing was sent." : n.wait ? "Approve the sales first. They make room for this one." : no ? "One of your safety limits stops this one." : "You get one last confirm before anything is sent.";
  const acts = open ? <><button className={"okb" + (go && !no ? " gl" : "") + (go ? "" : " ghost")} onClick={approve} disabled={busy || !d.account || no}>{busy ? "Checking…" : n.wait ? "Sales first" : no ? "Blocked" : go ? "Approve" : "Approve anyway"}</button><button className={go ? "ghost" : ""} onClick={skip} disabled={busy}>Skip</button></>
    : <>{skipped && <button className="ghost" onClick={restore} disabled={busy}>Undo</button>}<button className="okb" onClick={next}>{nextT}</button></>;
  const L = 34 + 14 * (go ? 1 : -1), R = 34 - 14 * (go ? 1 : -1), pan = (x: number, y: number) => `M${x - 27} ${y + 34}h54a27 17 0 0 1 -54 0z`, rope = (x: number, y: number) => `M${x - 24} ${y + 34}L${x} ${y - 10}L${x + 24} ${y + 34}`;
  const side = (r: { who: Who; t: string }[], cls: string) => <div className={"say " + cls}>{r.map((b) => <div key={b.t}><b><Icon d={ICON[b.who]} s={16} />{b.who} analyst</b><p>{b.t}</p></div>)}</div>;
  return (
    <>
      <div className="ihead"><Back label="Back to all ideas" onClick={back} /><Tile symbol={c.symbol} size={50} /><div><h1>{ideaTitle(c)}</h1><p>{buy ? "Buy" : "Sell"} {shares(c.qty)} at about {usd(c.entry, 2)} · {c.side === "trim" ? "Rebalance" : c.side === "sell" ? "Exit" : "New buy"}</p></div>
        <span className="pill warn">Sample data</span><button className="btn" onClick={ask}>Ask Nova</button></div>
      <div className="itop">
        <section className="v2card" aria-label="The picture"><h2>{big}</h2><span className="mut">{cap}</span><IdeaPicture c={c} d={d} pos={pos} title={big} /></section>
        <section className="v2card ihero" aria-label="Nova's decision">
          <div className="who"><Nova key={c.id + c.status} act={settled ? "party" : go ? "point" : "guard"} size={104} /><div><small>My decision</small><b>{n.title}</b></div></div>
          <div className="nums">{facts.map(([a, x]) => <div key={a}><small>{a}</small><b>{x}</b></div>)}</div>
          <p>{n.why}</p>{sum && <small>{sum}</small>}
          <div className="acts">{acts}</div><small className="ft" aria-live="polite">{foot}</small>{err && <div className="err" role="alert">{err}</div>}
        </section>
      </div>
      <section className="v2card ibox" aria-label="The debate"><h2>My team argued about it</h2><span className="mut">One side argues for the idea, the other against it. I listen, then decide.</span>
        <div className="debate">{side(t.pro, "pro")}
          <div className="weigh"><svg viewBox="0 0 200 118" fill="none" aria-hidden="true"><path d="M100 26V106M76 108h48" stroke="var(--mut)" strokeWidth="4" strokeLinecap="round" /><path d={`M30 ${L - 10}L170 ${R - 10}`} stroke="var(--ink)" strokeWidth="4" strokeLinecap="round" /><path d={rope(30, L) + rope(170, R)} stroke="var(--mut)" strokeWidth="1.5" /><path d={pan(30, L)} fill="var(--up)" /><path d={pan(170, R)} fill="var(--warn)" /><circle cx="100" cy="24" r="6" fill="var(--ink)" /></svg>
            <div className="ends"><span className="up">{t.sides[0]}</span><span className="warn">{t.sides[1]}</span></div><b>{t.win}</b><p>{t.because}</p></div>
          {side(t.con, "con")}</div></section>
      <section className="v2card ibox" aria-label="All five analysts"><div className="row"><h2>What each analyst found</h2><Dots v={v} /><span className="mut">{tally(v)}</span></div>
        <div className="team">{v.map((k) => <div key={k.who} className={k.v > 0 ? "up" : k.v < 0 ? "no" : ""}><i><Icon d={ICON[k.who]} /></i><b>{k.who}</b><span><b>{k.h}</b><small>{k.p}</small></span><small>{k.from}</small><em>{k.v > 0 ? "Agrees" : k.v < 0 ? "Against" : "Neutral"}</em></div>)}</div></section>
      <div className="itwo">
        <section className="v2card ibox"><span className="mut">{s.id === "limit" ? "The rule behind it" : "The strategy behind it"}</span><h2>{s.name}</h2><p>{s.rule || c.reasons.join(" ")}</p>
          {s.win != null && s.n && <div className="wins" role="img" aria-label={`${s.win}% of ${s.n} sample trades won`}>{Array.from({ length: s.n }, (_, i) => <i key={i} className={i < Math.round((s.win! / 100) * s.n!) ? "up" : ""} />)}</div>}
          <p className="mut">{s.id === "limit" ? "You set this rule in your safety limits." : record(c)}</p></section>
        <section className="v2card ibox"><h2>Does it fit your portfolio?</h2>
          <Meter t={coName(c.symbol)} v={n.impact.position} limit={d.position_limit} />{n.impact.sector && n.sector !== "ETF" && <Meter t={n.sector === "Tech" ? "Technology" : n.sector!} v={n.impact.sector} limit={d.sector_limit} />}<Meter t="Cash" v={n.impact.cash} /></section>
      </div>
      <section className="v2card ihero idec" aria-label="Decide"><div><small>{mT}</small><b>{mX}</b></div><div className="acts">{acts}</div></section>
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
    ["Write the briefing", "Done", "Your short read is on Home.", ICON.News],
    ["You decide", open ? "Your turn" : "Done", open ? "Approve or skip each idea. Nova never trades on its own." : "All decided. Nothing is waiting for you.", "M5 12l5 5L20 7"]];
  return (
    <div className="page"><div className="ihead"><div><h1>Nova at work</h1><p>Nova does every job for the briefing, in order. You see each step.</p></div><span className="pill warn">Sample data</span></div>
      <div className="iwork">
        <div className="l"><section className="v2card nv"><div className="thinkbox">{open ? "All done! I need you for the last step." : "All done! Nothing is waiting for you."}</div><Nova act={open ? "party" : "look"} size={170} /><small>{open ? "Now: your turn" : "Now: resting"}</small><b>{open ? "Your ideas are ready" : "You decided everything"}</b>
          <div className="pr"><span><span>The briefing</span><b>{open ? 5 : 6} of 6 jobs done</b></span><div><i style={{ width: open ? "84%" : "100%" }} /></div></div></section>
          <section className="v2card ihero"><small>Right now</small><b>{open} idea{open === 1 ? "" : "s"} to decide</b><small>Nothing is bought or sold until you say yes.</small><div className="acts"><button className="okb" onClick={see}>See your ideas</button></div></section></div>
        <section className="v2card"><div className="row"><h2>The jobs</h2><span className="mut" style={{ marginLeft: "auto" }}>same steps every time</span></div>
          <ol>{jobs.map(([t, s, x, i], k) => <li key={t} className={s === "Your turn" ? "turn" : ""}><i className={s === "Done" ? "up" : ""}><Icon d={i} s={19} /></i><div><b>{t}</b><span className={"pill " + (s === "Done" ? "up" : "warn")}>{s}</span><p>{x}</p></div>{k === 5 && open > 0 && <button className="btn primary gl" onClick={see}>See your ideas</button>}</li>)}</ol></section>
      </div></div>);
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
