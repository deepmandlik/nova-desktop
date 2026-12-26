import { useEffect, useMemo, useRef, useState } from "react";
import { pct, Position, usd, useData } from "../api";
import { coName, inDays, isFund, plainName } from "../companies";
import { Ic, IconName } from "../components/icons";
import { Select } from "../components/Select";
import { StockLogo } from "../components/StockLogo";
import { Loading, Seg, Stats, Tabs } from "../components/ui";
import { Hit, market, ticker, useMarket } from "../market";
import { above200, calmer, Fact, facts, holdBest, ifFalls, months, Run, together } from "../quant";
import { Bars } from "../stats";
import { Go } from "../tabs";

type T = "quant" | "companies" | "sectors" | "calendar";
type Row = { s: string; n: string; sec: string; ind: string; p: number; c: number; m: number; d200: number | null; y1: number | null; pe: number | null; er: number | null; r1m: number | null; r3m: number | null };
type Screen = { rows: Row[]; insights: { total: number; up: number; down: number; above200: number; sectors: { sec: string; n: number; change: number }[] } };
type Cal = { econ: { t: number; c: string; name: string; period: string; forecast: number | null; prior: number | null; tier: number }[] };
type Quote = { symbol: string; price: number; change: number };
const BIG = ["NVDA", "AAPL", "MSFT", "AMZN", "GOOGL", "TSLA", "COST", "QQQ"];
const INDEX: [string, string, string][] = [["^GSPC", "S&P 500", "500 large US companies"], ["^NDX", "Nasdaq 100", "Mostly tech"], ["^RUT", "Small companies", "Russell 2000"], ["GC=F", "Gold", "Often rises when people worry"], ["^TNX", "10-year rate", "What the US pays to borrow"]];
const THEMES: [string, string, string[]][] = [["AI builders", "Chips and cloud that power AI", ["NVDA", "AVGO", "AMD", "MSFT"]], ["Steady payers", "Pay a dividend year after year", ["KO", "JNJ", "PG", "XOM"]], ["Card payments", "Earn a little on every payment", ["V", "MA", "JPM"]], ["New medicines", "Weight loss, cancer and more", ["LLY", "JNJ"]]];
const NONE = /^(Other|Miscellaneous)$/;
const WINDOW: Record<string, number> = { "6 months": 126, "1 year": 252, "2 years": 504 };
const tone = (n: number | null | undefined) => (n == null ? "" : n > 0 ? "up" : n < 0 ? "down" : "");
const P = ({ v, d = 1 }: { v: number | null | undefined; d?: number }) => <span className={tone(v)}>{v == null ? "—" : pct(v, d)}</span>;
const price = (n: number) => n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const mix = (r: number, k: number) => `color-mix(in srgb, var(${r >= 0 ? "--candle-up" : "--candle-down"}) ${Math.min(55, Math.round(Math.abs(r) * k))}%, var(--soft))`;
const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / (a.length || 1);

/** Daily prices for many stocks, four at a time so the Mac stays quick. */
const kept = new Map<string, Promise<Bars>>();
const daily = (s: string) => { if (!kept.has(s)) { const p = market<Bars>(`yahoo/chart?symbol=${encodeURIComponent(s)}&tf=1D`).then((x) => ({ ...x, bars: x.bars.slice(-1600) })); p.catch(() => kept.delete(s)); kept.set(s, p); setTimeout(() => kept.delete(s), 6e5); } return kept.get(s)!; };
async function many(list: string[]): Promise<Bars[]> {
  const out: (Bars | null)[] = [], q = list.map((s, i) => [s, i] as const);
  await Promise.all([0, 1, 2, 3].map(async () => { for (let x = q.shift(); x; x = q.shift()) out[x[1]] = await daily(x[0]).catch(() => null); }));
  return out.filter((x): x is Bars => !!x && x.bars.length > 60);
}
function useMany(list: string[]) {
  const key = list.join(), [s, set] = useState<{ key: string; bars: Bars[] } | null>(null);
  useEffect(() => { let live = true; many(key.split(",")).then((bars) => live && set({ key, bars })); return () => { live = false; }; }, [key]);
  return s?.key === key ? s.bars : null;
}

