import { useState } from "react";
import { Plan, planAction, planTitle, Plans, STRAT_COLOR, StrategyRow, useData } from "../api";
import { Buddy } from "../components/Buddy";
import { Page } from "../components/Sidebar";
import { Header, LineChart, Loading, Tile } from "../components/ui";
import { StratTag } from "./Orders";

// Sample test results until the market-data connection brings real backtests.
type Test = { steps: [string, string][]; res: [string, string, string, string?][]; trust: [boolean, string][] };
const TESTS: Record<string, Test> = {
  quality: {
    steps: [["Pick strong companies", "Only firms with steady profits, low debt and growing sales. About 60 qualify."],
      ["Wait for a sale", "Buy when one drops 10% from its recent high while its long-term trend is still up."],
      ["Know when to leave", "Sell at +15%, or if it falls another 7%, or after 90 days. Whatever comes first."]],
    res: [["Yearly return", "+13.6%", "S&P 500 +11.3%", "up"], ["Win rate", "64%", "199 of 312 trades"], ["Average trade", "+3.1%", "win +8.4%, loss −5.9%", "up"],
      ["Worst drop", "−18.2%", "March 2020", "down"], ["Worst year", "−6.1%", "2022, S&P −18%", "down"], ["Time held", "41 days", "on average"]],
    trust: [[true, "Tested on 11 years and 312 trades, including fees and the 2020 and 2022 crashes."], [true, "The last 3 years were hidden while the rules were set, then checked: +12.9% a year."],
      [true, "1,000 shuffled runs: 94% ended with a profit."], [false, "It lags in fast rallies, when nothing goes on sale. Expect flat stretches of 3 to 4 months."]],
  },
};
function walk(seed: number, drift: number, n = 60) {
  let s = seed, y = 100; const out = [];
  for (let i = 0; i < n; i++) { s = (s * 9301 + 49297) % 233280; y *= 1 + ((s / 233280 - 0.5) * 0.06 + drift * 0.01); out.push(y); }
  return out;
}


const level = (s: StrategyRow) => (s.kind === "rule" ? "Always on" : s.trust >= 4 ? "High" : s.trust >= 2 ? "Medium" : s.trust === 1 ? "Low, still testing" : "Not used yet");
const tone = (s: StrategyRow) => (s.trust >= 4 ? "up" : s.trust >= 2 ? "" : "mut");
const record = (s: StrategyRow) => (s.win != null ? ` ${s.win}% of ${s.n} trades won.` : s.avg != null ? ` ${s.n} buys, ${s.avg > 0 ? "+" : ""}${s.avg}% on average.` : s.trust === 0 ? " Nova has not tested it." : "");
const decision = (c: Plan): [string, string] => (c.status === "skipped" ? ["You skipped it", ""] : c.status !== "new" ? ["You approved it", "acc"] : c.nova.verdict === "do" ? ["In your plans", "up"] : ["Says skip", "warn"]);

