// Nova's own reading of a chart: swings, breaks of structure, order blocks, price gaps, support and resistance,
// trend and momentum. Pure functions over the chart's candles, so the same candles always give the same answer.

const last = (a) => a[a.length - 1];
export function ema(v, len) { const k = 2 / (len + 1), out = new Array(v.length).fill(NaN); let s = 0, e = NaN; v.forEach((x, i) => { if (i < len) { s += x; if (i === len - 1) e = s / len; } else e = x * k + e * (1 - k); if (i >= len - 1) out[i] = e; }); return out; }
function wilder(v, len) { const out = new Array(v.length).fill(NaN); let s = 0, e = NaN; v.forEach((x, i) => { if (i < len) { s += x; if (i === len - 1) e = s / len; } else e = (e * (len - 1) + x) / len; if (i >= len - 1) out[i] = e; }); return out; }
export const atr = (b, len = 14) => wilder(b.map((x, i) => (i ? Math.max(x.high - x.low, Math.abs(x.high - b[i - 1].close), Math.abs(x.low - b[i - 1].close)) : x.high - x.low)), len);
export function rsi(b, len = 14) { const d = b.slice(1).map((x, i) => x.close - b[i].close), u = wilder(d.map((x) => Math.max(x, 0)), len), w = wilder(d.map((x) => Math.max(-x, 0)), len); return [NaN, ...u.map((x, i) => (w[i] === 0 ? 100 : 100 - 100 / (1 + x / w[i])))]; }

/** Turning points: a high (or low) that beats the `r` candles on each side. `seen` is the candle on which it became known. */
export function swings(b, r = 5) {
  const out = [];
  for (let i = r; i < b.length - r; i++) {
    let hi = true, lo = true;
    for (let k = i - r; k <= i + r; k++) if (k !== i) { if (k < i ? b[k].high > b[i].high : b[k].high >= b[i].high) hi = false; if (k < i ? b[k].low < b[i].low : b[k].low <= b[i].low) lo = false; }
    if (hi) out.push({ i, price: b[i].high, high: true, seen: i + r });
    if (lo) out.push({ i, price: b[i].low, high: false, seen: i + r });
  }
  return out;
}

/** Closes beyond the last turning point. `turn` marks the first break against the trend; `block` is the candle the move started from. */
export function structure(b, sw) {
  const breaks = [];
  let hi = null, lo = null, trend = 0, k = 0;
  for (let i = 0; i < b.length; i++) {
    while (k < sw.length && sw[k].seen <= i) { if (sw[k].high) hi = sw[k]; else lo = sw[k]; k++; }
    for (const [s, up] of [[hi, true], [lo, false]]) {
      if (!s || (up ? b[i].close <= s.price : b[i].close >= s.price)) continue;
      let at = -1; // the last candle the other way before the move, at its far end
      for (let j = i - 1; j >= s.i; j--) if ((up ? b[j].close < b[j].open : b[j].close > b[j].open) && (at < 0 || (up ? b[j].low < b[at].low : b[j].high > b[at].high))) at = j;
      breaks.push({ i, from: s.i, price: s.price, up, turn: trend === (up ? -1 : 1), block: at < 0 ? null : { i: at, top: b[at].high, bottom: b[at].low, up, from: i } });
      trend = up ? 1 : -1;
      if (up) hi = null; else lo = null;
    }
  }
  return { breaks, trend };
}

/** Order blocks still standing: no candle has closed through them since. Nearest to the price first. */
export function blocks(b, breaks) {
  const now = last(b).close, seen = new Set();
  return breaks.map((x) => x.block).filter((z) => {
    if (!z || seen.has(z.i) || z.top <= z.bottom) return false;
    seen.add(z.i);
    for (let j = z.from + 1; j < b.length; j++) if (z.up ? b[j].close < z.bottom : b[j].close > z.top) return false;
    z.touched = b.slice(z.from + 1).some((x) => (z.up ? x.low <= z.top : x.high >= z.bottom));
    return z.up ? z.bottom < now : z.top > now;
  }).sort((p, q) => Math.abs((p.up ? p.top : p.bottom) - now) - Math.abs((q.up ? q.top : q.bottom) - now));
}

/** Price jumps no later candle has filled. */
export function gaps(b, a) {
  const out = [];
  for (let i = 2; i < b.length; i++) {
    const up = b[i].low > b[i - 2].high, down = b[i].high < b[i - 2].low;
    if (!up && !down) continue;
    const g = { i: i - 1, top: up ? b[i].low : b[i - 2].low, bottom: up ? b[i - 2].high : b[i].high, up };
    if (!(g.top - g.bottom > 0.4 * a[i])) continue;
    if (!b.slice(i + 1).some((x) => (up ? x.low <= g.bottom : x.high >= g.top))) out.push(g);
  }
  return out;
}

