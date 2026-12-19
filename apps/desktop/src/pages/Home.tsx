import { useEffect, useState } from "react";
import { api, Call, NavRow, pct, Position, Summary, usd, useData } from "../api";
import { Page } from "../components/Sidebar";
import { Header, Loading } from "../components/ui";

const HEAT_L = ["#EEF0F3", "#FAD2CF", "#F28B82", "#CEEAD6", "#81C995", "#34A853"];
const HEAT_D = ["#262626", "#4A2522", "#8C3B33", "#1E3B34", "#2F6B5E", "#6FD6C0"];
const ALLOC = ["var(--accent)", "#34A853", "#F9AB00", "#BDC1C6", "#7A4FD6", "#2A9DA8"];

export function Home({ go, name }: { go: (p: Page) => void; name?: string }) {
  const s = useData<Summary>("/v1/summary");
  const nav = useData<NavRow[]>("/v1/nav");
  const calls = useData<Call[]>("/v1/calls?status=new");
  const pos = useData<Position[]>("/v1/positions");
  const [goal, setGoal] = useState(50000);
  useEffect(() => { api.get<{ value: number | null }>("/v1/settings/goal").then((r) => r.value && setGoal(r.value)).catch(() => {}); }, []);
  const now = new Date();
  const hour = now.getHours();
  const greet = (hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening") + (name ? `, ${name.split(" ")[0]}` : "");
  if (!s.data) return <><Header title={greet} /><Loading /></>;
  const d = s.data;
  const dark = document.documentElement.dataset.theme === "dark";
  const H = dark ? HEAT_D : HEAT_L;
  const n = nav.data ?? [];
  const rets = n.slice(-106).map((r, i, a) => (i ? r.nav_per_unit / a[i - 1].nav_per_unit - 1 : 0)).slice(1);
  const heat = rets.map((r) => (Math.abs(r) < 0.0005 ? H[0] : r < 0 ? H[r < -0.01 ? 2 : 1] : H[r > 0.01 ? 5 : r > 0.004 ? 4 : 3]));
  const q = rets.slice(-63);
  let streak = 0; for (let i = rets.length - 1; i >= 0 && rets[i] > 0; i--) streak++;
  const spark = n.slice(-30).map((r) => r.value);
  const lo = Math.min(...spark), hi = Math.max(...spark);
  const line = spark.map((v, i) => `${i ? "L" : "M"}${(i * 130 / Math.max(spark.length - 1, 1)).toFixed(1)} ${(60 - ((v - lo) / (hi - lo || 1)) * 50).toFixed(1)}`).join(" ");
  const done = Math.min(d.total / goal, 1);
  const byGroup = (pos.data ?? []).reduce<Record<string, number>>((a, x) => {
    const g = x.account_id.includes("nisa") ? "Japan (NISA)" : ["VOO", "QQQ", "SPY", "TQQQ", "VTI"].includes(x.symbol) ? "ETFs" : "US stocks";
    return { ...a, [g]: (a[g] ?? 0) + x.value };
  }, {});
  const alloc = [...Object.entries(byGroup).sort((a, b) => b[1] - a[1]), ["Cash", d.cash] as [string, number]];
  const c = calls.data ?? [];
  return (
    <>
      <Header title={greet}><span className="pill warn">Sample data</span><button className="btn primary" onClick={() => go("talk")}>Ask Nova</button></Header>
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
              <div style={{ flex: 1 }}><span className="v2lbl">Waiting for you</span><div className="v2big">{c.length}</div><span className="mut" style={{ fontSize: 13 }}>plans to review</span></div>
              <button className="btn primary" onClick={() => go("orders")}>Review</button>
            </section>
          </div>
          <section className="v2card" style={{ background: "var(--hero)", color: "var(--hero-ink)", border: 0 }}>
            <span style={{ fontSize: 13, color: "var(--hero-mut)" }}>Long-term goal</span>
            <span style={{ fontSize: 20, fontWeight: 650 }}>{done >= 0.75 ? "On track" : "Building"}</span>
            <svg viewBox="0 0 200 110" style={{ width: "100%", maxWidth: 240, margin: "12px auto 0" }} role="img" aria-label={`${Math.round(done * 100)} percent of the goal reached`}>
              <path d="M15 100 A85 85 0 0 1 185 100" fill="none" stroke="var(--hero-track)" strokeWidth="14" strokeLinecap="round" />
              <path d="M15 100 A85 85 0 0 1 185 100" fill="none" stroke="var(--hero-arc)" strokeWidth="14" strokeLinecap="round" strokeDasharray={`${267 * done} 400`} />
              <text x="100" y="92" textAnchor="middle" fontSize="30" fontWeight="700" fill="currentColor">{Math.round(done * 100)}%</text>
            </svg>
            <span style={{ fontSize: 13, color: "var(--hero-mut)", textAlign: "center" }}>of your {usd(goal)} goal · {usd(Math.max(goal - d.total, 0))} to go</span>
          </section>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr", gap: 20 }}>
          <section className="v2card" style={{ padding: "24px 26px" }}>
            <div className="row"><h2 style={{ margin: 0, flex: 1 }}>Tonight's briefing</h2><span className="mut" style={{ fontSize: 12 }}>Written by Nova</span></div>
            <p style={{ lineHeight: 1.6, margin: "10px 0 6px" }}>Your book is {d.day_pct >= 0 ? "up" : "down"} {pct(Math.abs(d.day_pct), 2, false)} today, {d.twr >= d.bench_twr ? "ahead of" : "behind"} SPY since start. {c.length ? `${c.length} idea${c.length > 1 ? "s are" : " is"} waiting for you.` : "No new ideas tonight."}</p>
            {c.slice(0, 3).map((x) => (
              <div key={x.id} className="callrow">
                <span className={"pill " + (x.side === "buy" ? "up" : x.side === "sell" ? "down" : "warn")} style={{ minWidth: 46, textAlign: "center" }}>{x.side.toUpperCase()}</span>
                <b style={{ width: 54 }}>{x.symbol}</b>
                <span className="mut" style={{ flex: 1, fontSize: 13, overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis" }}>{x.reasons[0]}</span>
                <button className="linkbtn" onClick={() => go("orders")}>Review</button>
              </div>))}
          </section>
          <section className="v2card" style={{ padding: "24px 26px" }}>
            <div className="row"><h2 style={{ margin: 0, flex: 1 }}>Allocation</h2><span className="mut" style={{ fontSize: 12 }}>{d.positions} positions</span></div>
            <div className="allocbar">{alloc.map(([k, v], i) => <span key={k} style={{ width: `${(v / d.total) * 100}%`, background: ALLOC[i % ALLOC.length] }} />)}</div>
            {alloc.map(([k, v], i) => <div key={k} className="row" style={{ padding: "5px 0", fontSize: 13.5 }}><span style={{ width: 10, height: 10, borderRadius: 3, background: ALLOC[i % ALLOC.length] }} /><span style={{ flex: 1 }}>{k}</span><b>{Math.round((v / d.total) * 100)}%</b></div>)}
            <p className="mut" style={{ fontSize: 12.5, margin: "auto 0 0", paddingTop: 10 }}>NISA holdings are tracked, never traded.</p>
          </section>
        </div>
      </div>
    </>
  );
}
