import { useEffect, useRef, useState } from "react";
import { CandlestickSeries, ColorType, createChart, HistogramSeries, LineSeries, LineStyle } from "../../chart/public/vendor/lightweight-charts.mjs";
import { Bar } from "../stats";

export type Span = "1M" | "3M" | "6M" | "1Y" | "5Y";
export type Level = { price: number; label: string; tone: "ink" | "up" | "down" };
const DAYS: Record<Span, number> = { "1M": 21, "3M": 63, "6M": 126, "1Y": 252, "5Y": 1260 };

/** A real chart with live candles, volume and the 50-day average. Drag to move, scroll to zoom. */
export function LiveChart({ bars, span, theme, weekly = false, levels = [], precision = 2, label }: { bars: Bar[]; span: Span; theme: string; weekly?: boolean; levels?: Level[]; precision?: number; label: string }) {
  const box = useRef<HTMLDivElement>(null), api = useRef<ReturnType<typeof createChart> | null>(null);
  const [over, setOver] = useState<Bar | null>(null);
  const key = levels.map((l) => `${l.price}${l.label}`).join();
  useEffect(() => {
    if (!box.current || !bars.length) return;
    const css = getComputedStyle(document.documentElement), c = (n: string) => css.getPropertyValue(n).trim();
    const rows = weekly ? weeks(bars) : bars, n = weekly ? 10 : 50, up = c("--candle-up") || c("--up"), down = c("--candle-down") || c("--down");
    const chart = createChart(box.current, { autoSize: true, layout: { background: { type: ColorType.Solid, color: "transparent" }, textColor: c("--mut"), fontSize: 11, fontFamily: getComputedStyle(document.body).fontFamily, attributionLogo: true },
      grid: { vertLines: { color: c("--grid") }, horzLines: { color: c("--grid") } }, rightPriceScale: { borderColor: c("--line"), scaleMargins: { top: 0.08, bottom: 0.16 } }, timeScale: { borderColor: c("--line"), rightOffset: 4 }, crosshair: { mode: 0 }, handleScale: { mouseWheel: false }, handleScroll: { mouseWheel: false } });
    const vol = chart.addSeries(HistogramSeries, { priceScaleId: "", priceFormat: { type: "volume" }, lastValueVisible: false, priceLineVisible: false });
    vol.priceScale().applyOptions({ scaleMargins: { top: 0.88, bottom: 0 } });
    vol.setData(rows.map((b) => ({ time: b.time, value: b.volume, color: (b.close >= b.open ? up : down) + "55" })));
    const s = chart.addSeries(CandlestickSeries, { upColor: up, downColor: down, wickUpColor: up, wickDownColor: down, borderVisible: false, priceFormat: { type: "price", precision, minMove: 10 ** -precision } });
    s.setData(rows);
    const line = chart.addSeries(LineSeries, { color: c("--amber"), lineWidth: 2, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false });
    let sum = 0; line.setData(rows.flatMap((b, i) => { sum += b.close - (i >= n ? rows[i - n].close : 0); return i >= n - 1 ? [{ time: b.time, value: sum / n }] : []; }));
    for (const l of levels) s.createPriceLine({ price: l.price, title: l.label, color: c(l.tone === "ink" ? "--ink" : l.tone === "up" ? "--up" : "--down"), lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: true });
    chart.subscribeCrosshairMove((p) => setOver((p.seriesData.get(s) as Bar | undefined) ?? null));
    api.current = chart;
    return () => { api.current = null; chart.remove(); };
  }, [bars, theme, weekly, key, precision]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const n = weekly ? Math.ceil(bars.length / 5) : bars.length, d = weekly ? Math.ceil(DAYS[span] / 5) : DAYS[span];
    api.current?.timeScale().setVisibleLogicalRange({ from: n - Math.min(d, n), to: n + (d > 300 ? 12 : 4) });
  }, [bars, span, theme, weekly, key]);
  const f = (v: number) => v.toLocaleString("en-US", { minimumFractionDigits: precision, maximumFractionDigits: precision });
  return <div className="lchart" role="img" aria-label={label}><div ref={box} />{over && <p className="num" aria-hidden="true">Open {f(over.open)} · High {f(over.high)} · Low {f(over.low)} · Close {f(over.close)}</p>}</div>;
}

function weeks(b: Bar[]): Bar[] {
  const out: Bar[] = []; let k = -1;
  for (const x of b) { const w = Math.floor((x.time / 86400 + 3) / 7), l = out[out.length - 1]; if (w !== k) { k = w; out.push({ ...x }); } else { l.high = Math.max(l.high, x.high); l.low = Math.min(l.low, x.low); l.close = x.close; l.volume += x.volume; } }
  return out;
}