/** Prices where the market turned several times. */
export function levels(b, sw, a) {
  const near = 0.6 * a, out = [];
  for (const s of [...sw].sort((x, y) => x.price - y.price)) {
    const l = last(out);
    if (l && s.price - l.sum / l.n <= near) { l.sum += s.price; l.n++; l.i = Math.min(l.i, s.i); l.last = Math.max(l.last, s.i); } else out.push({ sum: s.price, n: 1, i: s.i, last: s.i });
  }
  return out.filter((l) => l.n >= 2).map((l) => ({ price: l.sum / l.n, n: l.n, i: l.i, last: l.last }));
}

export const SPAN = 300; // candles Nova looks at

/** Everything Nova reads from the candles. Null when there are too few. */
export function read(all) {
  const b = all.filter((x) => [x.open, x.high, x.low, x.close].every(Number.isFinite)), n = b.length;
  if (n < 40) return null;
  const cut = Math.max(0, n - SPAN), w = b.slice(cut), closes = b.map((x) => x.close), px = last(closes);
  const A = atr(b).slice(cut), vol = last(A), sw = swings(w, 5), st = structure(w, sw), lv = levels(w, sw, vol);
  const e = Object.fromEntries([20, 50, 200].map((k) => [k, n >= k ? last(ema(closes, k)) : null]));
  const r = last(rsi(b)), avgVol = w.slice(-21, -1).reduce((s, x) => s + (x.volume || 0), 0) / 20;
  const highs = sw.filter((s) => s.high).slice(-2), lows = sw.filter((s) => !s.high).slice(-2);
  const steps = highs.length === 2 && lows.length === 2 ? (highs[1].price > highs[0].price && lows[1].price > lows[0].price ? 1 : highs[1].price < highs[0].price && lows[1].price < lows[0].price ? -1 : 0) : 0;
  const score = st.trend + steps + (e[50] == null ? 0 : px > e[50] ? 1 : -1) + (e[200] == null ? 0 : px > e[200] ? 1 : -1);
  const zones = blocks(w, st.breaks), pick = (up) => zones.filter((z) => z.up === up).slice(0, 2);
  const under = [...lv].filter((l) => l.price < px - 0.2 * vol).sort((x, y) => y.price - x.price), over = lv.filter((l) => l.price > px + 0.2 * vol).sort((x, y) => x.price - y.price);
  const top = w.reduce((m, x, i) => (x.high > w[m].high ? i : m), 0), low = w.reduce((m, x, i) => (x.low < w[m].low ? i : m), 0);
  return {
    bars: w, n: w.length, price: px, atr: vol, rsi: r, ema: e, volume: avgVol > 0 ? (last(w).volume || 0) / avgVol : null,
    trend: score >= 2 ? 1 : score <= -2 ? -1 : 0, steps, score, break: last(st.breaks) ?? null, breaks: st.breaks, demand: pick(true), supply: pick(false), gaps: gaps(w, A).slice(-2),
    support: under[0] ?? { price: w[low].low, n: 1, i: low, edge: true }, resistance: over[0] ?? { price: w[top].high, n: 1, i: top, edge: true }, highs, lows, over: over.map((l) => l.price), under: under.map((l) => l.price), change: w.length > 22 ? (px / w[w.length - 22].close - 1) * 100 : null,
  };
}

/** The levels that matter for "what next": the first price that holds, the one that caps, and the one that proves the reading wrong. */
export function plan(f) {
  const floor = f.demand[0] && f.demand[0].top >= f.support.price && f.demand[0].top < f.price ? f.demand[0].top : f.support.price;
  const cap = f.supply[0] && f.supply[0].bottom <= f.resistance.price && f.supply[0].bottom > f.price ? f.supply[0].bottom : f.resistance.price;
  const fail = f.trend < 0 ? (f.supply[0]?.top ?? f.resistance.price) + 0.25 * f.atr : (f.demand[0]?.bottom ?? f.support.price) - 0.25 * f.atr;
  return { floor, cap: cap > f.price ? cap : null, fail };
}

