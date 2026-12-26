/** The chart library ships with the chart desk (Apache 2.0, by TradingView). Only the parts used by LiveChart are typed. */
declare module "*/lightweight-charts.mjs" {
  type Opts = Record<string, unknown>;
  type Row = { time: number } & Record<string, unknown>;
  type Series = { setData(d: Row[]): void; createPriceLine(o: Opts): unknown; priceScale(): { applyOptions(o: Opts): void } };
  type Chart = { addSeries(kind: unknown, o?: Opts): Series; remove(): void; timeScale(): { setVisibleLogicalRange(r: { from: number; to: number }): void }; subscribeCrosshairMove(f: (p: { seriesData: Map<Series, unknown> }) => void): void };
  export const CandlestickSeries: unknown, HistogramSeries: unknown, LineSeries: unknown;
  export const ColorType: { Solid: string }, LineStyle: { Dashed: number };
  export function createChart(el: HTMLElement, o?: Opts): Chart;
}
