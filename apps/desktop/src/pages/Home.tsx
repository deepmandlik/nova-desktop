import { useState } from "react";
import { api, Call, cleanErr, Limits, NavRow, pct, Position, Summary, usd, useData } from "../api";
import { GoalPicker, useGoal } from "../components/Goal";
import { Page } from "../components/Sidebar";
import { Stand } from "../components/Nova";
import { coName, EVENTS, inDays, oneCompany } from "../companies";
import { Header, Loading, Tile } from "../components/ui";

const H = [0, 1, 2, 3, 4, 5].map((i) => `var(--h${i})`);
const ALLOC = ["var(--c1)", "var(--c2)", "var(--c3)", "var(--c8)", "var(--c4)", "var(--c5)"];

export function Home({ go, name }: { go: (p: Page) => void; name?: string }) {
  const s = useData<Summary>("/v1/summary");
  const nav = useData<NavRow[]>("/v1/nav");
  const calls = useData<Call[]>("/v1/calls?status=new");
  const pos = useData<Position[]>("/v1/positions");
  const lim = useData<Limits>("/v1/limits");
  const [goal, setGoal] = useGoal();
  const [edit, setEdit] = useState(false);
  const [pick, setPick] = useState<number | null>(null);
  const [goalErr, setGoalErr] = useState<string | null>(null);
  const saveGoal = async () => { try { await api.put("/v1/settings/goal", { value: pick }); setGoal(pick); setEdit(false); setGoalErr(null); } catch (e) { setGoalErr(cleanErr(e)); } };
  const now = new Date();
  const hour = now.getHours();
  const greet = (hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening") + (name ? `, ${name.split(" ")[0]}` : "");
  if (!s.data) return <><Header title={greet} /><Loading /></>;
  const d = s.data;
  const n = nav.data ?? [];
  const rets = n.slice(-106).map((r, i, a) => (i ? r.nav_per_unit / a[i - 1].nav_per_unit - 1 : 0)).slice(1);
  const heat = rets.map((r) => (Math.abs(r) < 0.0005 ? H[0] : r < 0 ? H[r < -0.01 ? 2 : 1] : H[r > 0.01 ? 5 : r > 0.004 ? 4 : 3]));
  const q = rets.slice(-63);
  let streak = 0; for (let i = rets.length - 1; i >= 0 && rets[i] > 0; i--) streak++;
  const spark = n.slice(-30).map((r) => r.value);
  const lo = Math.min(...spark), hi = Math.max(...spark);
  const line = spark.map((v, i) => `${i ? "L" : "M"}${(i * 130 / Math.max(spark.length - 1, 1)).toFixed(1)} ${(60 - ((v - lo) / (hi - lo || 1)) * 50).toFixed(1)}`).join(" ");
  const done = goal ? Math.min(d.total / goal, 1) : 0;
  const bySym = Object.values((pos.data ?? []).reduce<Record<string, Position>>((a, x) => ({ ...a, [x.symbol]: a[x.symbol] ? { ...a[x.symbol], value: a[x.symbol].value + x.value, pnl: a[x.symbol].pnl + x.pnl } : x }), {}));
  const moved = [...bySym].sort((a, b) => b.pnl - a.pnl);
  const movers = moved.length > 4 ? [...moved.slice(0, 3), moved[moved.length - 1]] : moved;
  const mmax = Math.max(1, ...movers.map((x) => Math.abs(x.pnl)));
  const sectors = Object.entries((pos.data ?? []).reduce<Record<string, number>>((a, x) => (x.sector && x.sector !== "ETF" ? { ...a, [x.sector]: (a[x.sector] ?? 0) + x.value } : a), {})).sort((a, b) => b[1] - a[1]);
  const events = EVENTS.filter((e) => !e.s || bySym.some((x) => x.symbol === e.s)).slice(0, 4);
  const below = d.now_dd * 100;
  const big = bySym.filter((x) => oneCompany(x.symbol, x.sector)).sort((a, b) => b.value - a.value)[0];
  const over = lim.data ? bySym.filter((x) => oneCompany(x.symbol, x.sector) && (x.value / d.total) * 100 > lim.data!.position_pct).length : 0;
  const overS = lim.data ? sectors.filter(([, v]) => (v / d.total) * 100 > lim.data!.sector_pct).length : 0;
  const overText = [over && `${over} stock${over > 1 ? "s" : ""}`, overS && `${overS} sector${overS > 1 ? "s" : ""}`].filter(Boolean).join(" and ");
  const safety: [string, string, number, number][] = lim.data && big ? [
    [`Biggest stock, ${big.symbol}`, `${((big.value / d.total) * 100).toFixed(1)}% of ${lim.data.position_pct}%`, (big.value / d.total) * 100, lim.data.position_pct],
    ...(sectors[0] ? [[`Biggest sector, ${sectors[0][0]}`, `${((sectors[0][1] / d.total) * 100).toFixed(1)}% of ${lim.data.sector_pct}%`, (sectors[0][1] / d.total) * 100, lim.data.sector_pct] as [string, string, number, number]] : []),
    ["Below your peak", `${below.toFixed(1)}% of ${lim.data.dd_halt_pct}%`, below, lim.data.dd_halt_pct]] : [];
  const byGroup = (pos.data ?? []).reduce<Record<string, number>>((a, x) => {
    const g = x.account_id.includes("nisa") ? "Japan (NISA)" : ["VOO", "QQQ", "SPY", "TQQQ", "VTI"].includes(x.symbol) ? "ETFs" : "US stocks";
    return { ...a, [g]: (a[g] ?? 0) + x.value };
  }, {});
  const alloc = [...Object.entries(byGroup).sort((a, b) => b[1] - a[1]), ["Cash", d.cash] as [string, number]];
  const c = calls.data ?? [];
  return (
    <>
      <Header title={greet}><span className="pill warn">Sample data</span><button className="btn primary" onClick={() => go("talk")}>Ask Nova</button></Header>
      {!!goal && !edit && <Stand act="stroll" size={76} x={57} dx={176} drop={27} say={done >= 1 ? "You made it!" : done >= 0.5 ? "Over halfway there!" : "One step at a time!"} />}
      <div className="page">
        <p className="mut" style={{ margin: "-6px 0 0" }}>{now.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "short" })} · paper trading</p>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 20, minHeight: 282 }}>
          <section className="v2card">
            <span className="v2lbl">Green-day streak</span>
            <span className="v2big">{streak} day{streak === 1 ? "" : "s"}</span>
            <span className="mut" style={{ fontSize: 12.5 }}>{q.filter((r) => r > 0).length} of {q.length} sessions green this quarter</span>
            <div className="heat" role="img" aria-label="Daily profit and loss, last 105 sessions" style={{ marginTop: "auto" }}>{heat.map((bg, i) => <i key={i} style={{ background: bg }} />)}</div>
          </section>
          <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
            <section className="v2card" style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 12 }}>
              <div style={{ flex: 1 }}><span className="v2lbl">Book value</span><div className="v2big">{usd(d.total)}</div>
                <span className={d.day_pct >= 0 ? "up" : "down"} style={{ fontSize: 13 }}>{pct(d.day_pct, 2)} today · {usd(d.day_abs)}</span></div>
              <svg width="130" height="64" aria-hidden="true"><path d={line + " L130 64 L0 64 Z"} fill="var(--accent-soft)" /><path d={line} fill="none" stroke="var(--accent)" strokeWidth="2" /></svg>
            </section>
            <section className="v2card" style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 14 }}>
              <div style={{ flex: 1 }}><span className="v2lbl">Waiting for you</span><div className="v2big">{c.length}</div><span className="mut" style={{ fontSize: 13 }}>{c.length === 1 ? "idea" : "ideas"} to review</span></div>
              <button className="btn primary gl" onClick={() => go("orders")}>Review</button>
            </section>
          </div>
          <section className="v2card" style={{ background: "var(--hero)", color: "var(--hero-ink)", border: 0, position: "relative" }}>
            <div className="row"><span style={{ flex: 1, fontSize: 13, color: "var(--hero-mut)" }}>Long-term goal</span>{goal && <button className="linkbtn" style={{ color: "var(--hero-mut)" }} onClick={() => { setPick(goal); setEdit(!edit); }}>{edit ? "Close" : "Change"}</button>}</div>
            {goal === undefined ? null : !goal || edit ? <div className="goalset"><b>{goal ? "Change your goal" : "What are you saving towards?"}</b><p>Scroll to pick what you want your portfolio to be worth one day.</p><div className="row"><GoalPicker value={pick} onChange={setPick} /><button className="btn" onClick={saveGoal} disabled={!goal && !pick}>Save</button></div>{goalErr && <p role="alert">{goalErr}</p>}</div> : <>
            <span style={{ fontSize: 20, fontWeight: 650 }}>{done >= 1 ? "You made it" : done >= 0.75 ? "Nearly there" : "Building"}</span>
            <svg viewBox="0 0 200 110" style={{ width: "100%", maxWidth: 240, margin: "12px auto 0", overflow: "visible" }} role="img" aria-label={`${Math.round(done * 100)} percent of the goal reached`}>
              <path d="M15 100 A85 85 0 0 1 185 100" fill="none" stroke="var(--hero-track)" strokeWidth="14" strokeLinecap="round" />
              <path className="goal" d="M15 100 A85 85 0 0 1 185 100" fill="none" stroke="var(--hero-arc)" strokeWidth="14" strokeLinecap="round" strokeDasharray={`${267 * done} 400`} />
              <circle className="goaltip" cx={100 - 85 * Math.cos(Math.PI * done)} cy={100 - 85 * Math.sin(Math.PI * done)} r="5" fill="#fff" />
              <text x="100" y="92" textAnchor="middle" fontSize="30" fontWeight="700" fill="currentColor">{Math.round(done * 100)}%</text>
            </svg>
            <span style={{ fontSize: 13, color: "var(--hero-mut)", textAlign: "center" }}>of your {usd(goal)} goal · {usd(Math.max(goal - d.total, 0))} to go</span></>}
          </section>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr", gap: 20 }}>
          <section className="v2card" style={{ padding: "22px 26px" }}>
            <div className="row" style={{ gap: 18, alignItems: "flex-start" }}>
              <div style={{ flex: 1 }}><div className="row"><h2 style={{ margin: 0, flex: 1 }}>Tonight's briefing</h2><span className="mut" style={{ fontSize: 12 }}>Written by Nova</span></div>
                <p style={{ lineHeight: 1.6, margin: "8px 0 10px" }}>Your book is {d.day_pct >= 0 ? "up" : "down"} {pct(Math.abs(d.day_pct), 2, false)} today, {d.twr >= d.bench_twr ? "ahead of" : "behind"} {d.bench} since start. {c.length ? `${c.length} idea${c.length > 1 ? "s are" : " is"} waiting for you.` : "No new ideas tonight."}</p></div></div>
            {c.slice(0, 3).map((x) => (
              <div key={x.id} className="callrow">
                <span className={"pill " + (x.side === "buy" ? "up" : x.side === "sell" ? "down" : "warn")} style={{ minWidth: 46, textAlign: "center" }}>{x.side.toUpperCase()}</span>
                <Tile symbol={x.symbol} size={26} /><b style={{ width: 50 }}>{x.symbol}</b>
                <span className="mut" style={{ flex: 1, fontSize: 13, overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis" }}>{x.reasons[0]}</span>
                <button className="linkbtn" onClick={() => go("orders")}>Review</button>
              </div>))}
          </section>
          <section className="v2card" style={{ padding: "24px 26px" }}>
            <div className="row"><h2 style={{ margin: 0, flex: 1 }}>Allocation</h2><span className="mut" style={{ fontSize: 12 }}>{d.positions} positions</span></div>
            <div className="allocbar">{alloc.map(([k, v], i) => <span key={k} style={{ width: `${(v / d.total) * 100}%`, background: k === "Cash" ? "var(--c8)" : ALLOC[i % ALLOC.length] }} />)}</div>
            {alloc.map(([k, v], i) => <div key={k} className="row" style={{ padding: "5px 0", fontSize: 13.5 }}><span style={{ width: 10, height: 10, borderRadius: 3, background: k === "Cash" ? "var(--c8)" : ALLOC[i % ALLOC.length] }} /><span style={{ flex: 1 }}>{k}</span><b>{Math.round((v / d.total) * 100)}%</b></div>)}
            <div className="topsec"><small>Biggest sectors</small>{sectors.slice(0, 3).map(([k, v]) => <div key={k} className="row"><span style={{ flex: 1 }}>{k}</span><b>{Math.round((v / d.total) * 100)}%</b></div>)}</div>
          </section>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 20 }}>
          <section className="v2card">
            <div className="row"><h2 style={{ margin: 0, flex: 1 }}>What moved your money</h2><button className="linkbtn" onClick={() => go("portfolio")}>All</button></div>
            <span className="mut" style={{ fontSize: 12.5, margin: "2px 0 8px" }}>Gain or loss since you bought</span>
            {movers.map((x) => <div key={x.symbol} className="mover"><Tile symbol={x.symbol} size={26} /><b title={coName(x.symbol)}>{x.symbol}</b><span className="bar"><i style={{ width: `${(Math.abs(x.pnl) / mmax) * 100}%`, background: x.pnl >= 0 ? "var(--bar)" : "var(--down)" }} /></span><span className={x.pnl >= 0 ? "up" : "down"}>{x.pnl > 0 ? "+" : ""}{usd(x.pnl)}</span></div>)}
          </section>
          <section className="v2card">
            <div className="row"><h2 style={{ margin: 0, flex: 1 }}>Coming up</h2><span className="pill warn">Sample</span></div>
            <span className="mut" style={{ fontSize: 12.5, margin: "2px 0 8px" }}>Dates that can move what you own</span>
            {events.map((e) => { const t = inDays(e.in); return <div key={e.t} className="event"><span className="day"><b>{t.getDate()}</b>{t.toLocaleDateString(undefined, { month: "short" })}</span><span><b>{e.t}</b><small>{e.note}</small></span></div>; })}
          </section>
          <section className="v2card">
            <h2 style={{ margin: 0 }}>Safety check</h2>
            <span className="mut" style={{ fontSize: 12.5, margin: "2px 0 8px" }}>{overText ? `${overText} ${over + overS > 1 ? "are" : "is"} over your limits` : "Everything is inside your limits"}</span>
            {safety.map(([t, v, x, max]) => <div key={t} className="safe"><div className="row"><span style={{ flex: 1 }}>{t}</span><b className={x > max ? "warn" : ""}>{v}</b></div><span className="bar"><i style={{ width: `${Math.min(100, (x / max) * 100)}%`, background: x > max ? "var(--warn)" : "var(--bar)" }} /></span></div>)}
            {over + overS > 0 && <button className="btn" style={{ marginTop: "auto", alignSelf: "flex-start" }} onClick={() => go("orders")}>See how to fix it</button>}
          </section>
        </div>
      </div>
    </>
  );
}
