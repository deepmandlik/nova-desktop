import { AreaSeries, BarSeries, CandlestickSeries, ColorType, createChart, HistogramSeries, IChartApi, ISeriesApi, LineSeries, PriceScaleMode } from "lightweight-charts";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api, Call, errCode, Position, useData } from "../api";
import { sampleBars } from "../bars";
import { coName } from "../companies";
import { Drawing, Drawings, Tool } from "../components/Drawings";
import { Rich } from "../components/Rich";
import { Select } from "../components/Select";
import { Tile } from "../components/ui";

type Bars = ReturnType<typeof sampleBars>;

/** Weekly and monthly candles, built from the daily ones. */
export function group(bars: Bars, tf: Tf): Bars {
  if (tf === "1D") return bars;
  const key = (t: number) => { const d = new Date(t * 1000); return tf === "1M" ? `${d.getUTCFullYear()}-${d.getUTCMonth()}` : String(Math.floor((t / 86400 + 3) / 7)); };
  const out: Bars = []; let k = "";
  for (const b of bars) {
    const n = key(b.time as unknown as number), l = out[out.length - 1];
    if (n !== k) { k = n; out.push({ ...b }); } else { l.high = Math.max(l.high, b.high); l.low = Math.min(l.low, b.low); l.close = b.close; l.vol += b.vol; }
  }
  return out;
}
/** Wilder's RSI, 14 candles. */
export function rsi(c: number[], n = 14): (number | null)[] {
  let g = 0, l = 0;
  return c.map((x, i) => {
    if (!i) return null;
    const d = x - c[i - 1], u = Math.max(d, 0), w = Math.max(-d, 0);
    if (i <= n) { g += u / n; l += w / n; if (i < n) return null; } else { g = (g * (n - 1) + u) / n; l = (l * (n - 1) + w) / n; }
    return l === 0 ? 100 : 100 - 100 / (1 + g / l);
  });
}

type Alert = { id: string; symbol: string; op: "above" | "below"; price: number; by: "nova" | "you"; on: boolean };
type Panel = "watch" | "screener" | "nova";
type Tf = "1D" | "1W" | "1M";
type Look = "candles" | "bars" | "line" | "area";
const TOOLS: [Tool, string, string][] = [["cursor", "Pointer", "M12 4v16M4 12h16"], ["trend", "Trend line: click start, then end", "M5.5 18.5L18.5 5.5M4 20a1.6 1.6 0 1 0 0-.01M20 4a1.6 1.6 0 1 0 0-.01"], ["level", "Price level: click a price", "M3 12h6M15 12h6M12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z"], ["box", "Box: click two corners", "M4 6h16v12H4z"], ["measure", "Measure: click two points", "M3 15l12-12 6 6L9 21zM7 11l2 2M10 8l3 3M13 5l2 2"]];
const Ic = ({ d }: { d: string }) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>;