/** Scores and tests, every company, sectors and dates. All market numbers are live, what you own comes from this Mac. */
export function Research({ go, ask, watched, loadWatch }: { go: Go; ask: (q: string) => void; watched: string[] | null; loadWatch: () => void }) {
  const pos = useData<Position[]>("/v1/positions"), all = useMarket<Screen>("screener?market=us");
  const [tab, setTab] = useState<T>("quant"), [list, setList] = useState("auto"), [win, setWin] = useState("1 year"), [sector, setSector] = useState("all");
  useEffect(loadWatch, []); // eslint-disable-line react-hooks/exhaustive-deps
  const own = useMemo(() => Object.values((pos.data ?? []).reduce<Record<string, Position>>((a, x) => { const k = a[x.symbol]; return { ...a, [x.symbol]: k ? { ...k, qty: k.qty + x.qty, value: k.value + x.value } : x }; }, {})).sort((a, b) => b.value - a.value), [pos.data]);
  const watch = (watched ?? []).map((x) => x.replace(/^YAHOO:/, "")).filter((x) => /^[A-Z&.-]+$/.test(x)).slice(0, 10);
  const lists: Record<string, string[]> = { watch, own: own.map((x) => x.symbol).slice(0, 10), big: BIG }, cur = list !== "auto" ? list : watch.length > 2 ? "watch" : "big";
  if (pos.error) return <><Tabs title="Research" tabs={[["quant", "Quant"]]} value="quant" onChange={() => {}} /><div className="page"><div className="err" role="alert">Nova couldn't load your holdings: {pos.error}</div></div></>;
  const open = (symbol: string, name?: string) => go("company", { symbol, name: plainName(symbol, name) });
  return (
    <>
      <Tabs title="Research" tabs={[["quant", "Quant"], ["companies", "Companies"], ["sectors", "Sectors"], ["calendar", "Calendar"]]} value={tab} onChange={setTab}>
        {tab === "quant" && <><Select small label="Which stocks" value={cur} onChange={setList} options={[...(watch.length > 2 ? [{ value: "watch", label: "My watchlist" }] : []), ...(own.length > 2 ? [{ value: "own", label: "What I own" }] : []), { value: "big", label: "Big US names" }]} />
          <Select small label="How far back" value={win} onChange={setWin} options={Object.keys(WINDOW).map((x) => ({ value: x, label: x }))} /></>}
        {tab === "companies" && all.data && <Select small label="Sector" value={sector} onChange={setSector} options={[{ value: "all", label: "All sectors" }, ...[...new Set(all.data.rows.map((r) => r.sec).filter(Boolean))].sort().map((x) => ({ value: x, label: x }))]} />}
        <span className="sp" /><Find open={open} />
      </Tabs>
      {tab === "quant" ? <Quant key={cur} list={lists[cur].length ? lists[cur] : BIG} win={win} own={own} open={open} ask={ask} />
        : tab === "calendar" ? <Dates own={own} watch={watch} rows={all.data?.rows ?? []} open={open} go={go} />
          : !all.data ? (all.error ? <div className="page"><section className="v2card" role="alert"><h2>The market did not load</h2><p>{all.error}. Check your internet connection.</p><button className="btn primary" style={{ alignSelf: "flex-start" }} onClick={all.reload}>Try again</button></section></div> : <Loading />)
            : tab === "companies" ? <Companies rows={all.data.rows} own={own} sector={sector} open={open} /> : <Sectors d={all.data} own={own} pick={(s) => { setSector(s); setTab("companies"); }} />}
    </>);
}

function Find({ open }: { open: (s: string, n?: string) => void }) {
  const [q, setQ] = useState(""), [hits, setHits] = useState<Hit[] | null>(null), s = q.trim();
  useEffect(() => { if (!s) { setHits(null); return; } let live = true; const t = setTimeout(() => market<Hit[]>(`yahoo/search?q=${encodeURIComponent(s)}`).then((r) => live && setHits(r.slice(0, 7)), () => live && setHits([])), 180); return () => { live = false; clearTimeout(t); }; }, [s]);
  const pick = (h: Hit) => { setQ(""); open(h.symbol, h.name); };
  return <div className="find nodrag rfind"><Ic n="research" s={15} w={2} /><input value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && hits?.[0]) pick(hits[0]); if (e.key === "Escape") setQ(""); }} placeholder="Search a company" aria-label="Search a company" />
    {s && <div className="find-pop">{hits?.map((h) => <button key={h.symbol} onClick={() => pick(h)}><StockLogo symbol={h.symbol} size={28} /><span><b>{h.name}</b><small>{ticker(h.symbol)} · {h.exchange}</small></span></button>)}{!hits ? <p>Looking…</p> : !hits.length && <p>Nothing found for "{s}".</p>}</div>}</div>;
}

