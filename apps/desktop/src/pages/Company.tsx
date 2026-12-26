import { useEffect, useMemo, useState } from "react";
import { Limits, pct, Plans, Position, Summary, usd, useData } from "../api";
import { oneCompany, plainName } from "../companies";
import { Comet } from "../components/Comet";
import { Ic } from "../components/icons";
import { LiveChart, Span } from "../components/LiveChart";
import { StockLogo } from "../components/StockLogo";
import { Seg } from "../components/ui";
import { ideaTitle } from "../ideas";
import { market, ticker, useMarket } from "../market";
import { Bars, beta, change, read, rsi, swing, worst } from "../stats";
import { Go } from "../tabs";

type Details = { name: string; type: string; exchange: string; currency: string; state: string; change: number; changePct: number; volume: number; avgVolume: number; cap: number | null; pe: number | null; yield: number | null; low: number; high: number; next: number | null; perf: { id: string; pct: number }[] };
type News = { stories: { id: string; title: string; link: string; t: number; source: string }[] };
const PERF: Record<string, string> = { "1W": "1 week", "1M": "1 month", "3M": "3 months", "6M": "6 months", YTD: "This year", "1Y": "1 year" };
const big = (n: number) => { const [d, u] = n >= 1e12 ? [1e12, "T"] : n >= 1e9 ? [1e9, "B"] : n >= 1e6 ? [1e6, "M"] : n >= 1e3 ? [1e3, "K"] : [1, ""]; return `${(n / Number(d)).toFixed(n >= 1e12 ? 2 : 1)}${u}`; };
const SIGN: Record<string, string> = { USD: "$", INR: "₹", EUR: "€", GBP: "£", JPY: "¥" };
const ago = (t: number) => { const m = Math.max(1, Math.round((Date.now() / 1000 - t) / 60)); return m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)}h ago` : `${Math.round(m / 1440)} day${m < 2160 ? "" : "s"} ago`; };
const tone = (n: number | null | undefined) => (n == null ? "" : n >= 0 ? "up" : "down");
const names = (s: string) => (/\.(NS|BO)$/.test(s) ? ["RELIANCE.NS", "HDFCBANK.NS", "TCS.NS", "INFY.NS"] : ["MSFT", "AAPL", "GOOGL", "AMZN"]).filter((x) => x !== s).slice(0, 3);

/** Everything about one company, in its own tab. Prices and facts are live, what you own comes from this Mac. */
export function Company({ symbol, name, go, ask, watched, star }: { symbol: string; name?: string; go: Go; ask: (q: string) => void; watched: boolean | null; star: () => void }) {
  const q = encodeURIComponent(symbol), facts = useMarket<Details>(`nova/details?s=${q}`), hist = useMarket<Bars>(`yahoo/chart?symbol=${q}&tf=1D`), news = useMarket<News>(`news?symbol=${q}`), spy = useMarket<Bars>(`yahoo/chart?symbol=${/\.(NS|BO)$/.test(symbol) ? "%5ENSEI" : "SPY"}&tf=1D`);
  const [span, setSpan] = useState<Span>("1Y"), [starred, setStarred] = useState<boolean | null>(null), [others, setOthers] = useState<Bars[]>([]);
  useEffect(() => { if (watched != null) setStarred(watched); }, [watched]);
  useEffect(() => { let live = true; setOthers([]); Promise.all(names(symbol).map((s) => market<Bars>(`yahoo/chart?symbol=${encodeURIComponent(s)}&tf=1D`).catch(() => null))).then((r) => live && setOthers(r.filter((x): x is Bars => !!x))); return () => { live = false; }; }, [symbol]);
  const pos = useData<Position[]>("/v1/positions"), sum = useData<Summary>("/v1/summary"), lim = useData<Limits>("/v1/limits"), plans = useData<Plans>("/v1/plans");
  const theme = document.documentElement.dataset.theme ?? "light";
  const d = facts.data, bars = hist.data?.bars ?? null, digits = hist.data?.meta.precision ?? 2, cur = SIGN[d?.currency ?? "USD"] ?? "";
  const f = (n: number) => n.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
  const m = useMemo(() => (bars?.length ? { read: read(bars, f), beta: spy.data ? beta(bars, spy.data.bars) : null, worst: worst(bars), rsi: rsi(bars) } : null), [bars, spy.data]); // eslint-disable-line react-hooks/exhaustive-deps
  const price = hist.data?.meta.price ?? bars?.[bars.length - 1]?.close, short = plainName(symbol, name ?? d?.name ?? hist.data?.meta.name), t = ticker(symbol);
  if (hist.error && facts.error) return <div className="page"><section className="v2card" role="alert"><h2>{t} did not load</h2><p>{hist.error}. Check your internet connection and try again.</p><button className="btn primary" style={{ alignSelf: "flex-start" }} onClick={() => { hist.reload(); facts.reload(); }}>Try again</button></section></div>;
  const mine = (pos.data ?? []).filter((p) => p.symbol === symbol || p.symbol === t), qty = mine.reduce((a, p) => a + p.qty, 0), value = mine.reduce((a, p) => a + p.value, 0), share = sum.data?.total ? value / sum.data.total : 0, cap = (lim.data?.position_pct ?? Infinity) / 100;
  const over = share > cap && oneCompany(t, mine[0]?.sector), idea = plans.data?.plans.find((p) => p.symbol === t && p.status === "new");
  const days = d?.next ? Math.round((d.next - Date.now() / 1000) / 86400) : null;
  const stats: [string, string, string][] = [["Company value", d?.cap ? cur + big(d.cap) : "—", d?.cap ? (d.cap >= 2e11 ? "Very large" : d.cap >= 1e10 ? "Large" : d.cap >= 2e9 ? "Medium" : "Small") : "Not for this one"], ["Price to earnings", d?.pe ? d.pe.toFixed(1) : "—", d?.pe ? "Price for 1 of profit" : "No profit to compare"], ["Dividend", d?.yield ? `${d.yield.toFixed(2)}%` : "None", d?.yield ? "A year" : "Pays nothing"],
    ["Next earnings", d?.next ? new Date(d.next * 1000).toLocaleDateString("en-GB", { day: "numeric", month: "short" }) : "—", days != null && days >= 0 ? (days === 0 ? "Today" : `In ${days} day${days === 1 ? "" : "s"}`) : "No date yet"], ["Volume today", d?.volume ? big(d.volume) : "—", d?.avgVolume ? `Usual is ${big(d.avgVolume)}` : ""],
    ["Year low to high", d?.high ? `${f(d.low).replace(/\.\d+$/, "")} – ${f(d.high).replace(/\.\d+$/, "")}` : "—", d?.high && price ? (price >= d.high * 0.995 ? "At its high now" : `Now ${Math.round((1 - price / d.high) * 100)}% below the high`) : ""]];
  const rows = [hist.data, ...others].filter((x): x is Bars => !!x?.bars.length);
  const openNews = (link: string) => { if (/^https:\/\//.test(link)) window.open(link, "_blank", "noopener"); };
  return (
    <div className="co">
      <header className="cohead"><StockLogo symbol={symbol} size={42} /><div className="nm"><h1>{short}</h1><span className="mut">{t}{d?.exchange ? ` · ${d.exchange.replace(/GS$|GM$|CM$/, "")}` : ""}</span></div>
        <div className="px num">{price != null && <><b>{f(price)}</b>{d && <span className={tone(d.change)}>{d.change >= 0 ? "+" : "−"}{f(Math.abs(d.change))} ({pct(d.changePct / 100, 2)})</span>}<small>{d ? (d.state === "REGULAR" ? "Market open" : /PRE/.test(d.state) ? "Before the market opens" : /POST/.test(d.state) ? "After hours" : "Market closed") : ""}</small></>}</div>
        <span className="sp" />
        <button className="btn ic" onClick={() => go("chart", { symbol, act: "alert" })}><Ic n="bell" s={15} />Alert</button>
        <button className="btn ic" aria-pressed={!!starred} onClick={() => { setStarred((x) => !x); star(); }}><Ic n={starred ? "check" : "plus"} s={15} />{starred ? "In watchlist" : "Watchlist"}</button>
        <button className="btn" onClick={() => ask(`Tell me about ${short} (${t}). What does it do, how is it doing, and what could go wrong?`)}>Ask Nova</button>
        <button className="btn primary ic" onClick={() => go("chart", { symbol })}>Open chart<Ic n="open" s={15} /></button></header>
      <div className="cobody"><div className="comid">
        <div className="stats">{stats.map(([a, b, c]) => <div key={a}><span>{a}</span><b>{d ? b : "…"}</b><small>{d ? c : ""}</small></div>)}</div>
        <div className="cotool"><Seg items={(["1M", "3M", "6M", "1Y", "5Y"] as Span[]).map((r) => [r, r])} value={span} onChange={setSpan} /><span className="sp" /><span className="lg"><i style={{ background: "var(--amber)" }} />50-day average</span></div>
        <div className="cochart">{bars ? <LiveChart bars={bars} span={span} theme={theme} precision={digits} label={`${short} daily prices, ${span}`} /> : <p className="mut framewait">{hist.error ? "The prices did not load." : "Loading the chart…"}</p>}</div>
        <div className="stats perf">{(d?.perf ?? []).map((x) => <div key={x.id}><span>{PERF[x.id] ?? x.id}</span><b className={tone(x.pct)}>{pct(x.pct / 100)}</b></div>)}</div>
        <div className="colow">
          <section><h3>Latest news</h3>{news.data?.stories.slice(0, 5).map((s) => <button key={s.id} onClick={() => openNews(s.link)}><b>{s.title}</b><small>{s.source} · {ago(s.t)}</small></button>)}{news.data && !news.data.stories.length && <p className="mut">No news about {short} right now.</p>}{!news.data && <p className="mut">{news.error ? "The news did not load." : "Loading…"}</p>}</section>
          <section><h3>Next to other big names</h3><table className="t"><thead><tr><th>Stock</th><th className="r">Price</th><th className="r">3 months</th><th className="r">1 year</th><th className="r">Swing</th></tr></thead>
            <tbody>{rows.map((r) => { const s = r.meta.symbol, l = r.bars[r.bars.length - 1].close, a = change(r.bars, 63), y = change(r.bars, 252), v = swing(r.bars); return <tr key={s} onClick={() => s !== symbol && go("company", { symbol: s, name: plainName(s, r.meta.name) })} style={{ cursor: s === symbol ? "default" : "pointer" }}><td>{s === symbol ? <span className="row"><StockLogo symbol={s} size={22} /><b>{ticker(s)}</b></span> : <button className="lnk row"><StockLogo symbol={s} size={22} /><b>{ticker(s)}</b></button>}</td><td className="r">{l.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td><td className={"r " + tone(a)}>{a == null ? "—" : pct(a)}</td><td className={"r " + tone(y)}>{y == null ? "—" : pct(y)}</td><td className="r">{v == null ? "—" : pct(v, 0, false)}</td></tr>; })}</tbody></table></section>
        </div>
      </div>
      <aside className="coside">
        <section><div className="csay"><Comet size={50} /><h3>{m?.read?.title ?? (hist.error ? "I need prices to read this one." : bars ? "Too new for me to read yet." : "Reading the chart…")}</h3></div>
          <ul>{m?.read?.points.map((p) => <li key={p.t} className={p.ok ? "up" : "down"}><Ic n={p.ok ? "check" : "x"} s={15} w={2.4} /><span>{p.t}</span></li>)}</ul>
          <div className="row"><button className="btn" onClick={() => go("chart", { symbol, analyse: true })}>Mark it on the chart</button><button className="btn" onClick={() => go("chart", { symbol, act: "trade" })}>Plan a trade</button></div></section>
        <section><div className="row"><h3>What you own</h3><span className="pill warn">Sample data</span></div>
          {qty ? <dl><div><dt>Shares</dt><dd>{qty}</dd></div><div><dt>Value</dt><dd>{usd(value)}</dd></div><div><dt>Of your money</dt><dd className={over ? "down" : ""}>{pct(share, 1, false)}{Number.isFinite(cap) ? `, limit is ${cap * 100}%` : ""}</dd></div></dl> : <p className="mut">You do not own {short}.</p>}
          {idea && <button className="btn wide" onClick={() => go("orders", { idea: idea.id })}>See the idea: {ideaTitle(idea)}</button>}</section>
        <section><h3>How it moves</h3><dl><div><dt>Against the market</dt><dd>{m?.beta == null ? "—" : `${m.beta.toFixed(1)} times as much`}</dd></div><div><dt>Worst drop this year</dt><dd className="down">{m ? pct(m.worst, 0) : "—"}</dd></div><div><dt>RSI, 14 days</dt><dd>{m?.rsi == null ? "—" : `${Math.round(m.rsi)}, ${m.rsi > 70 ? "very high" : m.rsi < 30 ? "very low" : "in the middle"}`}</dd></div></dl></section>
      </aside></div>
      <footer className="cofoot">Live prices and company facts, some up to 15 minutes late. Charts by TradingView. Not advice.</footer>
    </div>);
}
