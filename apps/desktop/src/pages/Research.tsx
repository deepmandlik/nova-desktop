import { useMemo, useState } from "react";
import { Limits, Position, Summary, usd, useData } from "../api";
import { change, CO, coName, EVENTS, inDays, isFund, PRICE } from "../companies";
import { Stand } from "../components/Nova";
import { Page } from "../components/Sidebar";
import { Header, Loading, Seg, Tile } from "../components/ui";
import { openOnChart } from "./Chart";

// Everything on this page except the user's own holdings is sample data until a research source is connected.
const MOOD = 62;
const MARKET: [string, string, number][] = [["S&P 500", "500 large US companies", 0.4], ["Nasdaq 100", "Mostly tech", 0.7], ["Small companies", "Russell 2000", -0.3], ["Gold", "Often rises when people worry", 0.2], ["10-year rate", "4.2% a year", -0.1]];
const SECTORS: [string, number][] = [["Tech", 2.4], ["Internet", 1.8], ["Banks", 1.1], ["Industry", 0.6], ["Health", 0.2], ["Staples", -0.3], ["Energy", -0.9], ["Real estate", -1.4]];
const FEED: [string, string, string, string, string][] = [
  ["NVDA", "Sales beat forecasts and the outlook went up", "Data centre sales still grow faster than expected. You already own a good amount.", "Good", "up"],
  ["MSFT", "Cloud growth slowed a little", "Still healthy, but the share price expects a lot.", "Watch", "warn"],
  ["AAPL", "Phone upgrades look slower in China", "One weak region is not the whole story. Services keep growing.", "Watch", "warn"],
  ["COST", "Membership renewals stay above 90%", "This is where most of its profit comes from.", "Good", "up"],
  ["XOM", "Oil price slipped this month", "Lower oil means lower profit next quarter.", "Bad", "down"],
];
const THEMES: { t: string; d: string; s: string[]; chg: number }[] = [
  { t: "AI builders", d: "Chips and cloud that power AI", s: ["NVDA", "AVGO", "AMD", "MSFT"], chg: 6.8 }, { t: "Steady payers", d: "Pay a dividend year after year", s: ["KO", "JNJ", "PG", "XOM"], chg: 0.9 },
  { t: "Card payments", d: "Earn a little on every payment", s: ["V", "MA", "JPM"], chg: 2.1 }, { t: "New medicines", d: "Weight loss, cancer and more", s: ["LLY", "JNJ"], chg: 3.4 },
];
const IDEAS: [string, string][] = [["V", "Steady profit and very little debt. You own no payment company."], ["GOOGL", "Costs less for each dollar of profit than other big tech."], ["JNJ", "Moves less than the market, which would calm your mix."], ["KO", "Pays a steady dividend. People buy it in good and bad times."]];

