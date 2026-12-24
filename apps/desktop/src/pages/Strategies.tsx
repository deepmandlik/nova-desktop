import { useState } from "react";
import { STRAT_COLOR, StrategyRow, useData } from "../api";
import { Stand } from "../components/Nova";
import { Page } from "../components/Sidebar";
import { Header, LineChart, Loading } from "../components/ui";

// How each strategy works. The long test and its numbers are samples until the market-data connection brings real backtests.
type Test = { res: [string, string, string, string?][]; years: [string, number, number][]; trust: [boolean, string][] };
type Guide = { short: string; steps: [string, string][]; good: string; bad: string; test?: Test };
const GUIDES: Record<string, Guide> = {
  limit: { short: "Keeps one stock from getting too big.",
    steps: [["Watch every holding", "Nova compares each one with the most you allow in one stock."], ["Spot the ones that outgrew it", "This usually happens to winners, because their price rose faster than the rest."], ["Trim back", "Nova suggests selling just enough to get inside your limit. You keep the rest."]],
    good: "One of your stocks has a very bad day. A smaller position means a smaller hit.", bad: "A winner keeps climbing. You will own a little less of it." },
  core: { short: "Buys the whole market, every month.",
    steps: [["Same day each month", "Nova plans one buy of an S&P 500 fund."], ["Ignore the price", "High or low, the plan stays the same. No guessing about timing."], ["Hold for years", "There is no exit rule. This is the slow, steady part of your money."]],
    good: "You have many years ahead. Time does most of the work.", bad: "You need the money soon. The market can stay down for years." },
  quality: { short: "Buys strong companies when they go on sale.",
    steps: [["Pick strong companies", "Only firms with steady profits, low debt and growing sales. About 60 qualify."], ["Wait for a sale", "Buy when one drops 10% from its recent high while its long-term trend is still up."], ["Know when to leave", "Sell at +15%, or if it falls another 7%, or after 90 days. Whatever comes first."]],
    good: "The market is rising with normal dips along the way.", bad: "Prices rise fast and nothing goes on sale. Expect quiet stretches of 3 to 4 months.",
    test: { res: [["Yearly return", "+13.6%", "S&P 500 +11.3%", "up"], ["Win rate", "64%", "199 of 312 trades"], ["Average trade", "+3.1%", "win +8.4%, loss −5.9%", "up"], ["Worst drop", "−18.2%", "March 2020", "down"], ["Worst year", "−6.1%", "2022, S&P −18%", "down"], ["Time held", "41 days", "on average"]],
      years: [["2019", 28.4, 31.5], ["2020", 21.2, 18.4], ["2021", 24.8, 28.7], ["2022", -6.1, -18.1], ["2023", 20.9, 26.3], ["2024", 18.5, 25.0], ["2025", 15.2, 14.1]],
      trust: [[true, "Tested on 11 years and 312 trades, including fees and the 2020 and 2022 crashes."], [true, "The last 3 years were hidden while the rules were set, then checked: +12.9% a year."], [true, "1,000 shuffled runs: 94% ended with a profit."], [false, "It lags in fast rallies, when nothing goes on sale."]] } },
  breakout: { short: "Joins a stock that starts to run.",
    steps: [["Find a new high", "The stock closes above its highest price of the last 20 days."], ["Check the crowd", "Trading must be much heavier than usual, so the move has real buyers behind it."], ["Protect the trade", "Leave if it falls back below the breakout. Take profit at the target."]],
    good: "The market is trending up and one group of stocks leads it.", bad: "The market moves sideways. Many breakouts fail and small losses add up." },
  drift: { short: "Follows a stock after a very good earnings report.",
    steps: [["Read the report", "Profit beats what experts expected, and the company raises its own forecast."], ["Buy after the jump", "Good news often keeps lifting a stock for some weeks."], ["Leave on time", "Sell after a few weeks, or if the jump is fully lost."]],
    good: "Investors were slow to believe the company was improving.", bad: "Everyone already expected good news. Then the price has nowhere to go." },
  sector: { short: "Moves to the strongest parts of the market.",
    steps: [["Rank the sectors", "Once a month, Nova sorts tech, health, energy and the rest by recent strength."], ["Hold the leaders", "Money goes to funds that follow the top sectors."], ["Rotate", "When a leader falls down the list, the money moves on."]],
    good: "One theme leads the market for many months.", bad: "Leadership changes every few weeks. You buy late and sell late." },
};
function walk(seed: number, drift: number, n = 60) {
  let s = seed, y = 100; const out = [];
  for (let i = 0; i < n; i++) { s = (s * 9301 + 49297) % 233280; y *= 1 + ((s / 233280 - 0.5) * 0.06 + drift * 0.01); out.push(y); }
  return out;
}