/** Plain words. `money` writes a price the way the chart does. */
export function words(f, name, money, tfWord = 'day') {
  const p = plan(f), dir = f.trend > 0 ? 'up' : f.trend < 0 ? 'down' : 'sideways', out = [];
  const add = (key, title, text, tone = 0) => out.push({ key, title, text, tone });
  add('trend', f.trend > 0 ? 'Trend is up' : f.trend < 0 ? 'Trend is down' : 'No clear trend', [f.steps > 0 ? 'Highs and lows are both rising.' : f.steps < 0 ? 'Highs and lows are both falling.' : `Highs and lows are mixed${f.break ? `, and the last break was ${f.break.up ? 'up' : 'down'}` : ''}.`, f.ema[50] == null ? '' : `Price is ${f.price > f.ema[50] ? 'above' : 'below'} its 50 ${tfWord} average.`].filter(Boolean).join(' '), f.trend);
  if (f.break) add('break', f.break.turn ? `Turned ${f.break.up ? 'up' : 'down'}` : `Kept going ${f.break.up ? 'up' : 'down'}`, `It closed ${f.break.up ? 'above' : 'below'} the last ${f.break.up ? 'high' : 'low'} at ${money(f.break.price)}.`, f.break.up ? 1 : -1);
  const zone = (z, buy) => add(buy ? 'demand' : 'supply', `${buy ? 'Buyer' : 'Seller'} order block`, `${money(z.bottom)} to ${money(z.top)}. The last strong ${buy ? 'rise' : 'drop'} started here${z.touched ? ', and price has come back to it since' : ', and price has not come back yet'}.`, buy ? 1 : -1);
  if (f.demand[0]) zone(f.demand[0], true);
  if (f.supply[0]) zone(f.supply[0], false);
  const times = (l) => (l.edge ? `the ${l === f.support ? 'lowest' : 'highest'} price on this chart` : `price turned here ${l.n} times`);
  add('support', `Support at ${money(f.support.price)}`, `${times(f.support)[0].toUpperCase()}${times(f.support).slice(1)}.`, 1);
  add('resistance', `Resistance at ${money(f.resistance.price)}`, `${times(f.resistance)[0].toUpperCase()}${times(f.resistance).slice(1)}.`, -1);
  add('rsi', `Speed is ${f.rsi >= 70 ? 'hot' : f.rsi <= 30 ? 'cold' : 'normal'}`, `RSI is ${Math.round(f.rsi)}. ${f.rsi >= 70 ? 'It rose fast, and pauses are common from here.' : f.rsi <= 30 ? 'It fell fast, and bounces are common from here.' : 'Neither stretched up nor down.'}`);
  if (f.volume != null && (f.volume >= 1.5 || f.volume <= 0.5)) add('volume', f.volume >= 1.5 ? 'Busy trading' : 'Quiet trading', `The latest candle has ${f.volume.toFixed(1)} times the usual volume.`);
  const next = f.trend < 0
    ? `While it stays under ${money(p.fail)}, sellers are in charge. The next price to watch is ${money(p.floor)}.`
    : `${p.cap ? `The next price to watch is ${money(p.cap)}.` : 'It is at the top of this chart, so nothing above has been tested.'} A close below ${money(p.fail)} would prove this reading wrong.`;
  add('next', 'What to watch', next);
  const say = `${name} is ${dir === 'sideways' ? 'moving sideways' : `in ${dir === 'up' ? 'an up' : 'a down'} trend`}. ${f.break ? `It ${f.break.turn ? 'turned' : 'kept going'} ${f.break.up ? 'up' : 'down'} at ${money(f.break.price)}. ` : ''}${f.trend < 0 ? (f.supply[0] ? `Sellers stepped in between ${money(f.supply[0].bottom)} and ${money(f.supply[0].top)}. ` : '') : f.demand[0] ? `Buyers stepped in between ${money(f.demand[0].bottom)} and ${money(f.demand[0].top)}. ` : ''}${next}`;
  return { list: out, say, head: f.trend > 0 ? `${name} is trending up` : f.trend < 0 ? `${name} is trending down` : `${name} is moving sideways` };
}

