import { Call, NavRow, Note, pct, Summary, usd, useData } from "../api";
import { Page } from "../components/Sidebar";
import { Header, Kpi, LineChart, Loading } from "../components/ui";

export function Home({ go, name }: { go: (p: Page) => void; name?: string }) {
  const s = useData<Summary>("/v1/summary");
  const nav = useData<NavRow[]>("/v1/nav");
  const calls = useData<Call[]>("/v1/calls?status=new");
  const notes = useData<Note[]>("/v1/notifications");
  const hour = new Date().getHours();
  const greet = (hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening") + (name ? `, ${name.split(" ")[0]}` : "");
  if (!s.data) return <><Header title={greet} /><Loading /></>;
  const d = s.data;
  const last = (nav.data ?? []).slice(-90);
  return (
    <>
      <Header title={greet}><span className="pill warn">Sample data</span><button className="btn primary" onClick={() => go("talk")}>Ask Nova</button></Header>
      <div className="page">
        <div className="grid k4">
          <Kpi label="Book value" value={usd(d.total)} note={`${d.positions} positions · ${usd(d.cash)} cash`} />
          <Kpi label="Today" value={pct(d.day_pct, 2)} tone={d.day_pct >= 0 ? "up" : "down"} note={usd(d.day_abs)} />
          <Kpi label="Since start" value={pct(d.twr)} tone="up" note={`SPY ${pct(d.bench_twr)}`} />
          <Kpi label="Waiting for you" value={String(calls.data?.length ?? 0)} note="calls in Orders" />
        </div>
        <div className="grid" style={{ gridTemplateColumns: "minmax(0,1.6fr) minmax(0,1fr)" }}>
          <section className="card pad">
            <div className="row"><h2 style={{ flex: 1 }}>Last 90 days</h2><span className="mut" style={{ fontSize: 12 }}>NAV per unit vs SPY</span></div>
            <LineChart height={220} series={[
              { values: last.map((r) => r.nav_per_unit / (last[0]?.nav_per_unit || 1)), color: "var(--accent)" },
              { values: last.map((r) => (r.benchmark ?? 0) / (last[0]?.benchmark || 1)), color: "var(--mut)", dash: true },
            ]} />
          </section>
          <section className="card pad">
            <h2>Tonight's briefing</h2>
            <p style={{ margin: "0 0 12px", lineHeight: 1.6 }}>Your book is {d.day_pct >= 0 ? "up" : "down"} {pct(Math.abs(d.day_pct), 2, false)} today. {calls.data?.length ? `${calls.data.length} ideas are waiting for you.` : "No new ideas tonight."}</p>
            {(calls.data ?? []).slice(0, 3).map((c) => (
              <button key={c.id} className="row card" onClick={() => go("orders")} style={{ width: "100%", padding: "10px 12px", marginBottom: 8, textAlign: "left" }}>
                <span className={"pill " + (c.side === "buy" ? "up" : c.side === "sell" ? "down" : "warn")}>{c.side.toUpperCase()}</span>
                <b>{c.symbol}</b><span className="mut" style={{ flex: 1, fontSize: 12.5, overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis" }}>{c.reasons[0]}</span>
              </button>))}
          </section>
        </div>
        <section className="card">
          <div className="row" style={{ padding: "20px 24px 8px" }}><h2 style={{ margin: 0, flex: 1 }}>Recent activity</h2></div>
          {(notes.data ?? []).slice(0, 6).map((n) => (
            <div key={n.id} className="setrow"><span><b style={{ fontWeight: 600 }}>{n.title}</b> <span className="mut">· {n.body}</span></span><span className="mut" style={{ fontSize: 12 }}>{new Date(n.ts).toLocaleString()}</span></div>
          ))}
        </section>
      </div>
    </>
  );
}