type Sort = "score" | "price" | "day" | "m1" | "m3" | "y" | "s200" | "swing" | "worst" | "beta";
const COLS: [Sort, string][] = [["price", "Price"], ["day", "Today"], ["m1", "1 month"], ["m3", "3 months"], ["y", "1 year"], ["s200", "vs 200-day"], ["swing", "Swing"], ["worst", "Worst drop"], ["beta", "Beta"]];
function Quant({ list, win, own, open, ask }: { list: string[]; win: string; own: Position[]; open: (s: string, n?: string) => void; ask: (q: string) => void }) {
  const bars = useMany(list), spy = useMany(["SPY"])?.[0] ?? null, n = WINDOW[win], [sort, setSort] = useState<Sort>("score"), [flip, setFlip] = useState(false);
  const f = useMemo(() => (bars && spy ? facts(bars, spy.bars, n) : null), [bars, spy, n]);
  const pairs = useMemo(() => { if (!bars) return null; const m = bars.map((a) => bars.map((b) => (a === b ? 1 : together(a.bars, b.bars, 126)))); return m; }, [bars]);
  if (!bars || !f || !pairs) return <div className="framewait mut" style={{ position: "static", flex: 1 }}>Loading prices for {list.length} stocks…</div>;
  if (bars.length < 2 || !spy) return <div className="page"><section className="v2card" role="alert"><h2>The prices did not load</h2><p>Check your internet connection, then open this page again.</p></section></div>;
  const nm = (s: string) => plainName(s, bars.find((b) => b.meta.symbol === s)?.meta.name), rows = [...f].sort((a, b) => ((b[sort] ?? -99) - (a[sort] ?? -99)) * (flip ? -1 : 1)), top = [...f].sort((a, b) => b.score - a.score)[0];
  const m = facts([spy], null)[0], by = (k: (x: Fact) => number) => [...f].sort((a, b) => k(b) - k(a)), up = f.filter((x) => (x.s200 ?? 0) > 0).length, m3 = by((x) => x.m3 ?? -9), sw = by((x) => x.swing ?? 0), off = by((x) => -x.off)[0];
  const list2 = pairs.flatMap((r, i) => r.slice(i + 1).map((v, j) => ({ v: v ?? 0, a: f[i].symbol, b: f[i + 1 + j].symbol }))), close = [...list2].filter((x) => !isFund(x.a) && !isFund(x.b)).sort((a, b) => b.v - a.v)[0];
  const out: [IconName, string, string][] = [["strategies", `${nm(top.symbol)} scores best`, `${top.score} of 100.${top.s200 != null ? ` It is ${pct(Math.abs(top.s200), 0, false)} ${top.s200 >= 0 ? "above" : "below"} its 200-day average.` : ""}`], ["wave", `${nm(sw[0].symbol)} moves the most`, `It swings about ${pct(sw[0].swing ?? 0, 0, false)} a year. ${nm(sw[sw.length - 1].symbol)} swings ${pct(sw[sw.length - 1].swing ?? 0, 0, false)}.`],
    ...(close && close.v > 0.3 ? [["grid", `${nm(close.a)} and ${nm(close.b)} move together`, `${close.v.toFixed(2)} out of 1. Owning both spreads your risk less.`] as [IconName, string, string]] : []), ["ind", `${nm(off.symbol)} is furthest from its high`, `${pct(Math.abs(off.off), 0, false)} below its best price of the year.`]];
  const grid = { gridTemplateColumns: `62px repeat(${bars.length}, minmax(0, 1fr))` }, mo = months(spy.bars), last = new Date(spy.bars[spy.bars.length - 1].time * 1000).toLocaleDateString("en-GB", { day: "numeric", month: "long" });
  return (
    <><div className="rq"><div className="rmid">
      <Stats rows={[["S&P 500 trend", (m.s200 ?? 0) >= 0 ? "Up" : "Down", `${pct(m.s200 ?? 0)} vs 200-day`, (m.s200 ?? 0) >= 0 ? "up" : "down"], ["Market swing", pct(facts([spy], null, 63)[0].swing ?? 0, 0, false), "A year, last 3 months"], ["Above 200-day", `${up} of ${f.length}`, "In this list"], ["Move together", mean(list2.map((x) => x.v)).toFixed(2), "Average pair, 0 to 1"], ["Best 3 months", ticker(m3[0].symbol), pct(m3[0].m3 ?? 0)], ["Weakest 3 months", ticker(m3[m3.length - 1].symbol), pct(m3[m3.length - 1].m3 ?? 0)]]} />
      <table className="t rt"><thead><tr><th>Stock</th>{COLS.map(([k, l]) => <th key={k} className={`r c-${k}`} aria-sort={sort === k ? (flip ? "ascending" : "descending") : undefined}><button onClick={() => { setFlip(sort === k && !flip); setSort(k); }}>{l}{sort === k && <Ic n={flip ? "up" : "down"} s={11} w={2.4} />}</button></th>)}<th className="r">Trend</th><th className="r"><button onClick={() => { setFlip(sort === "score" && !flip); setSort("score"); }}>Score{sort === "score" && <Ic n={flip ? "up" : "down"} s={11} w={2.4} />}</button></th></tr></thead>
        <tbody>{rows.map((x) => <tr key={x.symbol} onClick={() => open(x.symbol, nm(x.symbol))}><td><button className="lnk row"><StockLogo symbol={x.symbol} size={22} /><b>{ticker(x.symbol)}</b><span className="mut nm2">{nm(x.symbol)}</span></button></td><td className="r">{price(x.price)}</td><td className="r"><P v={x.day} d={2} /></td><td className="r"><P v={x.m1} /></td><td className="r"><P v={x.m3} /></td><td className="r"><P v={x.y} /></td><td className="r"><P v={x.s200} /></td><td className="r">{x.swing == null ? "—" : pct(x.swing, 0, false)}</td><td className="r down">{pct(x.worst, 0)}</td><td className="r c-beta">{x.beta == null ? "—" : x.beta.toFixed(2).replace("-", "−")}</td>
          <td className="r"><span className={"pill " + (x.trend === "Uptrend" ? "up" : x.trend === "Downtrend" ? "down" : "")}>{x.trend}</span></td><td className="r"><span className="score"><i><i style={{ width: `${x.score}%` }} /></i><b>{x.score}</b></span></td></tr>)}</tbody></table>
      <div className="rgrids"><section><div className="row"><h3>Who moves together</h3><span className="mut">Last 6 months, 1 is the same</span></div><div className="rheat num" style={grid} role="table" aria-label="How alike each pair of stocks moves"><span />{f.map((x) => <span key={x.symbol} className="hh">{ticker(x.symbol)}</span>)}
        {pairs.map((r, i) => [<b key={f[i].symbol}>{ticker(f[i].symbol)}</b>, ...r.map((v, j) => <span key={j} title={`${nm(f[i].symbol)} and ${nm(f[j].symbol)}`} style={{ background: `color-mix(in srgb, var(--bar) ${i === j ? 0 : Math.max(0, Math.round((v ?? 0) * 60))}%, var(--soft))` }}>{i === j ? "·" : v == null ? "—" : v.toFixed(2).replace("-", "−")}</span>)])}</div></section>
        <section><div className="row"><h3>Month by month</h3><span className="mut">Change in %</span></div><div className="rheat num" style={{ gridTemplateColumns: `62px repeat(${mo.length}, minmax(0, 1fr))` }} role="table" aria-label="Change of each stock in each month"><span />{mo.map((x) => <span key={x.m} className="hh">{new Date(x.m + "-15").toLocaleDateString("en-GB", { month: "short" }).slice(0, 3)}</span>)}
          {bars.map((b) => { const r = new Map(months(b.bars).map((x) => [x.m, x.r])); return [<b key={b.meta.symbol}>{ticker(b.meta.symbol)}</b>, ...mo.map((x) => { const v = r.get(x.m), k = v == null ? null : Math.round(v * 100); return <span key={x.m} style={{ background: v == null ? "var(--soft)" : mix(v, 330) }}>{k == null ? "—" : k > 0 ? `+${k}` : k < 0 ? `−${-k}` : "0"}</span>; })]; })}</div></section></div>
    </div>
      <aside className="coside"><section><h3>What stands out</h3>{out.map(([i, a, b]) => <div key={a} className="sout"><Ic n={i} s={17} /><span><b>{a}</b><small>{b}</small></span></div>)}</section>
        <Tests bars={bars} own={own} nm={nm} ask={ask} /></aside></div>
      <footer className="cofoot">Score: average rank in this list for momentum, trend, small swings and small drops. Past prices only, not a forecast. Daily prices to {last}.</footer></>);
}