function rng(symbol: string, salt = 7) { let s = [...symbol].reduce((a, c) => a + c.charCodeAt(0) * salt, 3); return () => ((s = (s * 9301 + 49297) % 233280) / 233280); }
const signed = (n: number, d = 1) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${Math.abs(n).toFixed(d)}%`;
const Sample = () => <span className="pill warn">Sample</span>;
const Go = () => <svg className="go" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6" /></svg>;

/** One place to see what is going on, find something new, and open any company. */
export function Research({ go }: { go: (p: Page) => void }) {
  const pos = useData<Position[]>("/v1/positions");
  const sum = useData<Summary>("/v1/summary");
  const [sym, setSym] = useState<string | null>(null);
  const [find, setFind] = useState("");
  if (pos.error) return <><Header title="Research" /><div className="page"><div className="err" role="alert">Nova couldn't load your holdings: {pos.error}</div></div></>;
  if (!pos.data) return <><Header title="Research" /><Loading /></>;
  const held = Object.values(pos.data.reduce<Record<string, Position>>((a, x) => { const k = a[x.symbol]; return { ...a, [x.symbol]: k ? { ...k, qty: k.qty + x.qty, value: k.value + x.value, pnl: k.pnl + x.pnl } : x }; }, {})).sort((a, b) => b.value - a.value);
  const own = (s: string) => held.find((x) => x.symbol === s);
  if (sym) return <StockDetail key={sym} symbol={sym} held={held} total={sum.data?.total ?? 0} back={() => setSym(null)} open={setSym} go={go} />;
  const all = [...new Set([...held.map((x) => x.symbol), ...Object.keys(CO)])].filter((s) => own(s) || PRICE[s]);
  const q = find.trim().toLowerCase();
  const hits = q ? all.filter((s) => s.toLowerCase().startsWith(q) || coName(s).toLowerCase().includes(q) || (CO[s]?.kind ?? "").toLowerCase().includes(q)).slice(0, 7) : [];
  const price = (s: string) => own(s)?.last ?? PRICE[s];
  const feed = FEED.filter(([s]) => own(s)).slice(0, 4), ideas = IDEAS.filter(([s]) => !own(s)).slice(0, 4);
  const pick = (s: string) => { setFind(""); setSym(s); };
  return (
    <>
      <Header title="Research">
        <div className="find nodrag">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
          <input value={find} onChange={(e) => setFind(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && hits[0]) pick(hits[0]); if (e.key === "Escape") setFind(""); }} placeholder="Search a company" aria-label="Search a company" />
          {q && <div className="find-pop">{hits.map((s) => <button key={s} onClick={() => pick(s)}><Tile symbol={s} size={28} /><span><b>{coName(s)}</b><small>{s} · {CO[s]?.kind ?? own(s)?.sector}</small></span>{own(s) && <span className="pill">You own it</span>}</button>)}
            {!hits.length && <p>Nova has no page for that yet. Search covers {all.length} companies and funds until a research source is connected.</p>}</div>}
        </div>
      </Header>
      <Stand size={62} x={53} />
      <div className="page">
        <section className="v2card market">
          <div className="mood"><div className="row"><h2 style={{ margin: 0, flex: 1 }}>Market mood</h2><Sample /></div>
            <div className="row" style={{ alignItems: "baseline", gap: 10, marginTop: 10 }}><b style={{ fontSize: 28, fontWeight: 600 }}>{MOOD}</b><span style={{ fontWeight: 600 }}>A bit greedy</span></div>
            <div className="scale" role="img" aria-label={`Mood ${MOOD} of 100, a bit greedy`}><i style={{ left: `${MOOD}%` }} /></div><div className="xlab" style={{ marginTop: 6 }}><span>Fear</span><span>Calm</span><span>Greed</span></div>
            <p className="mut" style={{ margin: "10px 0 0", fontSize: 13, lineHeight: 1.5 }}>People are fairly confident. Good news may already be in the price.</p></div>
          <div className="today"><h2 style={{ margin: "0 0 6px" }}>Today</h2>{MARKET.map(([n, d, c]) => <div key={n} className="line"><span><b>{n}</b><small>{d}</small></span><strong className={c >= 0 ? "up" : "down"}>{signed(c)}</strong></div>)}</div>
          <div><div className="row"><h2 style={{ margin: 0, flex: 1 }}>Sectors this month</h2></div>
            <div className="sectors">{SECTORS.map(([n, c]) => <div key={n} style={{ background: `color-mix(in srgb, var(${c >= 0 ? "--h5" : "--heat-down"}) ${Math.round(14 + (Math.abs(c) / 2.4) * 46)}%, var(--card))` }}><span>{n}</span><b>{signed(c)}</b></div>)}</div></div>
        </section>
        <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1.5fr) minmax(0,1fr)", gap: 18 }}>
          <section className="v2card"><div className="row"><h2 style={{ margin: 0, flex: 1 }}>What changed for companies you own</h2><Sample /></div>
            <div style={{ marginTop: 6 }}>{feed.map(([s, h, b, tag, c]) => <button key={s} className="feed" onClick={() => setSym(s)}><Tile symbol={s} size={36} /><span><b>{h}</b><small>{b}</small></span><span className={"pill " + c}>{tag}</span></button>)}
              {!feed.length && <p className="mut">Nothing new for your holdings.</p>}</div></section>
          <section className="v2card"><div className="row"><h2 style={{ margin: 0, flex: 1 }}>Coming up</h2><Sample /></div>
            <div style={{ marginTop: 6 }}>{EVENTS.filter((e) => !e.s || own(e.s)).slice(0, 5).map((e) => { const t = inDays(e.in); return <div key={e.t} className="event"><span className="day"><b>{t.getDate()}</b>{t.toLocaleDateString(undefined, { month: "short" })}</span><span><b>{e.t}</b><small>{e.note}</small></span></div>; })}</div></section>
        </div>
        <section className="v2card"><div className="row"><h2 style={{ margin: 0, flex: 1 }}>Worth a look, and you don't own them</h2><Sample /></div>
          <span className="mut" style={{ fontSize: 13, margin: "2px 0 14px" }}>Picked to fill gaps in your mix. These are starting points for reading, not trade ideas.</span>
          <div className="ideas">{ideas.map(([s, why]) => <button key={s} onClick={() => setSym(s)}><span className="row" style={{ gap: 10 }}><Tile symbol={s} size={34} /><span><b>{coName(s)}</b><small>{CO[s].kind}</small></span></span><p>{why}</p></button>)}</div></section>
        <section className="v2card"><div className="row"><h2 style={{ margin: 0, flex: 1 }}>Themes</h2><span className="mut" style={{ fontSize: 12.5, marginRight: 8 }}>Change this month</span><Sample /></div>
          <div className="themes">{THEMES.map((t) => <div key={t.t}><div className="row"><b style={{ flex: 1 }}>{t.t}</b><strong className={t.chg >= 0 ? "up" : "down"}>{signed(t.chg)}</strong></div><small>{t.d}</small>
            <div className="row" style={{ gap: 6, marginTop: 14 }}>{t.s.map((s) => <button key={s} aria-label={`Open ${coName(s)}`} title={coName(s)} onClick={() => setSym(s)}><Tile symbol={s} size={32} /></button>)}</div></div>)}</div></section>
        <Companies all={all} own={own} price={price} open={setSym} />
      </div>
    </>
  );
}

type Trend = "all" | "up" | "down";
const TRENDS: [Trend, string, string][] = [["all", "All", "M4 7h16M4 12h16M4 17h16"], ["up", "Going up", "M3 17l6-6 4 4 8-8M15 7h6v6"], ["down", "Going down", "M3 7l6 6 4-4 8 8M15 17h6v-6"]];
const SPANS: [string, string][] = [["1 month", "the last month"], ["3 months", "the last 3 months"], ["1 year", "the last year"]];

/** Every company, sorted by how much it moved. Sample moves until a price source is connected. */
function Companies({ all, own, price, open }: { all: string[]; own: (s: string) => Position | undefined; price: (s: string) => number; open: (s: string) => void }) {
  const [trend, setTrend] = useState<Trend>("all"), [m, setM] = useState(0), [more, setMore] = useState(false);
  const is = (t: Trend, s: string) => t === "all" || (t === "up" ? change(s, m) > 0 : change(s, m) < 0);
  const top = Math.max(...all.map((s) => Math.abs(change(s, m))), 1);
  const every = all.filter((s) => is(trend, s)).sort((a, b) => (trend === "down" ? change(a, m) - change(b, m) : change(b, m) - change(a, m)));
  // A sample line that starts at 0 and ends at the percentage shown.
  const path = (s: string) => { const e = change(s, m), k = s.charCodeAt(0) + s.length * 7 + m * 5, v = Array.from({ length: 15 }, (_, i) => (e * i) / 14 + Math.sin(i * 1.7 + k) * Math.abs(e) * 0.22 * Math.sin((Math.PI * i) / 14)), lo = Math.min(...v), hi = Math.max(...v);
    return "M" + v.map((y, i) => `${(3 + (i * 114) / 14).toFixed(1)} ${(30 - ((y - lo) / (hi - lo || 1)) * 26).toFixed(1)}`).join("L"); };
  return (
    <section className="v2card" style={{ paddingBottom: 8 }}><div className="row"><h2 style={{ margin: 0, flex: 1 }}>All companies</h2><Sample /></div>
      <div className="row" style={{ margin: "16px 0 8px", flexWrap: "wrap" }}><div className="tseg" role="group" aria-label="Trend">{TRENDS.map(([v, t, d]) => <button key={v} className={trend === v ? `on ${v}` : ""} aria-pressed={trend === v} onClick={() => setTrend(v)}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>{t}<i>{all.filter((s) => is(v, s)).length}</i></button>)}</div>
        <span className="mut" style={{ flex: 1, fontSize: 13 }}>{trend === "down" ? "Biggest falls first" : "Biggest gains first"}, over {SPANS[m][1]}</span><Seg value={String(m)} onChange={(v) => setM(Number(v))} items={SPANS.map(([t], i) => [String(i), t] as [string, string])} /></div>
      <div>{(more ? every : every.slice(0, 8)).map((s) => { const e = change(s, m), w = (Math.abs(e) / top) * 48, c = e < 0 ? "var(--down)" : "var(--up)", v = people(s); return (
        <button key={s} className="corow co2" onClick={() => open(s)}><Tile symbol={s} size={34} /><span className="nm"><b>{coName(s)}</b>{own(s) && <span className="own"><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12l5 5L20 7" /></svg>You own</span>}<small>{s} · {CO[s]?.kind ?? own(s)?.sector}</small></span>
          <svg className="ln" width="120" height="34" viewBox="0 0 120 34" fill="none" aria-hidden="true"><path d={path(s)} stroke={c} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>
          <span className="dv" aria-hidden="true"><i style={{ left: `${e > 0 ? 50 : 50 - w}%`, width: `${w}%`, background: c }} /></span><b className="pc" style={{ color: c }}>{signed(e)}</b><span style={{ flex: 1 }} /><span className="vw"><span className={"pill " + v.tone}>{v.word}</span></span><b className="p">{price(s).toFixed(2)}</b><Go /></button>); })}
        {every.length > 8 && <button className="showall" onClick={() => setMore(!more)}>{more ? "Show fewer" : `Show all ${every.length}`}</button>}
        {!every.length && <div className="mut" style={{ padding: "26px 8px" }}>Nothing here is going {trend} over {SPANS[m][1]}.</div>}</div></section>);
}

/** What people say online: sample posts counted, never quoted. */
function people(symbol: string) {
  const r = rng(symbol, 13), good = Math.round(38 + r() * 40), bad = Math.round((100 - good) * (0.3 + r() * 0.35));
  const week = Array.from({ length: 14 }, (_, i) => Math.max(20, Math.min(90, good - 10 + i * 0.7 + (r() - 0.5) * 16)));
  return { good, bad, week, posts: Math.round(400 + r() * 9000), more: Math.round(-30 + r() * 110), word: good >= bad * 2.5 ? "People like it" : good > bad * 1.2 ? "Mixed views" : "People doubt it", tone: good >= bad * 2.5 ? "up" : good > bad * 1.2 ? "" : "warn" };
}

/** Deterministic sample fundamentals until a data source is connected (Settings → Research sources). */
function sample(symbol: string, price: number) {
  const r = rng(symbol);
  const base = 5 + r() * 40, growth = 0.02 + r() * 0.12;
  const rev = Array.from({ length: 8 }, (_, i) => base * Math.pow(1 + growth, i));
  const epsBase = price / (20 + r() * 30) / 4;
  const eps = rev.map((_, i) => { const est = epsBase * Math.pow(1 + growth, i); return { est, act: est * (0.97 + r() * 0.09) }; });
  const pe = price / eps.slice(-4).reduce((a, e) => a + e.act, 0);
  return { rev, eps, pe, cap: price * (2e8 + r() * 6e9), cash: base * (1 + r() * 2), debt: base * r() * 0.9, equity: base * (2 + r() * 3),
    gross: 40 + r() * 40, net: 10 + r() * 40, roe: 10 + r() * 60, div: r() * 2, lo: price * (0.55 + r() * 0.2), hi: price * (1.02 + r() * 0.1), growthPct: (Math.pow(1 + growth, 4) - 1) * 100 };
}
/** The checks most apps leave out. Samples too. */
function deeper(symbol: string, f: ReturnType<typeof sample>) {
  const r = rng(symbol, 17);
  const buys = Array.from({ length: 6 }, () => Math.round(r() * 5)), sells = Array.from({ length: 6 }, () => Math.round(r() * 7));
  const big = Math.round(55 + r() * 25), staff = +(0.2 + r() * 6).toFixed(1);
  // growth the price already expects: a simple rule of thumb, P/E of 15 needs none and each point of growth is worth about 1.6
  return { buys, sells, big, staff, rest: +(100 - big - staff).toFixed(1), short: +(0.6 + r() * 5).toFixed(1), days: +(1 + r() * 3).toFixed(1), needs: Math.max(2, (f.pe - 15) / 1.6), tone: Math.round(45 + r() * 45), words: { sure: Math.round(18 + r() * 25), unsure: Math.round(5 + r() * 18) } };
}
const big = (n: number) => (n >= 1e12 ? `$${(n / 1e12).toFixed(1)}T` : `$${(n / 1e9).toFixed(0)}B`);
// Rough sample weights of a company inside the funds people hold.
const INSIDE: Record<string, Record<string, number>> = { VOO: { NVDA: 7, MSFT: 6, AAPL: 6.5, AMZN: 3.8, GOOGL: 4, META: 2.5, AVGO: 2.6, TSLA: 1.8, LLY: 1.3, JPM: 1.4, XOM: 0.9, COST: 0.8, V: 1, MA: 0.8, JNJ: 0.8, PG: 0.6, KO: 0.4, WMT: 0.8, NFLX: 0.7, AMD: 0.6, ADBE: 0.3 }, QQQ: { NVDA: 9, MSFT: 8, AAPL: 8, AMZN: 5, GOOGL: 5.5, META: 3.5, AVGO: 5.5, TSLA: 3, COST: 2.5, NFLX: 2.5, AMD: 1.8, ADBE: 0.9 } };
INSIDE.SPY = INSIDE.VOO;
const FUND: Record<string, { what: string; watch: string; from: string }> = {
  VOO: { from: "VOO", what: "One fund that owns about 500 of the largest US companies. Bigger companies get a bigger share.", watch: "A handful of tech companies now make up a large part of it, so it is less spread out than it sounds." },
  SPY: { from: "VOO", what: "One fund that owns about 500 of the largest US companies. It holds the same list as VOO.", watch: "Owning both SPY and VOO adds nothing. They are the same mix." },
  QQQ: { from: "QQQ", what: "One fund that owns the 100 largest companies on the Nasdaq that are not banks. Mostly tech.", watch: "It moves more than the whole market, both up and down." },
  TQQQ: { from: "QQQ", what: "Aims for three times the daily move of the Nasdaq 100, using borrowed money.", watch: "It resets every day. In a market that swings sideways it can lose money even when the index ends flat. It is built for days, not years." },
};

function StockDetail({ symbol, held, total, back, open, go }: { symbol: string; held: Position[]; total: number; back: () => void; open: (s: string) => void; go: (p: Page) => void }) {
  const position = held.find((x) => x.symbol === symbol), price = position?.last ?? PRICE[symbol] ?? 100;
  const f = useMemo(() => sample(symbol, price), [symbol, price]);
  const cap = useData<Limits>("/v1/limits").data?.position_pct;
  const co = CO[symbol], name = coName(symbol), kind = co?.kind ?? position?.sector ?? "";
  const weight = position ? position.value / (total || 1) : 0;
  const ask = () => { sessionStorage.setItem("talk.ask", `Tell me about ${name} (${symbol}). What should I know before I ${position ? "add more" : "buy"}?`); go("talk"); };
  const head = (
    <header className="head drag" style={{ flexDirection: "column", alignItems: "stretch", gap: 10 }}>
      <button className="linkbtn nodrag" style={{ alignSelf: "flex-start", padding: 0 }} onClick={back}>← Research</button>
      <div className="row" style={{ gap: 14 }}><Tile symbol={symbol} size={52} /><div style={{ flex: 1 }}><h1 style={{ margin: 0 }}>{name}</h1><span className="mut">{symbol} · {kind}</span></div>
        <b style={{ fontSize: 24 }}>{price.toFixed(2)}</b><Sample /><button className="btn nodrag" onClick={() => { openOnChart(symbol, true); go("chart"); }}>Open live chart</button><button className="btn nodrag" onClick={ask}>Ask Nova</button></div>
    </header>);
  const fund = FUND[symbol];
  if (fund || isFund(symbol, position?.sector)) {
    const top = Object.entries(INSIDE[fund?.from ?? "VOO"]).sort((a, b) => b[1] - a[1]).slice(0, 8), mx = top[0][1];
    return <>{head}<Stand act="think" x={48} /><div className="page"><div style={{ display: "grid", gridTemplateColumns: "minmax(0,1.3fr) minmax(0,1fr)", gap: 18 }}>
      <section className="v2card"><h2 style={{ margin: "0 0 8px" }}>Biggest companies inside</h2>{top.map(([s, w]) => <button key={s} className="mover asbtn" onClick={() => open(s)}><Tile symbol={s} size={26} /><b style={{ width: 130 }}>{coName(s)}</b><span className="bar"><i style={{ width: `${(w / mx) * 100}%`, background: "var(--bar)" }} /></span><span>{w.toFixed(1)}%</span></button>)}
        <small className="mut" style={{ marginTop: 10 }}>Rough sample weights.{symbol === "TQQQ" ? " TQQQ follows these companies through the index." : ""}</small></section>
      <div className="col" style={{ gap: 18 }}><section className="v2card"><h2 style={{ margin: "0 0 8px" }}>What it is</h2><p className="say">{fund?.what ?? "A fund that owns many companies at once."}</p></section>
        <section className="v2card"><h2 style={{ margin: "0 0 8px" }}>Watch out for</h2><p className="say">{fund?.watch ?? "Check what it holds before you add another fund like it."}</p></section>
        <section className="v2card"><h2 style={{ margin: "0 0 8px" }}>Your share</h2><p className="say">{position ? `You own ${position.qty} shares worth ${usd(position.value)}, which is ${(weight * 100).toFixed(1)}% of your money.` : "You don't own this fund."}</p></section></div>
    </div></div></>;
  }
  const d = deeper(symbol, f), pl = people(symbol);
  const q = ["Q1 25", "Q2 25", "Q3 25", "Q4 25", "Q1 26", "Q2 26", "Q3 26", "Q4 26"];
  const maxRev = Math.max(...f.rev), maxEps = Math.max(...f.eps.map((e) => Math.max(e.act, e.est))) * 1.1;
  const beats = f.eps.filter((e) => e.act >= e.est).length;
  const stats: [string, string, string][] = [["Market value", big(f.cap), "price × all shares"], ["P/E ratio", f.pe.toFixed(1), "price ÷ yearly profit per share"],
    ["EPS, last 12 months", `$${f.eps.slice(-4).reduce((a, e) => a + e.act, 0).toFixed(2)}`, "profit for each share"], ["Dividend yield", `${f.div.toFixed(2)}%`, "paid to you each year"],
    ["52-week range", `${f.lo.toFixed(0)}–${f.hi.toFixed(0)}`, price > f.hi * 0.95 ? "near the high" : "lowest to highest"], ["You own", position ? `${position.qty} shares` : "None", position ? `${usd(position.value)} · ${(weight * 100).toFixed(1)}%` : "not in your portfolio"]];
  const via = held.filter((x) => FUND[x.symbol]).map((x) => ({ s: x.symbol, v: (x.value * (INSIDE[FUND[x.symbol].from][symbol] ?? 0) * (x.symbol === "TQQQ" ? 3 : 1)) / 100 })).filter((x) => x.v > 0);
  const real = (position?.value ?? 0) + via.reduce((a, x) => a + x.v, 0);
  const peers = Object.keys(CO).filter((s) => s !== symbol && !isFund(s) && co?.rivals && co.rivals.includes(coName(s) === "Alphabet" ? "Google" : coName(s))).slice(0, 3);
  const rows = [symbol, ...peers].map((s) => { const k = sample(s, held.find((x) => x.symbol === s)?.last ?? PRICE[s] ?? 100); return { s, g: k.growthPct, n: k.net, pe: k.pe }; });
  const months = ["6m ago", "", "", "", "", "Now"], ins = Math.max(1, ...d.buys, ...d.sells), nb = d.buys.reduce((a, b) => a + b, 0), ns = d.sells.reduce((a, b) => a + b, 0);
  const risks = [f.pe > 30 && ["The price expects a lot", `At ${f.pe.toFixed(0)}× profit, one slow quarter can hurt.`], f.debt > f.cash && ["More debt than cash", "Higher interest rates would eat into profit."], cap != null && weight * 100 > cap && ["You already own a lot", `${(weight * 100).toFixed(1)}% of your money is here.`], ns > nb * 1.5 && ["Insiders sold more than they bought", "Often for personal reasons, but worth knowing."], pl.more > 50 && ["It is getting a lot of attention", "Crowded stocks can fall fast when the mood turns."], ["Strong rivals", `It competes with ${co?.rivals ?? "larger companies"}.`]].filter(Boolean).slice(0, 3) as string[][];
  const wk = pl.week.map((v, i) => `${(i / 13) * 300},${70 - ((v - 15) / 80) * 70}`).join(" ");
  return (
    <>
      {head}
      <Stand act="think" x={48} />
      <div className="page">
        <div className="grid six">{stats.map(([t, v, s]) => (
          <section key={t} className="card" style={{ padding: "14px 16px" }}><div className="mut" style={{ fontSize: 12.5 }}>{t}</div><b style={{ fontSize: 19, display: "block", marginTop: 4 }}>{v}</b><small className="mut">{s}</small></section>))}</div>
        <section className="card pad" style={{ background: "var(--accent-soft)" }}>
          <h2>Nova's take, in plain words</h2>
          <p style={{ margin: 0, lineHeight: 1.6 }}>{name} grew sales about {f.growthPct.toFixed(0)}% in a year and keeps about {f.net.toFixed(0)} cents of every dollar as profit.
            {f.debt < f.cash ? " It has more cash than debt." : " It carries more debt than cash, so watch interest costs."} You pay {f.pe.toFixed(0)}× yearly profit for each share
            {f.pe > 35 ? ", which is expensive: a slowdown could hit the price hard." : ", which is reasonable for its growth."}
            {position ? ` You own ${(weight * 100).toFixed(1)}% of your money${cap == null ? "." : weight * 100 > cap ? `, over your ${cap}% limit.` : `, inside your ${cap}% limit.`}` : ""} These figures are samples until you connect a research source.</p>
        </section>
        <div className="grid k3">
          <section className="card pad"><div className="row"><h2 style={{ flex: 1, margin: 0 }}>Revenue</h2><span className="up" style={{ fontSize: 12.5, fontWeight: 600 }}>+{f.growthPct.toFixed(0)}% in a year</span></div>
            <div className="bars" role="img" aria-label="Revenue by quarter">{f.rev.map((v, i) => <div key={i}><small>${v.toFixed(0)}B</small><i style={{ height: `${(v / maxRev) * 78}%`, background: "var(--bar)", opacity: i > 3 ? 1 : 0.45 }} /><small>{q[i]}</small></div>)}</div></section>
          <section className="card pad"><div className="row"><h2 style={{ flex: 1, margin: 0 }}>Earnings per share</h2><span className="mut" style={{ fontSize: 12 }}>● actual ○ expected</span></div>
            <div className="bars" role="img" aria-label="EPS actual versus expected">{f.eps.map((e, i) => <div key={i}><span className="dots"><b style={{ bottom: `${(e.est / maxEps) * 100}%` }} className="est" /><b style={{ bottom: `${(e.act / maxEps) * 100}%`, background: e.act >= e.est ? "var(--up)" : "var(--down)" }} /></span><small>{q[i].slice(0, 2)}</small></div>)}</div>
            <small className="mut">Beat expectations in {beats} of the last 8 quarters</small></section>
          <section className="card pad"><h2>Financial health</h2>
            {([["Cash and investments", f.cash, "var(--up)"], ["Total debt", f.debt, "var(--down)"], ["Shareholder equity", f.equity, "var(--bar)"]] as [string, number, string][]).map(([t, v, c]) => (
              <div key={t} style={{ marginBottom: 12, fontSize: 13 }}><div className="row"><span style={{ flex: 1 }}>{t}</span><b>${v.toFixed(1)}B</b></div>
                <div style={{ height: 8, borderRadius: 4, background: "var(--card2)", marginTop: 6 }}><div style={{ width: `${(v / Math.max(f.cash, f.debt, f.equity)) * 100}%`, height: "100%", borderRadius: 4, background: c }} /></div></div>))}
            <div className="grid k3" style={{ gap: 8 }}>{([["Gross margin", f.gross], ["Net margin", f.net], ["Return on equity", f.roe]] as [string, number][]).map(([t, v]) => (
              <div key={t} className="soft" style={{ textAlign: "center", padding: 10 }}><b style={{ fontSize: 17 }}>{v.toFixed(0)}%</b><div className="mut" style={{ fontSize: 11.5 }}>{t}</div></div>))}</div></section>
        </div>
        <div className="grid k3">
          <section className="card pad"><div className="row"><h2 style={{ flex: 1, margin: 0 }}>What people say</h2><span className={"pill " + pl.tone}>{pl.word}</span></div>
            <div className="split3" role="img" aria-label={`${pl.good}% positive, ${pl.bad}% negative`}><i style={{ flex: pl.good, background: "var(--h5)" }} /><i style={{ flex: 100 - pl.good - pl.bad, background: "var(--line2)" }} /><i style={{ flex: pl.bad, background: "var(--heat-down)" }} /></div>
            <div className="xlab"><span>Like it {pl.good}%</span><span>Neutral {100 - pl.good - pl.bad}%</span><span>Doubt it {pl.bad}%</span></div>
            <svg viewBox="0 0 300 74" preserveAspectRatio="none" style={{ width: "100%", height: 74, marginTop: 14 }} role="img" aria-label="Mood over 14 days"><polyline points={wk} fill="none" stroke="var(--accent)" strokeWidth="2" vectorEffect="non-scaling-stroke" /></svg>
            <small className="mut">Last 14 days · {pl.posts.toLocaleString()} posts this week, {signed(pl.more, 0)} vs last week</small></section>
          <section className="card pad"><div className="row"><h2 style={{ flex: 1, margin: 0 }}>What its leaders do with their shares</h2><span className="mut" style={{ fontSize: 12.5 }}>{nb} buys · {ns} sells</span></div>
            <div className="insider" role="img" aria-label={`${nb} insider buys and ${ns} sells in 6 months`}>{d.buys.map((b, i) => <div key={i}><span><i style={{ height: `${(b / ins) * 100}%`, background: "var(--h5)" }} /></span><span className="dn"><i style={{ height: `${(d.sells[i] / ins) * 100}%`, background: "var(--heat-down)" }} /></span><small>{months[i]}</small></div>)}</div>
            <small className="mut">Green is buying, red is selling. Buying is the stronger sign: people sell for many reasons, but they buy for one.</small></section>
          <section className="card pad"><h2>Who owns it</h2>
            <div className="split3" role="img" aria-label="Owners"><i style={{ flex: d.big, background: "var(--c1)" }} /><i style={{ flex: d.rest, background: "var(--c3)" }} /><i style={{ flex: d.staff, background: "var(--c2)" }} /></div>
            {([["Big funds", d.big, "--c1"], ["Everyday investors", d.rest, "--c3"], ["The people who run it", d.staff, "--c2"]] as [string, number, string][]).map(([t, v, c]) => <div key={t} className="line"><span className="row" style={{ gap: 8 }}><i className="key sq" style={{ background: `var(${c})` }} />{t}</span><strong>{v}%</strong></div>)}
            <div className="line"><span><b>Betting on a fall</b><small>Short sellers. Above 10% is a warning</small></span><strong>{d.short}%</strong></div></section>
        </div>
        <div className="grid k3">
          <section className="card pad"><h2>What the price already expects</h2><div className="row" style={{ alignItems: "baseline", gap: 10 }}><b style={{ fontSize: 28 }}>{d.needs.toFixed(0)}%</b><span className="mut">growth a year, for years</span></div>
            {([["Price expects", d.needs, "var(--c3)"], ["Growth last year", f.growthPct, "var(--bar)"]] as [string, number, string][]).map(([t, v, c]) => <div key={t} className="safe"><div className="row"><span style={{ flex: 1 }}>{t}</span><b>{v.toFixed(0)}%</b></div><span className="bar"><i style={{ width: `${(v / Math.max(d.needs, f.growthPct)) * 100}%`, background: c }} /></span></div>)}
            <small className="mut">{f.growthPct >= d.needs ? "It grew faster than the price needs. That leaves some room." : "It grew slower than the price needs. It has to speed up."} A rough rule of thumb.</small></section>
          <section className="card pad"><h2>How the last earnings call sounded</h2><div className="row" style={{ alignItems: "baseline", gap: 10 }}><b style={{ fontSize: 28 }}>{d.tone}</b><span className="mut">of 100 · {d.tone > 70 ? "confident" : d.tone > 55 ? "steady" : "careful"}</span></div>
            <div className="scale plain" style={{ marginTop: 14 }}><i style={{ left: `${d.tone}%` }} /></div><div className="xlab" style={{ marginTop: 6 }}><span>Careful</span><span>Confident</span></div>
            <div className="line"><span>Sure words, such as “strong”</span><strong>{d.words.sure}</strong></div><div className="line"><span>Unsure words, such as “may”</span><strong>{d.words.unsure}</strong></div></section>
          <section className="card pad"><h2>How much you really own</h2><div className="row" style={{ alignItems: "baseline", gap: 10 }}><b style={{ fontSize: 28 }}>{usd(real)}</b><span className="mut">{((real / (total || 1)) * 100).toFixed(1)}% of your money</span></div>
            <div className="line"><span>Your own shares</span><strong>{usd(position?.value ?? 0)}</strong></div>{via.map((x) => <div key={x.s} className="line"><span>Inside {x.s}</span><strong>{usd(x.v)}</strong></div>)}
            <small className="mut">{via.length ? "Your funds hold it too, so you own more than it looks. Fund weights are rough samples." : "None of your funds hold it."}</small></section>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1.4fr) minmax(0,1fr)", gap: 18 }}>
          <section className="card pad"><h2>Next to its rivals</h2>
            <table className="t rivals"><thead><tr><th>Company</th><th className="r">Sales growth</th><th className="r">Kept as profit</th><th className="r">Price ÷ profit</th></tr></thead><tbody>{rows.map((x) => <tr key={x.s}><td>{x.s === symbol ? <span className="row" style={{ gap: 10 }}><Tile symbol={x.s} size={26} /><b>{coName(x.s)}</b></span> : <button className="row asbtn" style={{ gap: 10 }} onClick={() => open(x.s)}><Tile symbol={x.s} size={26} />{coName(x.s)}</button>}</td><td className="r">{x.g.toFixed(0)}%</td><td className="r">{x.n.toFixed(0)}%</td><td className="r">{x.pe.toFixed(0)}×</td></tr>)}</tbody></table>
            {!peers.length && <small className="mut">Nova has no pages for its rivals yet.</small>}</section>
          <section className="card pad"><h2>What could go wrong</h2>{risks.map(([t, b]) => <div key={t} className="helps"><span className="pill warn">!</span><p><b>{t}.</b> {b}</p></div>)}</section>
        </div>
        {co?.money && <section className="card pad about"><div><h2>About {name}</h2><p className="say">{co.money}</p></div>
          <dl>{([["Started", co.founded], ["Home", co.home], ["Rivals", co.rivals]] as [string, string | undefined][]).filter(([, v]) => v).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl></section>}
      </div>
    </>
  );
}
