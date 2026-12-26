import { avg, Bar, Bars, beta, change, worst } from "./stats";

/** Numbers for a list of stocks, side by side. Past prices only, nothing here predicts. */
const YEAR = 252, day = (b: Bar) => Math.floor(b.time / 86400), mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / (a.length || 1);
const sd = (a: number[]) => { const m = mean(a); return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / Math.max(1, a.length - 1)); };
export type Fact = { symbol: string; price: number; day: number | null; m1: number | null; m3: number | null; y: number | null; s200: number | null; swing: number | null; worst: number; beta: number | null; off: number; trend: "Uptrend" | "Downtrend" | "Mixed"; score: number };
const daily = (b: Bar[]) => new Map(b.slice(1).map((x, i) => [day(x), x.close / b[i].close - 1]));
const swingOf = (b: Bar[], n: number) => { const r = [...daily(b.slice(-n - 1)).values()]; return r.length < 40 ? null : sd(r) * Math.sqrt(YEAR); };

/** Rank in the list from 0 to 100. Four equal parts: 3-month and 1-year change, distance from the 200-day average, small swings, small drops. */
function scores(rows: { mom: number; trend: number; swing: number; worst: number }[]): number[] {
  if (rows.length < 2) return rows.map(() => 50);
  const rank = (v: number[]) => v.map((x) => v.filter((y) => y < x).length / (v.length - 1) + (v.filter((y) => y === x).length - 1) / 2 / (v.length - 1));
  const p = [rank(rows.map((r) => r.mom)), rank(rows.map((r) => r.trend)), rank(rows.map((r) => -r.swing)), rank(rows.map((r) => r.worst))];
  return rows.map((_, i) => Math.round(mean(p.map((k) => k[i])) * 100));
}
const parts = (b: Bar[], n: number) => { const a = avg(b, 200), l = b[b.length - 1].close; return { mom: mean([change(b, 63) ?? 0, change(b, YEAR) ?? change(b, b.length - 1) ?? 0]), trend: a ? l / a - 1 : 0, swing: swingOf(b, n) ?? 1, worst: worst(b, n) }; };

export function facts(list: Bars[], market: Bar[] | null, n = YEAR): Fact[] {
  const s = scores(list.map((x) => parts(x.bars, n)));
  return list.map(({ meta, bars: b }, i) => {
    const price = b[b.length - 1].close, a50 = avg(b, 50), a200 = avg(b, 200), up = [a50, a200].filter((x): x is number => x != null).map((x) => price > x);
    return { symbol: meta.symbol, price, day: change(b, 1), m1: change(b, 21), m3: change(b, 63), y: change(b, YEAR), s200: a200 ? price / a200 - 1 : null, swing: swingOf(b, n), worst: worst(b, n), beta: market ? beta(b.slice(-n - 1), market.slice(-n - 1)) : null, off: price / Math.max(...b.slice(-YEAR).map((x) => x.high)) - 1, trend: up.length && up.every(Boolean) ? "Uptrend" : up.length && !up.some(Boolean) ? "Downtrend" : "Mixed", score: s[i] };
  });
}

/** How alike two stocks move: 1 is the same, 0 is no link. */
export function together(a: Bar[], b: Bar[], n: number): number | null {
  const x = daily(a.slice(-n - 1)), y = daily(b.slice(-n - 1)), k = [...x.keys()].filter((d) => y.has(d)); if (k.length < 40) return null;
  const p = k.map((d) => x.get(d)!), q = k.map((d) => y.get(d)!), mp = mean(p), mq = mean(q), v = sd(p) * sd(q);
  return v ? k.reduce((s, _, i) => s + (p[i] - mp) * (q[i] - mq), 0) / (k.length - 1) / v : null;
}

const monthOf = (b: Bar) => new Date(b.time * 1000).toISOString().slice(0, 7);
/** The change of each of the last 12 calendar months, this one included. */
export function months(b: Bar[]): { m: string; r: number }[] {
  const end = new Map<string, number>(); for (const x of b) end.set(monthOf(x), x.close);
  const k = [...end.entries()].slice(-13); return k.slice(1).map(([m, c], i) => ({ m, r: c / k[i][1] - 1 }));
}