const level = (s: StrategyRow) => (s.kind === "rule" ? "Always on" : s.trust >= 4 ? "High" : s.trust >= 2 ? "Medium" : s.trust === 1 ? "Low, still testing" : "Not used yet");
const tone = (s: StrategyRow) => (s.trust >= 4 ? "up" : s.trust >= 2 ? "" : "mut");
const record = (s: StrategyRow) => (s.win != null ? ` ${s.win}% of ${s.n} trades won.` : s.avg != null ? ` ${s.n} buys, ${s.avg > 0 ? "+" : ""}${s.avg}% on average.` : s.trust === 0 ? " Nova has not tested it." : "");
const state = (s: StrategyRow): [string, string] => (s.trust === 0 ? ["Not used yet", ""] : s.trust === 1 ? ["Testing", "warn"] : ["In use", "up"]);
const facts = (s: StrategyRow): [string, string][] => (s.kind === "rule" ? [["Type", "Safety rule"], ["Runs", "Every day"], ["Trust", "Always on"]]
  : [["Trades won", s.win != null ? `${s.win}%` : "—"], ["Average result", s.avg != null ? `${s.avg > 0 ? "+" : ""}${s.avg}%` : "—"], [s.id === "core" ? "Buys" : "Trades", s.n ? String(s.n) : "None yet"]]);