type Out = { title: string; rows: [string, string, string?][]; note: string };
const TESTS: [string, string][] = [["best", "Hold the 3 best scores, change monthly"], ["avg", "Sell when it closes under the 200-day"], ["tech", "What if tech falls 10%?"], ["calm", "Which stock would calm my mix?"]];
/** Small tests on past prices, worked out on this Mac. */
function Tests({ bars, own, nm, ask }: { bars: Bars[]; own: Position[]; nm: (s: string) => string; ask: (q: string) => void }) {
  const [on, setOn] = useState<string | null>(null), [out, setAny] = useState<Out | null>(null), turn = useRef(0);
  async function run(id: string) {
    const n = ++turn.current, setOut = (o: Out) => { if (n === turn.current) setAny(o); }; // a slower, older test must not answer for this one
    setOn(id); setAny(null); await new Promise((r) => setTimeout(r, 30));
    const past = (r: Run | null): Out => r ? { title: `Last ${r.years.toFixed(r.years < 4.95 ? 1 : 0)} years`, rows: [["This rule", pct(r.rule, 0), tone(r.rule)], ["Just holding all of them", pct(r.hold, 0), tone(r.hold)], ["Worst drop, this rule", pct(r.ruleDrop, 0), "down"], ["Worst drop, holding", pct(r.holdDrop, 0), "down"]], note: "Fees, tax and dividends are left out. You picked these stocks knowing how they did, so real results are usually worse." } : { title: "Not enough history", rows: [], note: "Pick a list with at least 5 stocks that traded for 2 years or more." };
    const mine = async () => { const b = await many(own.map((x) => x.symbol)); return b.map((x) => ({ bars: x.bars, value: own.find((o) => o.symbol === x.meta.symbol)?.value ?? 0 })).filter((x) => x.value > 0); };
    try {
      if (id === "best") setOut(past(holdBest(bars)));
      else if (id === "avg") setOut(past(above200(bars)));
      else {
        const m = await mine(); if (!m.length) { setOut({ title: "You own nothing yet", rows: [], note: "This one needs your holdings." }); return; }
        if (id === "tech") { const [q] = await many(["QQQ"]); if (!q) throw new Error(); const l = ifFalls(m, q.bars), v = m.reduce((a, x) => a + x.value, 0); setOut({ title: "If the Nasdaq 100 falls 10%", rows: [["Your stocks and funds", usd(v)], ["You could lose about", `−${usd(Math.abs(l))}`, "down"], ["Share of what you hold", pct(l / v), "down"]], note: "From how your holdings moved with it over the last year. A real fall can be worse." }); }
        else { const c = calmer(m, bars.filter((b) => !own.some((o) => o.symbol === b.meta.symbol))); setOut(c ? { title: `${nm(c.symbol)}, if you moved 5% into it`, rows: [["Your mix swings now", `${pct(c.from, 1, false)} a year`], ["With it", `${pct(c.to, 1, false)} a year`, "up"]], note: "Only stocks in this list that you do not own. Calm is not the same as good. Read about it first." } : { title: "None of these would", rows: [], note: "Every stock you do not own in this list swings as much as your mix, or more. Try another list." }); }
      }
    } catch { setOut({ title: "The prices did not load", rows: [], note: "Check your internet connection and try again." }); }
  }
  return <section className="tests"><h3>Test an idea</h3><p className="mut">Nova runs it on past prices and shows the result.</p>{TESTS.map(([id, t]) => <div key={id}><button className="btn wide" aria-expanded={on === id} onClick={() => (on === id ? setOn(null) : run(id))}><span>{t}</span><Ic n={on === id ? "up" : "play"} s={14} w={2} /></button>
    {on === id && <div className="tout" role="status">{!out ? <span className="mut">Working it out…</span> : <><b>{out.title}</b>{out.rows.length > 0 && <dl>{out.rows.map(([a, b, c]) => <div key={a}><dt>{a}</dt><dd className={c}>{b}</dd></div>)}</dl>}<small>{out.note}</small>{out.rows.length > 0 && <button className="lnk" onClick={() => ask(`I tested this on past prices: ${t} ${out.title}. ${out.rows.map(([a, b]) => `${a} ${b}`).join(", ")}. What should I learn from it, and what could mislead me?`)}>Ask Nova what it means</button>}</>}</div>}</div>)}</section>;
}

