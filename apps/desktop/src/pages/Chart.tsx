import { CandlestickSeries, ColorType, createChart, LineSeries } from "lightweight-charts";
import { useEffect, useMemo, useRef, useState } from "react";
import { Call, Position, useData } from "../api";
import { Header, Seg } from "../components/ui";

/** Sample daily bars ending at the position's last price, until a market-data source is connected. */
function sampleBars(symbol: string, last: number) {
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

export function ChartPage() {
  const pos = useData<Position[]>("/v1/positions");
  const calls = useData<Call[]>("/v1/calls");
  const [sym, setSym] = useState("AVGO");
  const [panel, setPanel] = useState<"nova" | "watch">("nova");
  const box = useRef<HTMLDivElement>(null);
  const last = pos.data?.find((p) => p.symbol === sym)?.last ?? 100;
  const bars = useMemo(() => sampleBars(sym, last), [sym, last]);
  const call = calls.data?.find((c) => c.symbol === sym);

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
    chart.addSeries(LineSeries, { color: v("--accent"), lineWidth: 2, priceLineVisible: false, lastValueVisible: false }).setData(ema(21));
    chart.addSeries(LineSeries, { color: v("--gold"), lineWidth: 2, priceLineVisible: false, lastValueVisible: false }).setData(ema(50));
    if (call) {
      s.createPriceLine({ price: call.entry, color: v("--accent"), title: "Entry", lineStyle: 2 });
      if (call.stop) s.createPriceLine({ price: call.stop, color: v("--down"), title: "Stop", lineStyle: 2 });
      if (call.target) s.createPriceLine({ price: call.target, color: v("--up"), title: "Target", lineStyle: 2 });
    }
    chart.timeScale().fitContent();
    return () => chart.remove();
  }, [bars, call]);

  return (
    <>
      <Header title={sym}><span className="pill warn">Sample bars</span><span className="mut" style={{ fontSize: 12.5 }}>EMA 21 · EMA 50</span></Header>
      <div style={{ flex: 1, display: "flex", minHeight: 0 }}>
        <div ref={box} style={{ flex: 1, minWidth: 0 }} />
        <aside style={{ width: 320, borderLeft: "1px solid var(--line)", display: "flex", flexDirection: "column" }}>
          <div style={{ padding: 12 }}><Seg items={[["nova", "Nova's read"], ["watch", "Watchlist"]]} value={panel} onChange={setPanel} /></div>
          {panel === "nova" ? (
            <div style={{ padding: "0 16px", display: "flex", flexDirection: "column", gap: 10 }}>
              {call ? <>
                <span className={"pill " + (call.side === "buy" ? "up" : "warn")} style={{ alignSelf: "flex-start" }}>{call.side.toUpperCase()} · {call.strategy}</span>
                {call.reasons.map((r) => <div key={r} className="row" style={{ alignItems: "flex-start", fontSize: 13 }}><span className="up">✓</span>{r}</div>)}
                <div className="card pad" style={{ fontSize: 13 }}>Entry <b>{call.entry}</b> · Stop <b>{call.stop || "—"}</b> · Target <b>{call.target ?? "—"}</b></div>
              </> : <p className="mut">No call on {sym} right now.</p>}
            </div>
          ) : (
            <div style={{ overflow: "auto" }}>{(pos.data ?? []).map((p) => (
              <button key={p.symbol} className={"list-item" + (p.symbol === sym ? " on" : "")} style={{ width: "100%", border: 0, borderBottom: "1px solid var(--line)", background: p.symbol === sym ? "var(--accent-soft)" : "transparent", textAlign: "left" }} onClick={() => setSym(p.symbol)}>
                <b style={{ flex: 1 }}>{p.symbol}</b><span>{p.last.toFixed(2)}</span><span className={p.pnl >= 0 ? "up" : "down"} style={{ width: 60, textAlign: "right", fontSize: 12 }}>{((p.last / p.avg_cost - 1) * 100).toFixed(1)}%</span>
              </button>))}</div>
          )}
        </aside>
      </div>
    </>
  );
}