/** Laid out like Wickline: timeframes and chart type on top, drawing tools on the left, lists on the right, volume and RSI below the price. */
export function ChartPage() {
  const pos = useData<Position[]>("/v1/positions");
  const calls = useData<Call[]>("/v1/calls");
  const saved = useData<{ value: Alert[] | null }>("/v1/settings/alerts");
  const [sym, setSym] = useState("AVGO");
  const [panel, setPanel] = useState<Panel>("watch");
  const [full, setFull] = useState(false);
  const [ind, setInd] = useState({ ema20: true, ema50: true, ob: true, vol: true, rsi: true });
  const [tf, setTf] = useState<Tf>("1D");
  const [look, setLook] = useState<Look>("candles");
  const [log, setLog] = useState(false);
  const [side, setSide] = useState(true);
  const [find, setFind] = useState("");
  const [menu, setMenu] = useState(false);
  const [bells, setBells] = useState(false);
  const [tool, setTool] = useState<Tool>("cursor");
  const [picked, setPicked] = useState<string | null>(null);
  const [live, setLive] = useState<{ chart: IChartApi; series: ISeriesApi<never>; bars: Bars } | null>(null);
  const [hover, setHover] = useState<Bars[number] | null>(null);
  const drawn = useData<{ value: Record<string, Drawing[]> | null }>("/v1/settings/drawings");
  const [draw, setDraw] = useState<Record<string, Drawing[]>>({});
  useEffect(() => { if (drawn.data?.value) setDraw(drawn.data.value); }, [drawn.data]);
  const [err, setErr] = useState("");
  const pointer = useCallback(() => setTool("cursor"), []);
  const [theme, setTheme] = useState(document.documentElement.dataset.theme);
  useEffect(() => { const w = new MutationObserver(() => setTheme(document.documentElement.dataset.theme)); w.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] }); return () => w.disconnect(); }, []);
  useEffect(() => {
    if (!menu && !bells) return;
    const off = (e: PointerEvent) => { if (!(e.target as Element).closest?.(".tv-drop")) { setMenu(false); setBells(false); } };
    addEventListener("pointerdown", off, true); return () => removeEventListener("pointerdown", off, true);
  }, [menu, bells]);
  const findBox = useRef<HTMLInputElement>(null);
  const [alertForm, setAlertForm] = useState<{ op: "above" | "below"; price: string } | null>(null);
  const [ask, setAsk] = useState<{ busy: boolean; text?: string; err?: string }>({ busy: false });
  const box = useRef<HTMLDivElement>(null);
  const alerts = useMemo(() => saved.data?.value ?? [], [saved.data]);
  const mine = draw[sym] ?? [];
  const keep = (d: Drawing[]) => { const next = { ...draw, [sym]: d }; setDraw(next); setPicked(null); api.put("/v1/settings/drawings", { value: next }).then(() => setErr("")).catch(() => setErr("Your drawing could not be saved.")); };
  const last = pos.data?.find((p) => p.symbol === sym)?.last ?? calls.data?.find((c) => c.symbol === sym)?.entry ?? 100;
  const bars = useMemo(() => group(sampleBars(sym, last), tf), [sym, last, tf]);
  useEffect(() => { setPicked(null); setHover(null); }, [sym, tf]);
  const call = calls.data?.find((c) => c.symbol === sym && c.status === "new");
  const watch = useMemo(() => (pos.data ?? []).map((p) => ({ symbol: p.symbol, last: p.last, chg: (p.last / p.avg_cost - 1) * 100, tag: "Holding" })), [pos.data]);
  const screener = useMemo(() => (calls.data ?? []).filter((c) => c.status === "new").map((c) => ({ symbol: c.symbol, last: c.entry, chg: 0, tag: c.strategy ?? "Nova" })), [calls.data]);
  const o = hover ?? bars[bars.length - 1], was = bars[bars.findIndex((b) => b.time === o.time) - 1]?.close ?? o.open, move = o.close - was;

  const saveAlerts = async (next: Alert[]) => { try { await api.put("/v1/settings/alerts", { value: next }); setErr(""); saved.reload(); } catch { setErr("Your alert could not be saved."); } };
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") { if (menu || bells) { setMenu(false); setBells(false); } else if (full) setFull(false); } };
    addEventListener("keydown", k); return () => removeEventListener("keydown", k);
  }, [full, menu, bells]);

  useEffect(() => {
    if (!box.current) return;
    const css = getComputedStyle(document.documentElement);
    const v = (k: string) => css.getPropertyValue(k).trim();
    const chart = createChart(box.current, {
      autoSize: true, layout: { background: { type: ColorType.Solid, color: v("--card") }, textColor: v("--mut"), attributionLogo: false, panes: { separatorColor: v("--line"), separatorHoverColor: v("--hover") } },
      grid: { vertLines: { color: v("--line") }, horzLines: { color: v("--line") } }, rightPriceScale: { borderColor: v("--line") }, timeScale: { borderColor: v("--line") },
    });
    const up = v("--candle-up"), dn = v("--candle-down");
    const s = (look === "candles" ? chart.addSeries(CandlestickSeries, { upColor: up, downColor: dn, wickUpColor: up, wickDownColor: dn, borderVisible: false }) : look === "bars" ? chart.addSeries(BarSeries, { upColor: up, downColor: dn })
      : look === "line" ? chart.addSeries(LineSeries, { color: v("--accent"), lineWidth: 2 }) : chart.addSeries(AreaSeries, { lineColor: v("--accent"), topColor: v("--accent") + "40", bottomColor: v("--accent") + "05", lineWidth: 2 })) as ISeriesApi<never>;
    s.setData((look === "line" || look === "area" ? bars.map((b) => ({ time: b.time, value: b.close })) : bars) as never);
    chart.priceScale("right").applyOptions({ mode: log ? PriceScaleMode.Logarithmic : PriceScaleMode.Normal, scaleMargins: { top: 0.15, bottom: ind.vol ? 0.24 : 0.06 } });
    if (ind.vol) {
      const h = chart.addSeries(HistogramSeries, { priceScaleId: "vol", priceFormat: { type: "volume" }, lastValueVisible: false, priceLineVisible: false });
      h.setData(bars.map((b) => ({ time: b.time, value: b.vol, color: (b.close >= b.open ? up : dn) + "70" })));
      chart.priceScale("vol").applyOptions({ scaleMargins: { top: 0.82, bottom: 0 } });
    }
    if (ind.rsi) {
      const vals = rsi(bars.map((b) => b.close)), l = chart.addSeries(LineSeries, { color: v("--c2"), lineWidth: 2, priceLineVisible: false, autoscaleInfoProvider: () => ({ priceRange: { minValue: 15, maxValue: 85 } }) }, 1);
      l.setData(bars.flatMap((b, i) => (vals[i] == null ? [] : [{ time: b.time, value: vals[i]! }])));
      for (const x of [30, 70]) l.createPriceLine({ price: x, color: v("--mut"), lineStyle: 1, lineWidth: 1, axisLabelVisible: false, title: "" });
      chart.panes()[0].setStretchFactor(4); chart.panes()[1].setStretchFactor(1);
    }
    chart.subscribeCrosshairMove((e) => setHover(e.time ? bars.find((b) => b.time === e.time) ?? null : null));
    const ema = (n: number) => { const k = 2 / (n + 1); let e = bars[0].close; return bars.map((b) => ({ time: b.time, value: (e = b.close * k + e * (1 - k)) })); };
    if (ind.ema20) chart.addSeries(LineSeries, { color: v("--accent"), lineWidth: 2, priceLineVisible: false, lastValueVisible: false }).setData(ema(20));
    if (ind.ema50) chart.addSeries(LineSeries, { color: v("--gold"), lineWidth: 2, priceLineVisible: false, lastValueVisible: false }).setData(ema(50));
    if (ind.ob) {
      // Last down candle before a strong up move: a simple bullish order block.
      for (let i = bars.length - 4; i > 20; i--) {
        const b = bars[i];
        if (b.close < b.open && bars[i + 3].close > b.high * 1.03) {
          s.createPriceLine({ price: b.high, color: v("--up"), title: "OB top", lineStyle: 1, axisLabelVisible: false });
          s.createPriceLine({ price: b.low, color: v("--up"), title: "OB", lineStyle: 1, axisLabelVisible: false });
          break;
        }
      }
    }
    for (const a of alerts.filter((x) => x.symbol === sym && x.on)) s.createPriceLine({ price: a.price, color: "#F29900", lineStyle: 2, title: `Alert ${a.op} ${a.price}` });
    if (call) {
      s.createPriceLine({ price: call.entry, color: v("--ink"), title: "Idea entry", lineStyle: 2 });
      if (call.stop) s.createPriceLine({ price: call.stop, color: v("--down"), title: "Exit", lineStyle: 2 });
      if (call.target) s.createPriceLine({ price: call.target, color: v("--up"), title: "Target", lineStyle: 2 });
    }
    chart.timeScale().fitContent();
    setLive({ chart, series: s, bars });
    return () => { setLive(null); chart.remove(); };
  }, [bars, call, ind, alerts, sym, full, look, log, theme]);

  async function askNova() {
    setPanel("nova"); setSide(true); setAsk({ busy: true });
    try {
      const r = await api.post<{ answer: string }>("/v1/brain/ask", { prompt: `Give a short plain-words technical read of ${sym} on the daily chart: trend, EMA 20/50, nearest support and resistance, and whether any of my ideas or alerts matter. Under 120 words.` });
      setAsk({ busy: false, text: r.answer });
    } catch (e) { const x = errCode(e); setAsk({ busy: false, err: x.code === "no_consent" ? "Connect your AI in Settings so Nova can read charts." : x.message }); }
  }
  function addAlert() {
    const p = Number(alertForm?.price);
    if (!alertForm || !(p > 0)) return;
    saveAlerts([...alerts, { id: Math.random().toString(36).slice(2), symbol: sym, op: alertForm.op, price: p, by: "you", on: true }]);
    setAlertForm(null); setBells(true);
  }
  const q = find.trim().toLowerCase();
  const rows = (panel === "screener" ? screener : watch).filter((w) => !q || w.symbol.toLowerCase().includes(q) || coName(w.symbol).toLowerCase().includes(q));

  return (
    <div className={"tv" + (full ? " full" : "")}>
      <header className={"tv-top" + (full ? " drag" : "")}>
        <button className="tv-sym" title="Change company" onClick={() => { setSide(true); setPanel("watch"); setTimeout(() => findBox.current?.focus(), 0); }}><Tile symbol={sym} size={24} />{sym}<Ic d="M7 10l5 5 5-5" /></button>
        <span className="tv-sep" />
        {["5m", "1H", "4H"].map((t) => <button key={t} className="tv-btn" disabled title="Needs a live price source. Coming with the market-data connection.">{t}</button>)}
        {([["1D", "D"], ["1W", "W"], ["1M", "M"]] as [Tf, string][]).map(([k, l]) => <button key={k} className={"tv-btn" + (tf === k ? " on" : "")} aria-pressed={tf === k} aria-label={{ "1D": "Daily", "1W": "Weekly", "1M": "Monthly" }[k]} onClick={() => setTf(k)}>{l}</button>)}
        <span className="tv-sep" />
        <Select small label="Chart type" value={look} onChange={(v) => setLook(v as Look)} options={[{ value: "candles", label: "Candles" }, { value: "bars", label: "Bars" }, { value: "line", label: "Line" }, { value: "area", label: "Area" }]} />
        <span className="tv-sep" />
        <div className="tv-drop" style={{ position: "relative" }}>
          <button className="tv-btn" aria-expanded={menu} onClick={() => { setMenu(!menu); setBells(false); }}><Ic d="M3 17l5-6 4 4 8-9" />Indicators</button>
          {menu && <div className="tv-menu">{([["ema20", "EMA 20"], ["ema50", "EMA 50"], ["ob", "Order blocks"], ["vol", "Volume"], ["rsi", "RSI 14"]] as const).map(([k, l]) => (
            <label key={k} className="row" style={{ gap: 8, height: 34 }}><input type="checkbox" checked={ind[k]} onChange={(e) => setInd({ ...ind, [k]: e.target.checked })} />{l}</label>))}</div>}
        </div>
        <div className="tv-drop" style={{ position: "relative" }}>
          <button className="tv-btn" aria-expanded={bells} onClick={() => { setBells(!bells); setMenu(false); }}><Ic d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20.5a2.2 2.2 0 0 0 4 0" />Alerts{alerts.some((a) => a.on) && <span className="n">{alerts.filter((a) => a.on).length}</span>}</button>
          {bells && <div className="tv-menu wide">
            <p className="mut" style={{ fontSize: 12.5, margin: "4px 4px 8px" }}>Nova sets alerts at your idea levels; you can add your own.</p>
            {alerts.length === 0 && <p className="mut" style={{ padding: 12 }}>No alerts yet.</p>}
            {alerts.map((a) => (
              <div key={a.id} className="tv-row" style={{ cursor: "default" }}>
                <span className="cc-dot" style={{ background: "#F29900" }} />
                <span style={{ flex: 1 }}><b>{a.symbol}</b> <span className="mut">{a.op} {a.price}</span><small className="mut">{a.by === "nova" ? "set by Nova" : "set by you"}</small></span>
                <button className={"toggle" + (a.on ? " on" : "")} role="switch" aria-checked={a.on} aria-label={`${a.symbol} alert ${a.op} ${a.price}`} onClick={() => saveAlerts(alerts.map((x) => (x.id === a.id ? { ...x, on: !x.on } : x)))} />
                <button className="linkbtn" onClick={() => saveAlerts(alerts.filter((x) => x.id !== a.id))} aria-label="Delete alert">Delete</button>
              </div>))}
            {call && !alerts.some((a) => a.symbol === sym && a.by === "nova") && <button className="btn" style={{ marginTop: 8 }} onClick={() => saveAlerts([...alerts,
              ...(call.target ? [{ id: Math.random().toString(36).slice(2), symbol: sym, op: "above" as const, price: call.target, by: "nova" as const, on: true }] : []),
              ...(call.stop ? [{ id: Math.random().toString(36).slice(2), symbol: sym, op: "below" as const, price: call.stop, by: "nova" as const, on: true }] : [])])}>Let Nova set alerts for the {sym} idea</button>}
            <button className="btn primary" style={{ marginTop: 10, alignSelf: "flex-start" }} onClick={() => { setBells(false); setAlertForm({ op: "above", price: (last * 1.03).toFixed(2) }); }}>New alert for {sym}</button>
</div>}
        </div>
        <button className={"tv-btn" + (log ? " on" : "")} aria-pressed={log} title="Log scale: equal steps in percent" onClick={() => setLog(!log)}>Log</button>
        <span style={{ flex: 1 }} />
        <span className="pill warn">Sample bars</span>
        <button className="btn primary" style={{ height: 34 }} onClick={askNova}>Ask Nova</button>
        <button className="ib" aria-label={side ? "Hide the list" : "Show the list"} title={side ? "Hide the list" : "Show the list"} aria-pressed={side} onClick={() => setSide(!side)}><Ic d="M4 5h16v14H4zM15 5v14" /></button>
        <button className="ib" aria-label={full ? "Exit full view" : "Full view"} title={full ? "Exit full view (Esc)" : "Full view"} onClick={() => setFull(!full)}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d={full ? "M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" : "M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"} /></svg>
        </button>
      </header>
      {alertForm && <div className="tv-alertbar">
        <span>Alert me when {sym} goes</span>
        <Select small label="Direction" value={alertForm.op} onChange={(v) => setAlertForm({ ...alertForm, op: v as "above" | "below" })} options={[{ value: "above", label: "above" }, { value: "below", label: "below" }]} />
        <input aria-label="Alert price" type="number" step="0.01" value={alertForm.price} onChange={(e) => setAlertForm({ ...alertForm, price: e.target.value })} />
        <button className="btn primary" style={{ height: 32 }} onClick={addAlert} disabled={!(Number(alertForm.price) > 0)}>Create alert</button>
        <button className="btn" style={{ height: 32 }} onClick={() => setAlertForm(null)}>Cancel</button>
      </div>}
      {err && <div className="err" role="alert" style={{ margin: "0 12px 8px" }}>{err}</div>}
      <div className="tv-body">
        <nav className="tv-rail" aria-label="Drawing tools">{TOOLS.map(([k, n, d]) => <button key={k} className={tool === k ? "on" : ""} aria-pressed={tool === k} aria-label={n} title={n} onClick={() => setTool(k)}><Ic d={d} /></button>)}
          <i /><button aria-label="Delete drawing" title={picked ? "Delete the selected drawing" : "Delete the last drawing"} disabled={!mine.length} onClick={() => keep(picked ? mine.filter((d) => d.id !== picked) : mine.slice(0, -1))}><Ic d="M5 7h14M10 7V4.5h4V7M7 7l1 12.5h8L17 7" /></button></nav>
        <section className="tv-chart">
          <div className="tv-legend"><div><b>{sym} · {coName(sym)}</b> <span className="mut">{{ "1D": "Daily", "1W": "Weekly", "1M": "Monthly" }[tf]} · sample prices</span></div>
            <div className={move >= 0 ? "cu" : "cd"}><i>O</i>{o.open.toFixed(2)} <i>H</i>{o.high.toFixed(2)} <i>L</i>{o.low.toFixed(2)} <i>C</i>{o.close.toFixed(2)} &nbsp;{move >= 0 ? "+" : "−"}{Math.abs(move).toFixed(2)} ({move >= 0 ? "+" : "−"}{Math.abs((move / was) * 100).toFixed(2)}%)</div>
            <div className="mut">{ind.ema20 && <span><em style={{ color: "var(--accent)" }}>●</em> EMA 20 </span>}{ind.ema50 && <span><em style={{ color: "var(--gold)" }}>●</em> EMA 50 </span>}{ind.ob && <span><em className="up">■</em> Order blocks </span>}{ind.rsi && <span><em style={{ color: "var(--c2)" }}>●</em> RSI 14</span>}</div></div>
          <div ref={box} style={{ position: "absolute", inset: 0 }} />
          {live && live.bars === bars && <Drawings chart={live.chart} series={live.series} bars={bars as never} tool={tool} done={pointer} items={mine} save={keep} sel={picked} setSel={setPicked} />}
          <span className="tv-credit">Charts by TradingView</span>
        </section>
        {side && <aside className="tv-side">
          <div className="tv-tabs" role="tablist">{([["watch", "Watchlist"], ["screener", "Screener"], ["nova", "Nova"]] as [Panel, string][]).map(([k, l]) => (
            <button key={k} role="tab" aria-selected={panel === k} className={panel === k ? "on" : ""} onClick={() => setPanel(k)}>{l}</button>))}</div>
          {(panel === "watch" || panel === "screener") && <><input ref={findBox} className="tv-find" value={find} onChange={(e) => setFind(e.target.value)} placeholder="Filter by name or symbol" aria-label="Filter the list" />
            <div className="tv-cols"><span>Company</span><span>Price</span><span>{panel === "screener" ? "Idea" : "Gain"}</span></div><div className="tv-list">
            {rows.length === 0 && <p className="mut" style={{ padding: 12 }}>{q ? "Nothing matches." : panel === "screener" ? "No screener hits tonight." : "Your watchlist is empty."}</p>}
            {rows.map((w) => (
              <button key={w.symbol} className={"tv-row" + (w.symbol === sym ? " on" : "")} onClick={() => setSym(w.symbol)}>
                <Tile symbol={w.symbol} size={26} /><span style={{ flex: 1, minWidth: 0, textAlign: "left" }}><b>{w.symbol}</b><small className="mut">{panel === "screener" ? w.tag : coName(w.symbol)}</small></span>
                <span style={{ width: 72, textAlign: "right" }}>{w.last.toFixed(2)}</span>
                <span className={w.chg >= 0 ? "up" : "down"} style={{ width: 56, textAlign: "right", fontSize: 12.5 }}>{panel === "screener" ? "idea" : `${w.chg >= 0 ? "+" : ""}${w.chg.toFixed(1)}%`}</span>
              </button>))}</div></>}
          {panel === "nova" && <div className="tv-list" style={{ padding: 4, gap: 10 }}>
            {call ? <div className="soft"><b>Idea: {call.side} {call.symbol}</b>{call.reasons.map((r) => <p key={r} className="mut" style={{ margin: "6px 0 0", fontSize: 13 }}>{r}</p>)}</div> : <p className="mut" style={{ margin: 0 }}>No idea on {sym} right now.</p>}
            {ask.busy && <div className="cc-wait"><span className="spinner" aria-hidden="true" />Nova is reading the chart…</div>}
            {ask.text && <div className="soft" style={{ fontSize: 13.5, lineHeight: 1.55 }}><Rich text={ask.text} /></div>}
            {ask.err && <div className="err" role="alert">{ask.err}</div>}
            {!ask.busy && <button className="btn" onClick={askNova}>Ask Nova about {sym}</button>}
          </div>}
        </aside>}
      </div>
    </div>
  );
}