type Move = "all" | "up" | "down";
const SPANS: ["r1m" | "r3m" | "y1", string][] = [["r1m", "1 month"], ["r3m", "3 months"], ["y1", "1 year"]];
function Companies({ rows, own, sector, open }: { rows: Row[]; own: Position[]; sector: string; open: (s: string, n?: string) => void }) {
  const [move, setMove] = useState<Move>("all"), [k, setK] = useState<"r1m" | "r3m" | "y1">("r3m"), [size, setSize] = useState("10"), [n, setN] = useState(40);
  const has = new Set(own.map((x) => x.symbol)), row = new Map(rows.map((r) => [r.s, r])), set = rows.filter((r) => r.m >= Number(size) * 1e9 && (sector === "all" || r.sec === sector) && r[k] != null), ok = set.filter((r) => move === "all" || (move === "up" ? r[k]! > 0 : r[k]! < 0));
  const show = [...ok].sort((a, b) => (move === "all" ? b.m - a.m : move === "up" ? b[k]! - a[k]! : a[k]! - b[k]!));
  const mine = own.flatMap((x) => (row.has(x.symbol) ? [row.get(x.symbol)!] : [])).sort((a, b) => Math.abs(b.r1m ?? 0) - Math.abs(a.r1m ?? 0)).slice(0, 4);
  const have = new Set(mine.length ? own.flatMap((x) => row.get(x.symbol)?.sec ?? []) : []), gaps = [...new Map(rows.filter((r) => r.sec && !NONE.test(r.sec) && !have.has(r.sec)).map((r) => [r.sec, r])).keys()].map((s) => rows.filter((r) => r.sec === s).sort((a, b) => b.m - a.m)[0]).sort((a, b) => b.m - a.m).slice(0, 4);
  useEffect(() => setN(40), [move, k, size, sector]);
  return <div className="rq"><div className="rmid"><div className="cotool"><Seg items={[["all", "Biggest"], ["up", "Going up"], ["down", "Going down"]] as [Move, string][]} value={move} onChange={setMove} /><Seg items={SPANS} value={k} onChange={setK} /><Select small label="Size" value={size} onChange={setSize} options={[{ value: "200", label: "Very large" }, { value: "10", label: "Large and up" }, { value: "0", label: "Any size" }]} /><span className="sp" /><span className="mut">{ok.length.toLocaleString("en-US")} companies</span></div>
    <table className="t rt"><thead><tr><th>Company</th><th>Business</th><th className="r">Price</th><th className="r">Today</th><th className="r">1 month</th><th className="r">3 months</th><th className="r">1 year</th><th className="r">vs 200-day</th><th className="r">P/E</th></tr></thead>
      <tbody>{show.slice(0, n).map((r) => <tr key={r.s} onClick={() => open(r.s, r.n)}><td><button className="lnk row"><StockLogo symbol={r.s} size={22} /><b>{r.s}</b><span className="mut nm2">{plainName(r.s, r.n)}</span>{has.has(r.s) && <span className="pill">You own it</span>}</button></td><td className="mut ell">{r.ind || r.sec}</td><td className="r">{price(r.p)}</td><td className="r"><P v={r.c / 100} d={2} /></td>{(["r1m", "r3m", "y1"] as const).map((x) => <td key={x} className="r"><P v={r[x] == null ? null : r[x]! / 100} /></td>)}<td className="r"><P v={r.d200 == null ? null : r.d200 / 100} /></td><td className="r">{r.pe && r.pe > 0 ? r.pe.toFixed(1) : "—"}</td></tr>)}</tbody></table>
    {show.length > n && <button className="btn" style={{ margin: "12px auto 18px" }} onClick={() => setN(n + 60)}>Show more</button>}{!show.length && <p className="mut" style={{ padding: 20 }}>No company fits these filters.</p>}</div>
    <aside className="coside">{mine.length > 0 && <section><h3>Biggest moves in what you own</h3><p className="mut">Last month</p>{mine.map((r) => <Line key={r.s} r={r} v={r.r1m} note={r.ind || r.sec} open={open} />)}</section>}
      {gaps.length > 0 && have.size > 0 && <section><h3>Sectors you own nothing in</h3><p className="mut">The biggest company in each. Places to read, not trade ideas.</p>{gaps.map((r) => <Line key={r.s} r={r} v={r.y1} note={r.sec} open={open} />)}</section>}
      <section><h3>Themes</h3><p className="mut">Average change, last month</p>{THEMES.map(([t, d, s]) => { const v = s.flatMap((x) => row.get(x)?.r1m ?? []); return <div key={t} className="theme"><div className="row"><span><b>{t}</b><small>{d}</small></span><b><P v={v.length ? mean(v) / 100 : null} /></b></div><div className="row">{s.map((x) => <button key={x} title={coName(x)} aria-label={`Open ${coName(x)}`} onClick={() => open(x)}><StockLogo symbol={x} size={26} /></button>)}</div></div>; })}</section></aside></div>;
}
const Line = ({ r, v, note, open }: { r: Row; v: number | null; note: string; open: (s: string, n?: string) => void }) => <button className="rline" onClick={() => open(r.s, r.n)}><StockLogo symbol={r.s} size={28} /><span><b>{plainName(r.s, r.n)}</b><small>{note}</small></span><b><P v={v == null ? null : v / 100} /></b></button>;