/** What each strategy is and how far Nova trusts it. The signals themselves live in Ideas. */
export function Strategies({ go }: { go: (p: Page) => void }) {
  const strats = useData<StrategyRow[]>("/v1/strategies");
  const [open, setOpen] = useState<string | null>(null);
  if (!strats.data) return <><Header title="Strategies" />{strats.error ? <div className="page"><div className="err" role="alert">Nova couldn't load the strategies: {strats.error}</div><button className="btn" style={{ alignSelf: "flex-start" }} onClick={strats.reload}>Try again</button></div> : <Loading />}</>;
  const row = strats.data.find((s) => s.id === open);
  if (row) return <Detail s={row} back={() => setOpen(null)} go={go} />;
  return (
    <>
      <Header title="Strategies"><span className="pill warn">Sample results</span></Header>
      <p className="mut" style={{ margin: "-4px 32px 6px" }}>These are the methods Nova uses to find ideas for you. You never have to pick one. Open any of them to see how it works.</p>
      <Stand size={68} x={79} />
      <div className="page">
        <div className="grid k3" style={{ gap: 18 }}>{strats.data.map((s) => { const [t, c] = state(s); return (
          <button key={s.id} className="v2card strat" onClick={() => setOpen(s.id)}>
            <span className="row"><i className="mark" style={{ background: `color-mix(in srgb, ${STRAT_COLOR[s.id] ?? STRAT_COLOR.other} 16%, transparent)`, color: STRAT_COLOR[s.id] ?? STRAT_COLOR.other }}><Mark id={s.id} /></i><span style={{ flex: 1 }} /><span className={"pill " + c}>{t}</span></span>
            <b>{s.name}</b><p>{GUIDES[s.id]?.short ?? s.rule}</p>
            <span className="nums">{facts(s).map(([k, v]) => <span key={k}><small>{k}</small><strong>{v}</strong></span>)}</span>
            <span className="more">How it works<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6" /></svg></span>
          </button>); })}</div>
      </div>
    </>
  );
}

const MARKS: Record<string, string> = { limit: "M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z", core: "M5 5h14v15H5zM5 10h14M9 3v4M15 3v4", quality: "M3 7l6 7 4-4 8 8M21 12v6h-6", breakout: "M3 17h6l3-5 9-8M15 4h6v6", drift: "M4 20V10M10 20V6M16 20v-8M21 20V4", sector: "M12 4a8 8 0 1 0 8 8h-8z" };
const Mark = ({ id }: { id: string }) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={MARKS[id] ?? MARKS.breakout} /></svg>;

function Detail({ s, back, go }: { s: StrategyRow; back: () => void; go: (p: Page) => void }) {
  const g = GUIDES[s.id], t = g?.test, color = STRAT_COLOR[s.id] ?? STRAT_COLOR.other;
  // bend the sample walks so they start at $10,000 and end where the results say
  const fit = (w: number[], end: number) => w.map((v, i) => 10000 * (v / w[0]) * ((end / 10000) / (w[w.length - 1] / w[0])) ** (i / (w.length - 1)));
  const eq = fit(walk(13, 0.6, 132), 41800), bench = fit(walk(29, 0.35, 132), 33200);
  const ask = () => { sessionStorage.setItem("talk.ask", `How does the ${s.name} strategy work, and when does it fail?`); go("talk"); };
  const ymax = Math.max(1, ...(t?.years ?? []).flatMap(([, a, b]) => [Math.abs(a), Math.abs(b)]));
  return (
    <>
      <header className="head drag" style={{ flexDirection: "column", alignItems: "stretch", gap: 10 }}>
        <button className="linkbtn nodrag" style={{ alignSelf: "flex-start", padding: 0 }} onClick={back}>← Strategies</button>
        <div className="row strat-head" style={{ gap: 16 }}><i className="mark" style={{ background: `color-mix(in srgb, ${color} 16%, transparent)`, color }}><Mark id={s.id} /></i>
          <div style={{ flex: 1 }}><h1>{s.name}</h1><span className="mut">{g?.short ?? s.rule}</span></div><button className="btn nodrag" onClick={ask}>Ask Nova about it</button></div>
      </header>
      <Stand act="think" x={55} />
      <div className="page">
        <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1.6fr) minmax(0,1fr)", gap: 18 }}>
          <section className="v2card"><h2 style={{ margin: "0 0 6px" }}>How it works</h2>
            <ol className="steps">{(g?.steps ?? [["The rule", s.rule]]).map(([h, b]) => <li key={h}><b>{h}</b><p>{b}</p></li>)}</ol></section>
          <div className="col" style={{ gap: 18 }}>
            <section className="v2card"><div className="row"><h2 style={{ flex: 1, margin: 0 }}>How much Nova trusts it</h2><b className={tone(s)} style={{ fontSize: 13.5 }}>{level(s)}</b></div>
              <span className="dots" style={{ margin: "14px 0 16px" }} role="img" aria-label={`Trust ${s.trust} of 5`}>{[1, 2, 3, 4, 5].map((i) => <i key={i} className={i <= s.trust ? "on" : ""} />)}</span>
              <div className="nums">{facts(s).map(([k, v]) => <span key={k}><small>{k}</small><strong>{v}</strong></span>)}</div></section>
            <section className="v2card" style={{ flex: 1 }}><h2 style={{ margin: "0 0 10px" }}>When it helps, when it hurts</h2>
              <div className="helps"><span className="pill up">Helps</span><p>{g?.good}</p></div><div className="helps"><span className="pill down">Hurts</span><p>{g?.bad}</p></div></section>
          </div>
        </div>
        {t ? <>
          <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1.6fr) minmax(0,1fr)", gap: 18 }}>
            <section className="v2card">
              <div className="row"><h2 style={{ flex: 1, margin: 0 }}>If you had started with $10,000 in 2015</h2><span className="pill warn">Sample test</span></div>
              <div className="row mut" style={{ gap: 16, fontSize: 12.5, margin: "8px 0" }}><span className="row" style={{ gap: 6 }}><i className="key" style={{ background: "var(--accent)" }} />This strategy <b style={{ color: "var(--ink)" }}>${Math.round(eq[eq.length - 1]).toLocaleString()}</b></span>
                <span className="row" style={{ gap: 6 }}><i className="key dash" />S&amp;P 500 <b style={{ color: "var(--ink)" }}>${Math.round(bench[bench.length - 1]).toLocaleString()}</b></span></div>
              <LineChart height={230} series={[{ values: eq, color: "var(--accent)" }, { values: bench, color: "var(--mut)", dash: true }]} />
            </section>
            <section className="v2card"><h2 style={{ margin: "0 0 4px" }}>The long test</h2>{t.res.map(([k, v, sub, tn]) => <div key={k} className="metric" style={{ minHeight: 44 }}><span><b>{k}</b><small>{sub}</small></span><strong className={tn ?? ""}>{v}</strong></div>)}</section>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1.6fr) minmax(0,1fr)", gap: 18 }}>
            <section className="v2card"><h2 style={{ margin: "0 0 4px" }}>Year by year</h2><span className="mut row" style={{ gap: 14, fontSize: 12.5 }}><span className="row" style={{ gap: 6 }}><i className="key sq" style={{ background: "var(--bar)" }} />This strategy</span><span className="row" style={{ gap: 6 }}><i className="key sq" style={{ background: "var(--line2)" }} />S&amp;P 500</span></span>
              <div className="yrs">{t.years.map(([y, a, b]) => <div key={y}><span className="mut">{y}</span>{[a, b].map((v, i) => <span key={i} className="yr"><i style={{ width: `${(Math.abs(v) / ymax) * 100}%`, background: v < 0 ? "var(--down)" : i ? "var(--line2)" : "var(--bar)", opacity: v < 0 && i ? 0.45 : 1 }} /><b>{v > 0 ? "+" : "−"}{Math.abs(v).toFixed(1)}%</b></span>)}</div>)}</div></section>
            <section className="v2card"><h2 style={{ margin: "0 0 4px" }}>Why Nova trusts it</h2>{t.trust.map(([ok, b]) => <div key={b} className="helps"><span className={"pill " + (ok ? "up" : "warn")}>{ok ? "✓" : "!"}</span><p>{b}</p></div>)}</section>
          </div>
        </> : s.kind === "signal" && <p className="mut" style={{ margin: 0, fontSize: 13.5 }}>{s.trust === 0 ? "Nova has not tested this one, so it does not act on it." : "The long test for this one comes with the market-data connection."}</p>}
      </div>
    </>
  );
}