/** Nothing to choose here: Nova follows every strategy, and this page explains what it did with each signal. */
export function Strategies({ go }: { go: (p: Page) => void }) {
  const plans = useData<Plans>("/v1/plans");
  const strats = useData<StrategyRow[]>("/v1/strategies");
  const [sel, setSel] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const fail = plans.error ?? strats.error;
  if (!plans.data || !strats.data) return <><Header title="Strategies" />{fail ? <div className="page"><div className="err" role="alert">Nova couldn't load the signals: {fail}</div><button className="btn" style={{ alignSelf: "flex-start" }} onClick={() => { plans.reload(); strats.reload(); }}>Try again</button></div> : <Loading />}</>;
  const all = plans.data.plans;
  const row = strats.data.find((s) => s.id === open);
  if (row) return <Detail s={row} signals={all.filter((c) => c.nova.strategy.id === row.id)} back={() => setOpen(null)} go={go} />;
  const cur = all.find((c) => c.id === sel) ?? all[0];
  const agree = all.filter((c) => c.nova.verdict === "do").length;
  const flow: [number, string][] = [[all.length, all.length === 1 ? "signal read" : "signals read"], [agree, "Nova agrees"]];
  return (
    <>
      <Header title="Strategies"><span className="pill warn">Sample results</span></Header>
      <div className="page">
        <p className="mut" style={{ margin: "-8px 0 0" }}>Nothing to pick here. Nova follows every strategy for you, reads the signals, and explains what it did with each one.</p>
        <section className="hero" aria-label="Signals"><Buddy mood="happy" size={78} />
          <div className="tx"><b>{all.length ? `${all.length} signal${all.length > 1 ? "s" : ""}, ${agree} worth acting on` : "No signals right now"}</b><p>I check every signal against your limits, what you already own, and how often that kind of signal has worked before.</p></div>
          {flow.map(([n, t], i) => <span key={t} className="row" style={{ gap: 14 }}>{i > 0 && <span aria-hidden="true" style={{ color: "var(--hero-mut)", fontSize: 18 }}>→</span>}<span className="flow"><b>{n}</b><small>{t}</small></span></span>)}
          <button className="btn" onClick={() => go("orders")}>See the plans</button>
        </section>
        <div className="split rev fill">
          <section className="v2card plist">
            <h3>Signals<span>Nova's decision</span></h3>
            {all.map((c) => { const [t, cl] = decision(c); return (
              <button key={c.id} className={"prow" + (c.id === cur?.id ? " on" : "")} style={{ minHeight: 58 }} aria-pressed={c.id === cur?.id} onClick={() => setSel(c.id)}><Tile symbol={c.symbol} size={34} />
                <span className="tx"><b>{c.reasons[0] ?? planTitle(c)}</b><small><StratTag s={c.nova.strategy} /></small></span><span className={"pill " + cl}>{t}</span></button>); })}
            {!cur && <p className="mut" style={{ padding: "8px 12px" }}>Nova checks the market each evening. New signals show up here.</p>}
            {cur && <div className="pbox" style={{ margin: "14px 4px 0" }} aria-live="polite"><b style={{ margin: "0 0 6px" }}>{cur.status !== "new" && cur.status !== "skipped" ? `${planTitle(cur)}, approved by you` : cur.nova.verdict === "do" ? `Why Nova wants to ${cur.side} ${cur.symbol}` : `Why Nova says skip ${cur.symbol}`}</b>
              <div className="p3" style={{ marginTop: 0, gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 20, fontSize: 13.5 }}>
                {[["What happened", cur.reasons.join(" ") || "Nova found this one itself."], ["What Nova checked", [cur.nova.why, ...cur.nova.points.filter((x) => x.text !== cur.nova.why).map((x) => (x.text.endsWith(".") ? x.text : x.text + "."))].join(" ")], ["What Nova suggests", cur.status === "new" || cur.status === "skipped" ? planAction(cur, cur.nova.verdict) : "Nothing more to do."]].map(([t, b]) => (
                  <div key={t}><small className="mut" style={{ fontSize: 12.5 }}>{t}</small><div style={{ marginTop: 2 }}>{b}</div></div>))}</div></div>}
          </section>
          <section className="v2card">
            <h2 style={{ margin: 0 }}>How much Nova trusts each one</h2>
            <p className="mut" style={{ margin: "4px 0 10px", fontSize: 12.5 }}>Nova only acts on signals that have worked. Click one to see its test.</p>
            {strats.data.map((s) => (
              <button key={s.id} className="trust" onClick={() => setOpen(s.id)}><span className="row" style={{ gap: 8 }}><i className="sdot" style={{ background: STRAT_COLOR[s.id] }} /><b>{s.name}</b><small className={tone(s)} style={{ fontWeight: 600 }}>{level(s)}</small></span>
                <span className="dots" aria-hidden="true">{[1, 2, 3, 4, 5].map((i) => <i key={i} className={i <= s.trust ? "on" : ""} />)}</span><small>{s.rule}{record(s)}</small></button>))}
          </section>
        </div>
      </div>
    </>
  );
}

function Detail({ s, signals, back, go }: { s: StrategyRow; signals: Plan[]; back: () => void; go: (p: Page) => void }) {
  const t = TESTS[s.id];
  // bend the sample walks so they start at $10,000 and end where the results say
  const fit = (w: number[], end: number) => w.map((v, i) => 10000 * (v / w[0]) * ((end / 10000) / (w[w.length - 1] / w[0])) ** (i / (w.length - 1)));
  const eq = fit(walk(13, 0.6, 132), 41800), bench = fit(walk(29, 0.35, 132), 33200);
  const ask = () => { sessionStorage.setItem("talk.ask", `How does the ${s.name} signal work, and when does it fail?`); go("talk"); };
  return (
    <>
      <Header title={s.name}><span className="pill warn">Sample results</span><span className={"pill " + tone(s)}>Trust: {level(s)}</span><button className="btn" onClick={ask}>Ask Nova about it</button></Header>
      <div className="page">
        <button className="linkbtn" style={{ alignSelf: "flex-start", marginTop: -8 }} onClick={back}>← Strategies</button>
        {t ? <>
          <section className="v2card">
            <h2 style={{ margin: 0 }}>How it works, in plain words</h2>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 16, marginTop: 14 }}>{t.steps.map(([h, b], i) => (
              <div key={h} className="row" style={{ alignItems: "flex-start", gap: 12 }}><span className={"pill " + ["acc", "up", "warn"][i]} style={{ minWidth: 28, textAlign: "center" }}>{i + 1}</span><div><b>{h}</b><p className="mut" style={{ margin: "4px 0 0", fontSize: 13, lineHeight: 1.5 }}>{b}</p></div></div>))}</div>
          </section>
          <div style={{ display: "grid", gridTemplateColumns: "1.5fr 1fr", gap: 18 }}>
            <section className="v2card">
              <h2 style={{ marginTop: 0 }}>If you had started with $10,000 in 2015</h2>
              <div className="row mut" style={{ gap: 16, fontSize: 12.5 }}><span className="row" style={{ gap: 6 }}><i className="key" style={{ background: "var(--accent)" }} />Nova's rules <b style={{ color: "var(--ink)" }}>${Math.round(eq[eq.length - 1]).toLocaleString()}</b></span>
                <span className="row" style={{ gap: 6 }}><i className="key dash" />S&amp;P 500 <b style={{ color: "var(--ink)" }}>${Math.round(bench[bench.length - 1]).toLocaleString()}</b></span></div>
              <LineChart height={240} series={[{ values: eq, color: "var(--accent)" }, { values: bench, color: "var(--mut)", dash: true }]} />
            </section>
            <section className="v2card">
              <h2 style={{ marginTop: 0 }}>Test results</h2>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 14 }}>{t.res.map(([k, v, sub, tn]) => (
                <div key={k}><div className="v2lbl" style={{ fontSize: 12 }}>{k}</div><b style={{ fontSize: 19 }} className={tn ?? ""}>{v}</b><div className="mut" style={{ fontSize: 11.5 }}>{sub}</div></div>))}</div>
            </section>
          </div>
          <section className="v2card">
            <h2 style={{ marginTop: 0 }}>Why Nova trusts it</h2>
            {t.trust.map(([ok, b]) => <div key={b} className="row" style={{ gap: 12, padding: "7px 0" }}><span className={"pill " + (ok ? "up" : "warn")} style={{ minWidth: 26, textAlign: "center" }}>{ok ? "✓" : "!"}</span><span style={{ fontSize: 13.5 }}>{b}</span></div>)}
          </section>
        </> : <section className="v2card"><h2 style={{ marginTop: 0 }}>How it works, in plain words</h2><p style={{ margin: 0 }}>{s.rule}{record(s)}</p>{s.kind === "signal" && <p className="mut" style={{ margin: "8px 0 0" }}>The full test comes with the market-data connection.</p>}</section>}
        <section className="v2card plist"><h3>What it sent you<span>{s.placed} approved, {s.skipped} skipped</span></h3>
          {signals.length ? signals.map((c) => { const [d, cl] = decision(c); return <button key={c.id} className="prow" style={{ minHeight: 56 }} onClick={() => go("orders")}><Tile symbol={c.symbol} size={34} /><span className="tx"><b>{planTitle(c)}</b><small>{c.reasons[0]}</small></span><span className={"pill " + cl}>{d}</span></button>; }) : <p className="mut" style={{ padding: "0 12px" }}>No signals from this one yet.</p>}
        </section>
      </div>
    </>
  );
}