const SAME: Record<string, string> = { Tech: "Technology", Health: "Health Care", Staples: "Consumer Staples", Financials: "Finance" };
function Sectors({ d, own, pick }: { d: Screen; own: Position[]; pick: (s: string) => void }) {
  const q = useMarket<Quote[]>(`yahoo/quotes?symbols=${INDEX.map(([s]) => encodeURIComponent(s)).join()}`), sec = new Map(d.rows.map((r) => [r.s, r.sec])), total = own.reduce((a, x) => a + x.value, 0) || 1, i = d.insights;
  const w = (r: Row[], k: "c" | "r1m" | "r3m" | "y1") => { const x = r.filter((y) => y[k] != null), s = x.reduce((a, y) => a + y.m, 0); return s ? x.reduce((a, y) => a + (y[k]! / 100) * y.m, 0) / s : null; };
  const rows = i.sectors.filter((s) => s.n >= 10 && !NONE.test(s.sec)).map((s) => { const r = d.rows.filter((x) => x.sec === s.sec); return { s: s.sec, n: r.length, c: w(r, "c"), m1: w(r, "r1m"), m3: w(r, "r3m"), y: w(r, "y1"), top: [...r].sort((a, b) => b.m - a.m).slice(0, 3), mine: own.filter((x) => (sec.get(x.symbol) ?? SAME[x.sector ?? ""] ?? x.sector) === s.sec).reduce((a, x) => a + x.value, 0) / total }; }).sort((a, b) => (b.m3 ?? -9) - (a.m3 ?? -9));
  return <div className="rq"><div className="rmid"><Stats rows={[["Stocks rising today", pct(i.up / i.total, 0, false), `${i.up.toLocaleString("en-US")} of ${i.total.toLocaleString("en-US")}`], ["Above 200-day", `${i.above200}%`, i.above200 >= 60 ? "Most of the market is strong" : i.above200 >= 40 ? "About half is strong" : "Most of the market is weak"], ["Best 3 months", rows[0].s, pct(rows[0].m3 ?? 0)], ["Weakest 3 months", rows[rows.length - 1].s, pct(rows[rows.length - 1].m3 ?? 0)]]} />
    <table className="t rt sect"><thead><tr><th>Sector</th><th>Biggest companies</th><th className="r">Companies</th><th className="r">Today</th><th className="r">1 month</th><th className="r">3 months</th><th className="r">1 year</th><th className="r">You own</th></tr></thead>
      <tbody>{rows.map((r) => <tr key={r.s} onClick={() => pick(r.s)}><td><button className="lnk"><b>{r.s}</b></button></td><td><span className="row" style={{ gap: 5 }}>{r.top.map((x) => <StockLogo key={x.s} symbol={x.s} size={22} />)}</span></td><td className="r">{r.n}</td>{[[r.c, 1500], [r.m1, 500], [r.m3, 260], [r.y, 110]].map(([v, k], j) => <td key={j} className="r"><span className="cell" style={{ background: v == null ? undefined : mix(v, k!) }}>{v == null ? "—" : pct(v)}</span></td>)}<td className="r">{r.mine > 0 ? <b>{pct(r.mine, 1, false)}</b> : <span className="mut">None</span>}</td></tr>)}</tbody></table></div>
    <aside className="coside"><section><h3>Today</h3>{INDEX.map(([s, t, n]) => { const x = q.data?.find((y) => y.symbol === s); return <div key={s} className="rline"><span><b>{t}</b><small>{n}</small></span><span className="r"><b className="num">{x ? price(x.price) + (s === "^TNX" ? "%" : "") : "—"}</b><small><P v={x ? x.change / 100 : null} d={2} /></small></span></div>; })}{q.error && <p className="mut">The prices did not load.</p>}</section>
      <section><h3>How to read this</h3><p className="mut">Bigger companies count more in each number. "You own" is the share of your stocks and funds, from sample holdings.</p></section></aside></div>;
}

