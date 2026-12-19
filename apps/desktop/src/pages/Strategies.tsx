import { useState } from "react";
import { Page } from "../components/Sidebar";
import { Header, LineChart, Spark } from "../components/ui";

// Sample strategy results until the market-data connection brings real backtests.
type Strat = { id: string; name: string; rule: string; tag: string; tone: string; win: string; avg: string; n: number; drift: number;
  steps?: [string, string][]; res?: [string, string, string, string?][]; trust?: [boolean, string][] };
const STRATS: Strat[] = [
  { id: "qp", name: "Quality on pullback", rule: "Buy companies on your quality list after a 10% dip", tag: "Live · paper", tone: "up", win: "64%", avg: "+7.8%", n: 22, drift: 0.45,
    steps: [["Pick strong companies", "Only firms with steady profits, low debt and growing sales. About 60 qualify."],
      ["Wait for a sale", "Buy when one drops 10% from its recent high while its long-term trend is still up."],
      ["Know when to leave", "Sell at +15%, or if it falls another 7%, or after 90 days. Whatever comes first."]],
    res: [["Yearly return", "+13.6%", "S&P 500 +11.3%", "up"], ["Win rate", "64%", "199 of 312 trades"], ["Average trade", "+3.1%", "win +8.4% · loss −5.9%", "up"],
      ["Worst drop", "−18.2%", "March 2020", "down"], ["Worst year", "−6.1%", "2022 · S&P −18%", "down"], ["Time held", "41 days", "on average"]],
    trust: [[true, "Tested on 11 years and 312 trades, including fees and the 2020 and 2022 crashes."], [true, "The last 3 years were hidden while the rules were set, then checked: +12.9% a year."],
      [true, "1,000 shuffled runs: 94% ended with a profit."], [false, "It lags in fast rallies, when nothing goes on sale. Expect flat stretches of 3–4 months."]] },
  { id: "bo", name: "20-day breakout", rule: "Close above the 20-day high on 1.5× volume", tag: "Live · paper", tone: "up", win: "51%", avg: "+5.1%", n: 18, drift: 0.3 },
  { id: "mt", name: "Monthly top-up", rule: "Buy $500 of VOO on the 1st of every month", tag: "Plan", tone: "acc", win: "—", avg: "+1.4%", n: 12, drift: 0.2 },
  { id: "ed", name: "Earnings drift", rule: "Buy after a beat with raised guidance", tag: "Testing", tone: "warn", win: "43%", avg: "−0.6%", n: 12, drift: -0.05 },
];
function walk(seed: number, drift: number, n = 60) {
  let s = seed, y = 100; const out = [];
  for (let i = 0; i < n; i++) { s = (s * 9301 + 49297) % 233280; y *= 1 + ((s / 233280 - 0.5) * 0.06 + drift * 0.01); out.push(y); }
  return out;
}

export function Strategies({ go }: { go: (p: Page) => void }) {
  const [open, setOpen] = useState<Strat | null>(null);
  if (open) return <Detail s={open} back={() => setOpen(null)} go={go} />;
  return (
    <>
      <Header title="Strategies"><span className="pill warn">Sample results</span><button className="btn primary" disabled title="Coming with real backtests">New strategy</button></Header>
      <div className="page">
        <p className="mut" style={{ margin: "-6px 0 0" }}>Rules Nova follows when it looks for ideas. Paper results only.</p>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 20 }}>
          <section className="v2card" style={{ background: "var(--hero)", color: "var(--hero-ink)", border: 0 }}><span style={{ fontSize: 13, color: "var(--hero-mut)" }}>Ideas this year</span><span className="v2big">64</span><span style={{ fontSize: 12.5, color: "var(--hero-mut)" }}>41 placed by you · 23 skipped</span></section>
          <section className="v2card"><span className="v2lbl">Placed ideas return</span><span className="v2big up">+6.2%</span><span className="mut" style={{ fontSize: 12.5 }}>Average per idea, after fees</span></section>
          <section className="v2card"><span className="v2lbl">Skipped ideas return</span><span className="v2big">+2.9%</span><span className="mut" style={{ fontSize: 12.5 }}>What you would have made</span></section>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 20 }}>
          {STRATS.map((s, i) => (
            <button key={s.id} className="v2card" style={{ textAlign: "left", cursor: "pointer", font: "inherit", color: "inherit" }} onClick={() => setOpen(s)}>
              <div className="row"><h2 style={{ margin: 0, flex: 1 }}>{s.name}</h2><span className={"pill " + s.tone}>{s.tag}</span></div>
              <p className="mut" style={{ margin: "6px 0 12px", fontSize: 13.5 }}>{s.rule}</p>
              <div className="row" style={{ alignItems: "flex-end", gap: 24 }}>
                {[["Win rate", s.win], ["Avg return", s.avg], ["Ideas", String(s.n)]].map(([a, b]) => <div key={a}><div className="v2lbl" style={{ fontSize: 12 }}>{a}</div><b style={{ fontSize: 18 }} className={a === "Avg return" ? (b.startsWith("−") ? "down" : "up") : ""}>{b}</b></div>)}
                <span style={{ marginLeft: "auto" }}><Spark values={walk(9 + i, s.drift, 20)} color={s.drift < 0 ? "var(--down)" : "var(--up)"} /></span>
              </div>
            </button>))}
        </div>
      </div>
    </>
  );
}

