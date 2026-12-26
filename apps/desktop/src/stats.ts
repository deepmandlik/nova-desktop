/** Plain facts worked out from daily prices. Nothing here guesses or predicts. */
export type Bar = { time: number; open: number; high: number; low: number; close: number; volume: number };
export type Bars = { meta: { symbol: string; name: string; currency?: string; exchange?: string; precision?: number; price?: number }; bars: Bar[] };
const YEAR = 252;
const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / (a.length || 1);
export const avg = (b: Bar[], n: number) => (b.length < n ? null : mean(b.slice(-n).map((x) => x.close)));
/** Share change over the last n trading days. */
export const change = (b: Bar[], n: number) => (b.length > n ? b[b.length - 1].close / b[b.length - 1 - n].close - 1 : null);
const moves = (b: Bar[]) => b.slice(1).map((x, i) => ({ d: Math.floor(x.time / 86400), r: x.close / b[i].close - 1 }));

export function rsi(b: Bar[], n = 14): number | null {
  if (b.length < n * 3) return null;
  const c = b.slice(-250).map((x) => x.close); let up = 0, down = 0;
  for (let i = 1; i < c.length; i++) { const m = c[i] - c[i - 1], u = Math.max(m, 0), d = Math.max(-m, 0); if (i <= n) { up += u / n; down += d / n; } else { up = (up * (n - 1) + u) / n; down = (down * (n - 1) + d) / n; } }
  return down === 0 ? 100 : 100 - 100 / (1 + up / down);
}
/** How much it swings in a year. */
export function swing(b: Bar[]): number | null {
  const r = moves(b.slice(-YEAR - 1)).map((x) => x.r); if (r.length < 60) return null;
  const m = mean(r); return Math.sqrt(r.reduce((a, x) => a + (x - m) ** 2, 0) / (r.length - 1)) * Math.sqrt(YEAR);
}
/** How far it moves when the market moves 1%. */
export function beta(b: Bar[], market: Bar[]): number | null {
  const m = new Map(moves(market.slice(-YEAR - 1)).map((x) => [x.d, x.r])), p = moves(b.slice(-YEAR - 1)).filter((x) => m.has(x.d)).map((x) => [x.r, m.get(x.d)!]);
  if (p.length < 100) return null;
  const a = mean(p.map((x) => x[0])), k = mean(p.map((x) => x[1])), v = p.reduce((s, x) => s + (x[1] - k) ** 2, 0);
  return v ? p.reduce((s, x) => s + (x[0] - a) * (x[1] - k), 0) / v : null;
}
/** The deepest fall from a high in the last n days. */
export function worst(b: Bar[], n = YEAR): number { let top = 0, low = 0; for (const x of b.slice(-n)) { top = Math.max(top, x.close); low = Math.min(low, x.close / top - 1); } return low; }

export type Read = { title: string; points: { ok: boolean; t: string }[] };
/** Nova's short reading of a daily chart: where the price is against its averages, and where it turned before. */
export function read(b: Bar[], fmt: (n: number) => string): Read | null {
  const a50 = avg(b, 50), a200 = avg(b, 200); if (a50 == null) return null;
  const last = b[b.length - 1].close, near = b.slice(-60), hi = Math.max(...b.slice(-10).map((x) => x.high)), lo = Math.min(...near.map((x) => x.low)), top = Math.max(...near.map((x) => x.high)), g = last / a50 - 1, v = swing(b);
  const up = last > a50 && (a200 == null || last > a200), down = last < a50 && (a200 == null || last < a200);
  const p = (n: number) => `${Math.abs(n * 100).toFixed(0)}%`;
  const points = [{ ok: g >= 0, t: Math.abs(g) < 0.005 ? "Right at its 50-day average" : `${p(g)} ${g >= 0 ? "above" : "under"} its 50-day average` }];
  if (a200 != null) { const h = last / a200 - 1; points.push({ ok: h >= 0, t: Math.abs(h) < 0.005 ? "Right at its 200-day average" : `${p(h)} ${h >= 0 ? "above" : "under"} its 200-day average` }); }
  if (v != null) points.push({ ok: v < 0.4, t: `Swings ${p(v)} a year${v >= 0.4 ? ", more than most" : v < 0.2 ? ", less than most" : ""}` });
  points.push(last / lo - 1 > 0.05 ? { ok: true, t: `Up ${p(last / lo - 1)} from its 3-month low` } : { ok: false, t: `Close to its 3-month low of ${fmt(lo)}` });
  return { points, title: up ? (last / top > 0.97 ? "Rising, and close to its 3-month high." : `Rising. The 50-day average is at ${fmt(a50)}.`) : down ? `Still falling. Wait for a move above ${fmt(Math.max(hi, last))}.` : "No clear direction. The averages disagree." };
}