function Dates({ own, watch, rows, open, go }: { own: Position[]; watch: string[]; rows: Row[]; open: (s: string, n?: string) => void; go: Go }) {
  const cal = useMarket<Cal>("calendar"), now = Date.now() / 1000, has = new Set(own.map((x) => x.symbol)), like = new Set([...has, ...watch]), fmt = (t: number, o: Intl.DateTimeFormatOptions) => new Date(t * 1000).toLocaleDateString("en-GB", o);
  const er = rows.filter((r) => like.has(r.s) && r.er && r.er > now - 43200).sort((a, b) => a.er! - b.er!), big = rows.filter((r) => r.er && r.er > now - 43200 && r.er < inDays(30).getTime() / 1000).sort((a, b) => b.m - a.m).slice(0, 8).sort((a, b) => a.er! - b.er!), econ = (cal.data?.econ ?? []).filter((e) => e.c === "US" && e.tier >= 2 && e.t > now).slice(0, 14);
  const Day = ({ t }: { t: number }) => <span className="day"><b>{fmt(t, { day: "numeric" })}</b>{fmt(t, { month: "short" })}</span>, days = (t: number) => { const n = Math.max(0, Math.round((t - now) / 86400)); return n === 0 ? "Today" : n === 1 ? "Tomorrow" : `In ${n} days`; };
  const Er = ({ r }: { r: Row }) => <button className="rline" onClick={() => open(r.s, r.n)}><Day t={r.er!} /><StockLogo symbol={r.s} size={28} /><span><b>{plainName(r.s, r.n)}</b><small>{days(r.er!)}</small></span>{has.has(r.s) && <span className="pill">You own it</span>}</button>;
  return <div className="rcal"><section><h3>Earnings of your companies</h3><p className="mut">What you own, and your watchlist</p>{er.map((r) => <Er key={r.s} r={r} />)}{!er.length && <p className="mut">{rows.length ? "No dates yet." : "Loading…"}</p>}</section>
    <section><h3>Big companies, next 30 days</h3><p className="mut">The largest that report</p>{big.map((r) => <Er key={r.s} r={r} />)}{!big.length && <p className="mut">{rows.length ? "No large company reports in the next 30 days." : "Loading…"}</p>}</section>
    <section><h3>US reports</h3><p className="mut">The ones that can move the market</p>{econ.map((e, i) => <div key={i} className="rline"><Day t={e.t} /><span><b>{e.name}</b><small>{new Date(e.t * 1000).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}{e.prior != null ? `, last time ${e.prior}` : ""}{e.forecast != null ? `, expected ${e.forecast}` : ""}</small></span>{e.tier >= 3 && <span className="pill warn">Big one</span>}</div>)}{!econ.length && <p className="mut">{cal.error ? "The calendar did not load." : cal.data ? "Nothing big in the next days." : "Loading…"}</p>}<button className="btn" style={{ marginTop: 14 }} onClick={() => go("news")}>Full calendar in News</button></section></div>;
}