/** Every stock on the days they all traded. */
function grid(list: Bars[], n: number) {
  const maps = list.map((x) => new Map(x.bars.map((b) => [day(b), b.close]))), days = [...maps[0].keys()].filter((d) => maps.every((m) => m.has(d))).sort((a, b) => a - b).slice(-n);
  return { days, px: maps.map((m) => days.map((d) => m.get(d)!)) };
}
export type Run = { years: number; rule: number; hold: number; ruleDrop: number; holdDrop: number };
const drop = (v: number[]) => { let top = 0, low = 0; for (const x of v) { top = Math.max(top, x); low = Math.min(low, x / top - 1); } return low; };
const result = (rule: number[], hold: number[]): Run => ({ years: (rule.length - 1) / YEAR, rule: rule[rule.length - 1] - 1, hold: hold[hold.length - 1] - 1, ruleDrop: drop(rule), holdDrop: drop(hold) });

/** Hold the 3 best scores and pick again each month. A pick only ever uses prices from before the month it is held. */
export function holdBest(list: Bars[], years = 5): Run | null {
  const g = grid(list, years * YEAR + YEAR + 1); if (list.length < 5 || g.days.length < YEAR * 2) return null;
  const month = (i: number) => new Date(g.days[i] * 864e5).getUTCMonth(), rule = [1], hold = [1]; let pick: number[] = [];
  for (let i = YEAR; i < g.days.length; i++) {
    if (!pick.length || month(i) !== month(i - 1)) {
      const s = scores(g.px.map((p) => parts(p.slice(0, i).map((close, k) => ({ time: g.days[k] * 86400, open: close, high: close, low: close, close, volume: 0 })), YEAR)));
      pick = s.map((v, k) => [v, k]).sort((a, b) => b[0] - a[0]).slice(0, 3).map((x) => x[1]);
    }
    const r = g.px.map((p) => p[i] / p[i - 1] - 1);
    rule.push(rule[rule.length - 1] * (1 + mean(pick.map((k) => r[k])))); hold.push(hold[hold.length - 1] * (1 + mean(r)));
  }
  return result(rule, hold);
}

/** Own each stock only on days after it closed above its 200-day average. The rest waits in cash. */
export function above200(list: Bars[], years = 5): Run | null {
  const g = grid(list, years * YEAR + 201); if (g.days.length < YEAR + 201) return null;
  const rule = [1], hold = [1], sum = g.px.map((p) => p.slice(0, 200).reduce((a, x) => a + x, 0));
  for (let i = 200; i < g.days.length; i++) {
    const r = g.px.map((p) => p[i] / p[i - 1] - 1), on = g.px.map((p, k) => p[i - 1] > sum[k] / 200);
    rule.push(rule[rule.length - 1] * (1 + mean(r.map((x, k) => (on[k] ? x : 0))))); hold.push(hold[hold.length - 1] * (1 + mean(r)));
    g.px.forEach((p, k) => { sum[k] += p[i] - p[i - 200]; });
  }
  return result(rule, hold);
}

/** What the mix would lose if the Nasdaq 100 fell by `by`, going by how each stock moved with it over the last year. */
export function ifFalls(own: { bars: Bar[]; value: number }[], tech: Bar[], by = 0.1): number { return own.reduce((a, x) => a - (beta(x.bars, tech) ?? 1) * by * x.value, 0); }

/** Which stock of the list would lower the yearly swing of your mix most, if it got 5% of it. */
export function calmer(own: { bars: Bar[]; value: number }[], list: Bars[]): { symbol: string; from: number; to: number } | null {
  const all = own.reduce((a, x) => a + x.value, 0); if (!all) return null;
  const maps = own.map((x) => ({ m: daily(x.bars.slice(-YEAR - 1)), w: x.value / all })), days = [...maps[0].m.keys()].filter((d) => maps.every((x) => x.m.has(d))); if (days.length < 100) return null;
  const mix = days.map((d) => maps.reduce((a, x) => a + x.m.get(d)! * x.w, 0)), from = sd(mix) * Math.sqrt(YEAR);
  const rows = list.map((x) => { const m = daily(x.bars.slice(-YEAR - 1)), ok = days.every((d) => m.has(d)); return { symbol: x.meta.symbol, from, to: ok ? sd(days.map((d, i) => mix[i] * 0.95 + m.get(d)! * 0.05)) * Math.sqrt(YEAR) : 9 }; }).sort((a, b) => a.to - b.to);
  return rows[0] && rows[0].to < from ? rows[0] : null;
}