function Detail({ s, back, go }: { s: Strat; back: () => void; go: (p: Page) => void }) {
  // bend the sample walks so they start at $10,000 and end where the results say
  const fit = (w: number[], end: number) => w.map((v, i) => 10000 * (v / w[0]) * ((end / 10000) / (w[w.length - 1] / w[0])) ** (i / (w.length - 1)));
  const eq = fit(walk(13, s.drift + 0.15, 132), 41800);
  const bench = fit(walk(29, 0.35, 132), 33200);
  return (
    <>
      <Header title={s.name}><span className={"pill " + s.tone}>{s.tag}</span><span className="pill">Quant · rules only</span>
        <button className="btn" onClick={() => go("chart")}>Show on chart</button><button className="btn primary" disabled title="Coming with real backtests">Run a new test</button></Header>
      <div className="page">
        <button className="linkbtn" style={{ alignSelf: "flex-start", marginTop: -8 }} onClick={back}>← Strategies</button>
        {s.steps ? <>
          <section className="v2card">
            <div className="row"><h2 style={{ margin: 0, flex: 1 }}>How it works, in plain words</h2><span className="mut" style={{ fontSize: 12.5 }}>No predictions. Same three rules every time.</span></div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 16, marginTop: 14 }}>{s.steps.map(([h, b], i) => (
              <div key={h} className="row" style={{ alignItems: "flex-start", gap: 12 }}><span className={"pill " + ["acc", "up", "warn"][i]} style={{ minWidth: 28, textAlign: "center" }}>{i + 1}</span><div><b>{h}</b><p className="mut" style={{ margin: "4px 0 0", fontSize: 13, lineHeight: 1.5 }}>{b}</p></div></div>))}</div>
          </section>
          <div style={{ display: "grid", gridTemplateColumns: "1.5fr 1fr", gap: 20 }}>
            <section className="v2card">
              <h2 style={{ marginTop: 0 }}>If you had started with $10,000 in 2015</h2>
              <div className="row mut" style={{ gap: 16, fontSize: 12.5 }}><span className="row" style={{ gap: 6 }}><i className="key" style={{ background: "var(--accent)" }} />Strategy <b style={{ color: "var(--ink)" }}>${Math.round(eq[eq.length - 1]).toLocaleString()}</b></span>
                <span className="row" style={{ gap: 6 }}><i className="key dash" />S&amp;P 500 <b style={{ color: "var(--ink)" }}>${Math.round(bench[bench.length - 1]).toLocaleString()}</b></span>
                <span style={{ marginLeft: "auto" }}>Last 3 years never seen while building</span></div>
              <LineChart height={240} series={[{ values: eq, color: "var(--accent)" }, { values: bench, color: "var(--mut)", dash: true }]} />
            </section>
            <section className="v2card">
              <h2 style={{ marginTop: 0 }}>Test results</h2>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 14 }}>{(s.res ?? []).map(([t, v, sub, tone]) => (
                <div key={t}><div className="v2lbl" style={{ fontSize: 12 }}>{t}</div><b style={{ fontSize: 19 }} className={tone ?? ""}>{v}</b><div className="mut" style={{ fontSize: 11.5 }}>{sub}</div></div>))}</div>
            </section>
          </div>
          <section className="v2card">
            <h2 style={{ marginTop: 0 }}>Why you can trust this test</h2>
            {(s.trust ?? []).map(([ok, b]) => <div key={b} className="row" style={{ gap: 12, padding: "7px 0" }}><span className={"pill " + (ok ? "up" : "warn")} style={{ minWidth: 26, textAlign: "center" }}>{ok ? "✓" : "!"}</span><span style={{ fontSize: 13.5 }}>{b}</span></div>)}
          </section>
        </> : <section className="v2card"><p className="mut" style={{ margin: 0 }}>{s.rule}. Full test results for this strategy come with the market-data connection.</p></section>}
      </div>
    </>
  );
}