/** What Nova draws. colors: { up, down, accent, muted }. ahead(k) gives the time k candles past the last one. */
export function draw(f, money, colors, ahead) {
  const b = f.bars, at = (i) => b[i].time, end = ahead(4), out = [], p = plan(f);
  const add = (type, i, price, time2, price2, o) => out.push({ type, p1: { time: at(i), price }, p2: { time: time2, price: price2 }, ...o });
  for (const z of [...f.demand, ...f.supply]) add('rect', z.i, z.top, end, z.bottom, { color: z.up ? colors.up : colors.down, label: z.up ? 'Buyer order block' : 'Seller order block', labelPos: 'left' });
  for (const g of f.gaps) add('rect', g.i, g.top, ahead(1), g.bottom, { color: colors.muted, label: 'Open gap', labelPos: 'right' });
  for (const x of f.breaks.slice(-2)) add('trend', x.from, x.price, at(x.i), x.price, { color: x.up ? colors.up : colors.down, width: 1, style: 'dashed', label: x.turn ? `Turned ${x.up ? 'up' : 'down'}` : 'Break', labelPos: 'center' });
  add('hray', f.support.i, f.support.price, end, f.support.price, { color: colors.up, width: 1, label: 'Support', labelPos: 'right' });
  add('hray', f.resistance.i, f.resistance.price, end, f.resistance.price, { color: colors.down, width: 1, label: 'Resistance', labelPos: 'right' });
  const [s, e] = f.trend < 0 ? f.highs : f.lows; // a line along the last two turns, in the trend's direction
  if (f.trend && s && e && (e.price - s.price) * f.trend > 0) { const m = (e.price - s.price) / (e.i - s.i); add('trend', s.i, s.price, at(f.n - 1), s.price + m * (f.n - 1 - s.i), { color: colors.accent, width: 2, label: 'Trend line', labelPos: 'left' }); }
  const hi = last(f.highs), lo = last(f.lows);
  if (lo) add('arrowUp', lo.i, lo.price - 0.3 * f.atr, at(lo.i), lo.price, { color: colors.up, text: 'Buyers', size: 12 });
  if (hi) add('arrowDown', hi.i, hi.price + 0.3 * f.atr, at(hi.i), hi.price, { color: colors.down, text: 'Sellers', size: 12 });
  const to = f.trend < 0 ? p.floor : p.cap;
  if (f.trend && to && Math.abs(to - f.price) > 0.3 * f.atr) add('arrow', f.n - 1, f.price, ahead(8), to, { color: colors.accent, width: 2, style: 'dashed', label: 'If it holds', labelPos: 'center' });
  return out;
}

/** The same facts as short lines for the AI, so its answer rests on this chart's real numbers. */
export function brief(f, symbol, tf, money) {
  const z = (l) => (l.length ? l.map((x) => `${money(x.bottom)}-${money(x.top)}${x.touched ? ' (retested)' : ''}`).join(', ') : 'none');
  return [`Symbol ${symbol}, ${tf} candles, last price ${money(f.price)}.`, `Trend: ${f.trend > 0 ? 'up' : f.trend < 0 ? 'down' : 'sideways'}. Averages: ${[20, 50, 200].map((k) => `${k}=${f.ema[k] == null ? 'n/a' : money(f.ema[k])}`).join(', ')}. RSI14 ${f.rsi.toFixed(0)}. ATR14 ${money(f.atr)}.${f.volume == null ? '' : ` Last volume ${f.volume.toFixed(1)}x usual.`}`,
    `Last breaks: ${f.breaks.slice(-3).map((x) => `${x.up ? 'above' : 'below'} ${money(x.price)}${x.turn ? ' (trend change)' : ''}`).join('; ') || 'none'}.`, `Buyer order blocks: ${z(f.demand)}. Seller order blocks: ${z(f.supply)}. Open gaps: ${z(f.gaps)}.`,
    `Support ${money(f.support.price)} (${f.support.n} turns). Resistance ${money(f.resistance.price)} (${f.resistance.n} turns).`,
    `Last 40 candles as date,open,high,low,close: ${f.bars.slice(-40).map((x) => [new Date(x.time * 1000).toISOString().slice(0, 16).replace('T00:00', ''), x.open, x.high, x.low, x.close].map((v) => (typeof v === 'number' ? Number(v.toPrecision(6)) : v)).join(',')).join(' | ')}`].join('\n');
}

const TYPES = { level: 'hray', zone: 'rect', arrow: 'arrow', line: 'trend', note: 'priceNote' };
/** Drawings the AI asked for, checked: known kinds, real prices near this chart, short labels. `ago` counts candles back from the last one. */
export function fromAi(list, f, colors, ahead) {
  if (!Array.isArray(list)) return [];
  const time = (ago) => { const k = Math.round(Number(ago) || 0); return k < 0 ? ahead(Math.min(20, -k)) : f.bars[Math.max(0, f.n - 1 - k)].time; };
  const fair = (v) => typeof v === 'number' && Number.isFinite(v) && v > f.price * 0.4 && v < f.price * 2.5;
  return list.slice(0, 12).map((d) => {
    if (!d || !Object.hasOwn(TYPES, d.kind) || !fair(d.price)) return null;
    const p2 = d.price2 ?? d.price, two = d.kind === 'zone' || d.kind === 'arrow' || d.kind === 'line';
    if (two && !fair(p2)) return null;
    return { type: TYPES[d.kind], p1: { time: time(d.ago ?? 30), price: d.price }, p2: { time: two ? time(d.ago2 ?? (d.kind === 'arrow' ? -6 : 0)) : time((d.ago ?? 30) - 6), price: p2 }, color: d.side === 'up' ? colors.up : d.side === 'down' ? colors.down : colors.accent, label: String(d.label ?? '').slice(0, 40), labelPos: d.kind === 'arrow' ? 'right' : 'left', width: d.kind === 'level' ? 1 : 2 };
  }).filter(Boolean);
}
