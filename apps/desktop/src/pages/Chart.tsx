import { CandlestickSeries, ColorType, createChart, LineSeries } from "lightweight-charts";
import { useEffect, useMemo, useRef, useState } from "react";
import { api, Call, errCode, Position, useData } from "../api";
import { Tile } from "../components/ui";

/** Sample daily bars ending at the position's last price, until a market-data source is connected. */
export function sampleBars(symbol: string, last: number) {
  let seed = [...symbol].reduce((a, c) => a + c.charCodeAt(0), 0);
  const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
  const bars = [];
  let p = last * 0.72;
  const day = 86400;
  const start = Math.floor(Date.now() / 1000) - 260 * day;
  for (let i = 0; i < 260; i++) {
    const drift = (last / p - 1) / (260 - i) + (rnd() - 0.5) * 0.04;
    const o = p, c = i === 259 ? last : p * (1 + drift);
    bars.push({ time: (start + i * day) as never, open: o, close: c, high: Math.max(o, c) * (1 + rnd() * 0.012), low: Math.min(o, c) * (1 - rnd() * 0.012) });
    p = c;
  }
  return bars;
}

type Alert = { id: string; symbol: string; op: "above" | "below"; price: number; by: "nova" | "you"; on: boolean };
type Panel = "watch" | "screener" | "alerts" | "nova";
const TOOLS: [string, string][] = [["Cursor", "M5 3l14 8-6 2-2 6z"], ["Trend line", "M4 20L20 4"], ["Horizontal level", "M3 12h18"], ["Rectangle", "M4 6h16v12H4z"], ["Measure", "M4 20L20 4M4 14v6h6"]];

/** TradingView-style chart: one Indicators menu, alerts Nova manages, watchlist/screener on the right, and a full view. */
export function ChartPage() {
  const pos = useData<Position[]>("/v1/positions");
  const calls = useData<Call[]>("/v1/calls");
  const saved = useData<{ value: Alert[] | null }>("/v1/settings/alerts");
  const [sym, setSym] = useState("AVGO");
  const [panel, setPanel] = useState<Panel>("watch");
  const [full, setFull] = useState(false);
  const [ind, setInd] = useState({ ema20: true, ema50: true, ob: true });
  const [menu, setMenu] = useState(false);
  const [alertForm, setAlertForm] = useState<{ op: "above" | "below"; price: string } | null>(null);
  const [ask, setAsk] = useState<{ busy: boolean; text?: string; err?: string }>({ busy: false });
  const box = useRef<HTMLDivElement>(null);
  const alerts = saved.data?.value ?? [];
  const last = pos.data?.find((p) => p.symbol === sym)?.last ?? calls.data?.find((c) => c.symbol === sym)?.entry ?? 100;
  const bars = useMemo(() => sampleBars(sym, last), [sym, last]);
  const call = calls.data?.find((c) => c.symbol === sym && c.status === "new");
  const watch = useMemo(() => (pos.data ?? []).map((p) => ({ symbol: p.symbol, last: p.last, chg: (p.last / p.avg_cost - 1) * 100, tag: "Holding" })), [pos.data]);
  const screener = useMemo(() => (calls.data ?? []).filter((c) => c.status === "new").map((c) => ({ symbol: c.symbol, last: c.entry, chg: 0, tag: c.strategy ?? "Nova" })), [calls.data]);
  const o = bars[bars.length - 1];

  const saveAlerts = async (next: Alert[]) => { await api.put("/v1/settings/alerts", { value: next }); saved.reload(); };
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape" && full) setFull(false); };
    addEventListener("keydown", k); return () => removeEventListener("keydown", k);
  }, [full]);

  useEffect(() => {
    if (!box.current) return;
    const css = getComputedStyle(document.documentElement);
    const v = (k: string) => css.getPropertyValue(k).trim();
    const chart = createChart(box.current, {
      autoSize: true, layout: { background: { type: ColorType.Solid, color: v("--card") }, textColor: v("--mut"), attributionLogo: false },
      grid: { vertLines: { color: v("--line") }, horzLines: { color: v("--line") } }, rightPriceScale: { borderColor: v("--line") }, timeScale: { borderColor: v("--line") },
    });
    const s = chart.addSeries(CandlestickSeries, { upColor: v("--up"), downColor: v("--down"), wickUpColor: v("--up"), wickDownColor: v("--down"), borderVisible: false });
    s.setData(bars);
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
      s.createPriceLine({ price: call.entry, color: v("--ink"), title: "Plan entry", lineStyle: 2 });
      if (call.stop) s.createPriceLine({ price: call.stop, color: v("--down"), title: "Exit", lineStyle: 2 });
      if (call.target) s.createPriceLine({ price: call.target, color: v("--up"), title: "Target", lineStyle: 2 });
    }
    chart.timeScale().fitContent();
    return () => chart.remove();
  }, [bars, call, ind, alerts, sym, full]);

  async function askNova() {
    setPanel("nova"); setAsk({ busy: true });
    try {
      const r = await api.post<{ answer: string }>("/v1/brain/ask", { prompt: `Give a short plain-words technical read of ${sym} on the daily chart: trend, EMA 20/50, nearest support and resistance, and whether any of my plans or alerts matter. Under 120 words.` });
      setAsk({ busy: false, text: r.answer });
    } catch (e) { const x = errCode(e); setAsk({ busy: false, err: x.code === "no_consent" ? "Connect Claude Code in Settings → AI so Nova can read charts." : x.message }); }
  }
  function addAlert() {
    const p = Number(alertForm?.price);
    if (!alertForm || !(p > 0)) return;
    saveAlerts([...alerts, { id: Math.random().toString(36).slice(2), symbol: sym, op: alertForm.op, price: p, by: "you", on: true }]);
    setAlertForm(null); setPanel("alerts");
  }
  const rows = panel === "screener" ? screener : watch;

  return (
    <div className={"tv" + (full ? " full" : "")}>
      <header className={"tv-top" + (full ? " drag" : "")}>
        <button className="tv-sym" onClick={() => setPanel("watch")}><Tile symbol={sym} size={24} />{sym}</button>
        <span className="tv-sep" />
        <span className="tv-btn" title="Daily candles">1D</span>
        <span className="tv-sep" />
        <div style={{ position: "relative" }}>
          <button className="tv-btn" aria-expanded={menu} onClick={() => setMenu(!menu)}>Indicators</button>
          {menu && <div className="tv-menu" role="menu">{([["ema20", "EMA 20"], ["ema50", "EMA 50"], ["ob", "Order blocks"]] as const).map(([k, l]) => (
            <label key={k} className="row" style={{ gap: 8, height: 32 }}><input type="checkbox" checked={ind[k]} onChange={(e) => setInd({ ...ind, [k]: e.target.checked })} />{l}</label>))}</div>}
        </div>
        <button className="tv-btn" onClick={() => setAlertForm({ op: "above", price: (last * 1.03).toFixed(2) })}>Alert</button>
        <span style={{ flex: 1 }} />
        <span className="pill warn">Sample bars</span>
        <button className="btn primary" style={{ height: 34 }} onClick={askNova}>Ask Nova</button>
        <button className="ib" aria-label={full ? "Exit full view" : "Full view"} title={full ? "Exit full view (Esc)" : "Full view"} onClick={() => setFull(!full)}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d={full ? "M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" : "M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"} /></svg>
        </button>
      </header>
      {alertForm && <div className="tv-alertbar">
        <span>Alert me when {sym} goes</span>
        <select value={alertForm.op} onChange={(e) => setAlertForm({ ...alertForm, op: e.target.value as "above" | "below" })}><option value="above">above</option><option value="below">below</option></select>
        <input aria-label="Alert price" type="number" step="0.01" value={alertForm.price} onChange={(e) => setAlertForm({ ...alertForm, price: e.target.value })} />
        <button className="btn primary" style={{ height: 32 }} onClick={addAlert} disabled={!(Number(alertForm.price) > 0)}>Create alert</button>
        <button className="btn" style={{ height: 32 }} onClick={() => setAlertForm(null)}>Cancel</button>
      </div>}
      <div className="tv-body">
        <nav className="tv-rail" aria-label="Drawing tools">{TOOLS.map(([n, d], i) => <button key={n} className={i === 0 ? "on" : ""} aria-label={n} title={n}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d={d} /></svg></button>)}</nav>
        <section className="tv-chart">
          <div className="tv-legend"><b>{sym} · 1D</b> <span>O {o.open.toFixed(2)}</span> <span>H {o.high.toFixed(2)}</span> <span>L {o.low.toFixed(2)}</span> <span className={o.close >= o.open ? "up" : "down"}>C {o.close.toFixed(2)}</span>
            <div className="mut">{ind.ema20 && <span><i style={{ color: "var(--accent)" }}>●</i> EMA 20 </span>}{ind.ema50 && <span><i style={{ color: "var(--gold)" }}>●</i> EMA 50 </span>}{ind.ob && <span><i className="up">■</i> Order blocks</span>}</div></div>
          <div ref={box} style={{ position: "absolute", inset: 0 }} />
        </section>
        <aside className="tv-side">
          <div className="seg" role="tablist" style={{ alignSelf: "stretch" }}>{([["watch", "Watchlist"], ["screener", "Screener"], ["alerts", `Alerts · ${alerts.filter((a) => a.on).length}`], ["nova", "Nova"]] as [Panel, string][]).map(([k, l]) => (
            <button key={k} role="tab" aria-selected={panel === k} className={panel === k ? "on" : ""} style={{ flex: 1 }} onClick={() => setPanel(k)}>{l}</button>))}</div>
          {(panel === "watch" || panel === "screener") && <div className="tv-list">
            {rows.length === 0 && <p className="mut" style={{ padding: 12 }}>{panel === "screener" ? "No screener hits tonight." : "Your watchlist is empty."}</p>}
            {rows.map((w) => (
              <button key={w.symbol} className={"tv-row" + (w.symbol === sym ? " on" : "")} onClick={() => setSym(w.symbol)}>
                <Tile symbol={w.symbol} size={26} /><span style={{ flex: 1, minWidth: 0, textAlign: "left" }}><b>{w.symbol}</b><small className="mut">{w.tag}</small></span>
                <span style={{ width: 72, textAlign: "right" }}>{w.last.toFixed(2)}</span>
                <span className={w.chg >= 0 ? "up" : "down"} style={{ width: 56, textAlign: "right", fontSize: 12.5 }}>{panel === "screener" ? "plan" : `${w.chg >= 0 ? "+" : ""}${w.chg.toFixed(1)}%`}</span>
              </button>))}</div>}
          {panel === "alerts" && <div className="tv-list">
            <p className="mut" style={{ fontSize: 12.5, margin: "4px 4px 8px" }}>Nova sets alerts at your plan levels; you can add your own with Alert.</p>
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
              ...(call.stop ? [{ id: Math.random().toString(36).slice(2), symbol: sym, op: "below" as const, price: call.stop, by: "nova" as const, on: true }] : [])])}>Let Nova set alerts for the {sym} plan</button>}
          </div>}
          {panel === "nova" && <div className="tv-list" style={{ padding: 4, gap: 10 }}>
            {call ? <div className="soft"><b>Plan: {call.side} {call.symbol}</b>{call.reasons.map((r) => <p key={r} className="mut" style={{ margin: "6px 0 0", fontSize: 13 }}>{r}</p>)}</div> : <p className="mut" style={{ margin: 0 }}>No plan on {sym} right now.</p>}
            {ask.busy && <div className="cc-wait"><span className="spinner" aria-hidden="true" />Nova is reading the chart…</div>}
            {ask.text && <div className="soft" style={{ whiteSpace: "pre-wrap", fontSize: 13.5, lineHeight: 1.55 }}>{ask.text}</div>}
            {ask.err && <div className="err" role="alert">{ask.err}</div>}
            {!ask.busy && <button className="btn" onClick={askNova}>Ask Nova about {sym}</button>}
          </div>}
        </aside>
      </div>
    </div>
  );
}
