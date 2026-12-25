// "How it works": a drawing of the idea, the steps on it, and the last real trade it made on the open chart.
import { esc } from '../util.js';

// One example drawing per ready strategy, on a 100 by 100 field (0,0 is bottom left).
// p: the price. from, to: the points of p where it buys and sells (the green part is the time you own it).
// lines: other lines, [colour, name, points, name's place]. pins: [step number or 0, words, x, y, 'up' | 'down']. bars: trading volume.
export const SKETCH = {
  drift: { p: [[0, 36], [10, 40], [20, 35], [30, 39], [36, 38], [39, 60], [47, 57], [57, 66], [66, 62], [76, 74], [88, 80], [100, 76]], from: 5, to: 10,
    lines: [['orange', 'Price before the report', [[36, 38], [92, 38]], [76, 38]]], pins: [[1, 'Good report', 36, 38, 'down'], [2, 'Buy', 39, 60, 'up'], [3, 'Sell after 40 candles', 88, 80, 'up']] },
  quality: { p: [[0, 42], [14, 60], [26, 74], [35, 84], [42, 74], [50, 62], [58, 70], [68, 78], [78, 90], [88, 84], [100, 88]], from: 5, to: 8,
    lines: [['orange', '200 day average', [[0, 22], [50, 38], [100, 54]], [84, 49]], ['blue', 'Recent high', [[35, 84], [62, 84]], [48, 84]]], pins: [[1, 'Strong: above its average', 16, 63, 'up'], [2, 'Buy, 10% cheaper', 50, 62, 'down'], [3, 'Sell', 78, 90, 'up']] },
  breakout: { p: [[0, 44], [8, 55], [16, 45], [24, 56], [32, 46], [40, 54], [46, 66], [55, 76], [64, 71], [76, 86], [84, 84], [92, 70], [100, 66]], from: 6, to: 11,
    lines: [['blue', 'High of the last 20 candles', [[4, 58], [46, 58]], [16, 69.5]]], bars: [8, 11, 7, 10, 8, 9, 7, 10, 9, 26, 22, 16, 12, 11, 13, 10, 12, 11, 9, 14], pins: [[1, 'Buy the new high', 46, 66, 'up'], [2, 'Busy trading', 47.5, 26, 'up'], [3, 'Sell', 92, 70, 'up']] },
  sector: { p: [[0, 30], [12, 36], [25, 34], [38, 48], [50, 56], [62, 70], [75, 80], [84, 64], [90, 50], [100, 44]], from: 3, to: 8, months: [12.5, 25, 38, 50, 62, 75, 90],
    lines: [['orange', '200 day average', [[0, 26], [40, 36], [75, 56], [100, 60]], [64, 47]]], pins: [[1, 'Look every month', 12.5, 6, 'up'], [2, 'Strong: buy', 38, 48, 'up'], [3, 'Weak: sell', 90, 50, 'down']] },
  core: { p: [[0, 40], [10, 52], [20, 46], [30, 60], [40, 44], [50, 32], [60, 44], [70, 58], [80, 66], [90, 78], [100, 86]], from: 1, to: 10, dots: [1, 2, 3, 4, 5, 6, 7, 8, 9],
    lines: [['blue', 'Average price you paid', [[10, 52], [50, 47], [100, 56]], [84, 53]]], pins: [[1, 'Buy each month', 10, 52, 'up'], [2, 'Also when it is low', 50, 32, 'down'], [3, 'Hold', 100, 86, 'up']] },
  cross: { p: [[0, 58], [10, 48], [20, 36], [30, 34], [40, 50], [50, 64], [62, 76], [72, 82], [80, 68], [88, 56], [100, 42]], from: 4, to: 8,
    lines: [['blue', 'Fast average', [[0, 62], [14, 52], [28, 41], [40, 44], [54, 58], [68, 72], [80, 69], [100, 52]], [63, 66]], ['orange', 'Slow average', [[0, 56], [20, 50], [40, 44], [60, 52], [80, 69], [100, 64]], [58, 51]]], pins: [[1, 'Two averages', 12, 53, 'up'], [2, 'Cross up: buy', 40, 50, 'up'], [3, 'Cross down: sell', 80, 68, 'up']] },
  supertrend: { p: [[0, 64], [10, 54], [20, 42], [28, 38], [36, 56], [46, 66], [56, 62], [66, 78], [74, 84], [83, 66], [92, 54], [100, 48]], from: 4, to: 9,
    lines: [['red', 'Line above: falling', [[0, 78], [16, 66], [35, 54]], [13, 69]], ['green', 'Line under: rising', [[37, 38], [54, 50], [70, 64], [82, 68]], [57, 52]], ['red', '', [[84, 82], [100, 70]]]], pins: [[1, 'One line', 6, 74, 'up'], [2, 'Flips: buy', 36, 56, 'up'], [3, 'Flips back: sell', 83, 66, 'down']] },
  yearhigh: { p: [[0, 40], [10, 54], [20, 42], [30, 50], [38, 62], [48, 74], [56, 66], [66, 80], [76, 88], [86, 76], [94, 58], [100, 54]], from: 4, to: 10,
    lines: [['blue', 'Highest of the year', [[2, 56], [38, 56]], [13, 67.5]], ['orange', 'Lowest of 50 candles', [[38, 36], [56, 44], [76, 58], [100, 62]], [77, 51]]], pins: [[1, 'New high: buy', 38, 62, 'up'], [2, 'Dips are fine', 56, 66, 'down'], [3, 'Sell', 94, 58, 'down']] },
  dip: { p: [[0, 52], [12, 66], [24, 78], [34, 64], [42, 50], [48, 56], [58, 68], [68, 80], [80, 88], [90, 84], [100, 90]], from: 5, to: 7,
    lines: [['orange', '200 day average', [[0, 22], [50, 36], [100, 52]], [84, 47]]], pins: [[1, 'Rising: above its average', 14, 68, 'up'], [2, 'RSI turns up: buy', 48, 56, 'down'], [3, 'Bounce: sell', 68, 80, 'up']] },
  rsi2: { p: [[0, 50], [14, 62], [28, 72], [38, 76], [44, 60], [48, 50], [55, 66], [62, 74], [74, 82], [86, 80], [100, 88]], from: 5, to: 6,
    lines: [['orange', '200 day average', [[0, 20], [50, 32], [100, 46]], [84, 41]], ['blue', '5 candle average', [[26, 66], [38, 72], [48, 64], [55, 62], [70, 74]], [67, 73]]], pins: [[1, 'Rising: above its average', 12, 60, 'up'], [2, 'Sharp drop: buy', 48, 50, 'down'], [3, 'Bounce: sell', 55, 66, 'up']] },
  momentum: { p: [[0, 24], [12, 32], [24, 30], [36, 44], [48, 52], [58, 64], [68, 74], [76, 78], [84, 58], [92, 36], [100, 32]], from: 4, to: 9, band: [40, 48, 'Last month left out'],
    lines: [['orange', 'Price a year ago', [[48, 24], [60, 31], [76, 40], [100, 58]], [66, 34]]], pins: [[1, 'The year before', 12, 32, 'up'], [2, 'Up: buy', 48, 52, 'up'], [3, 'Down: sell', 92, 36, 'down']] },
  zscore: { p: [[0, 54], [10, 62], [20, 54], [30, 62], [40, 48], [47, 28], [54, 40], [62, 58], [72, 66], [84, 60], [100, 68]], from: 5, to: 7,
    lines: [['blue', 'Its average', [[0, 56], [30, 58], [50, 54], [70, 58], [100, 63]], [84, 59]], ['green', 'Unusually low', [[0, 38], [30, 40], [50, 32], [70, 38], [100, 45]], [16, 39]]], pins: [[1, 'Normal distance', 20, 54, 'up'], [2, 'Far below: buy', 47, 28, 'down'], [3, 'Back to normal: sell', 62, 58, 'up']] },
  voltarget: { p: [[0, 36], [12, 30], [22, 40], [30, 52], [40, 58], [50, 66], [60, 74], [70, 80], [80, 72], [88, 58], [100, 50]], from: 3, to: 9, sizes: [[34, 30, 'Calm: buys more'], [62, 14, 'Wild: buys less']],
    lines: [['orange', '100 day average', [[0, 44], [22, 42], [40, 45], [70, 58], [88, 64], [100, 63]], [6, 44]]], pins: [[1, 'Above its average: buy', 30, 52, 'up'], [2, 'Size', 46, 20, 'up'], [3, 'Below: sell', 88, 58, 'up']] },
  monthturn: { p: [[0, 40], [12, 48], [24, 44], [36, 48], [52, 58], [70, 70], [80, 62], [90, 66], [100, 60]], from: 3, to: 5, band: [36, 70, 'Days you own it'], months: [52],
    lines: [], pins: [[1, 'The 26th: buy', 36, 48, 'down'], [2, 'New month', 52, 58, 'up'], [3, 'The 4th: sell', 70, 70, 'up']] },
  squeeze: { p: [[0, 48], [8, 60], [16, 42], [24, 53], [32, 48], [40, 51], [48, 50], [55, 64], [64, 76], [74, 84], [82, 80], [91, 62], [100, 56]], from: 7, to: 11,
    lines: [['blue', 'Bands', [[0, 74], [14, 70], [28, 58], [46, 55], [58, 72], [74, 94], [100, 90]], [6, 73]], ['blue', '', [[0, 28], [14, 32], [28, 43], [46, 46], [58, 34], [74, 34], [100, 44]]], ['orange', 'Middle', [[0, 51], [28, 50], [48, 50], [62, 56], [78, 66], [100, 67]], [74, 64]]], pins: [[1, 'Very calm', 38, 46, 'down'], [2, 'Breaks out: buy', 55, 64, 'up'], [3, 'Under the middle: sell', 91, 62, 'down']] },
};

const W = 640, H = 250, PAD = { l: 14, r: 14, t: 34, b: 30 };
const px = (x) => PAD.l + (x / 100) * (W - PAD.l - PAD.r), py = (y) => H - PAD.b - (y / 100) * (H - PAD.t - PAD.b);
const n1 = (v) => Math.round(v * 10) / 10;
/** A soft curve through every point that never swings past them, as an SVG path. */
function curve(pts, a = 0, b = pts.length - 1) {
  const s = pts.map((q, i) => { // slope at each point: flat at a turn
    const l = pts[i - 1], r = pts[i + 1]; if (!l || !r) return 0;
    const m = (q[1] - l[1]) / (q[0] - l[0]), n = (r[1] - q[1]) / (r[0] - q[0]);
    return m * n <= 0 ? 0 : (2 * m * n) / (m + n);
  });
  let d = `M${n1(pts[a][0])} ${n1(pts[a][1])}`;
  for (let i = a; i < b; i++) { const [x0, y0] = pts[i], [x1, y1] = pts[i + 1], t = (x1 - x0) / 3; d += `C${n1(x0 + t)} ${n1(y0 + s[i] * t)} ${n1(x1 - t)} ${n1(y1 - s[i + 1] * t)} ${n1(x1)} ${n1(y1)}`; }
  return d;
}
const wide = (text) => text.length * 6.5 + 4;
function pin([n, text, x, y, side], kind = '') {
  const w = wide(text) + (n ? 26 : 12), X = px(x), Y = py(y), left = Math.max(2, Math.min(W - w - 2, X - w / 2)), top = side === 'up' ? Math.max(2, Y - 38) : Math.min(H - 25, Y + 15), mid = top + 11.5;
  return `<g class="hp ${kind}"><path class="hp-stem" d="M${n1(X)} ${n1(side === 'up' ? top + 23 : top)}L${n1(X)} ${n1(Y + (side === 'up' ? -6 : 6))}"/><rect x="${n1(left)}" y="${n1(top)}" width="${n1(w)}" height="23" rx="11.5"/>
    ${n ? `<circle cx="${n1(left + 11.5)}" cy="${n1(mid)}" r="8"/><text class="hp-n" x="${n1(left + 11.5)}" y="${n1(mid + 3.8)}" text-anchor="middle">${n}</text>` : ''}<text x="${n1(left + (n ? 24 : 7))}" y="${n1(mid + 4)}">${esc(text)}</text></g>`;
}

/** The example drawing of a ready strategy, or '' when there is none. */
export function sketchSvg(id, label) {
  const k = SKETCH[id]; if (!k) return '';
  const P = k.p.map(([x, y]) => [px(x), py(y)]), base = H - PAD.b;
  const [bx, by] = P[k.from], [sx, sy] = P[k.to];
  const kindOf = ([, , x, y]) => (x === k.p[k.from][0] && y === k.p[k.from][1] ? 'buy' : x === k.p[k.to][0] && y === k.p[k.to][1] && id !== 'core' ? 'sell' : '');
  return `<svg class="how-pic" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(label)}">
    ${k.band ? `<rect class="hs-band" x="${n1(px(k.band[0]))}" y="${PAD.t - 12}" width="${n1(px(k.band[1]) - px(k.band[0]))}" height="${base - PAD.t + 12}"/><text class="hs-note" x="${n1((px(k.band[0]) + px(k.band[1])) / 2)}" y="${base + 16}" text-anchor="middle">${esc(k.band[2])}</text>` : ''}
    ${(k.months ?? []).map((x) => `<path class="hs-month" d="M${n1(px(x))} ${PAD.t - 6}V${base}"/>`).join('')}
    ${(k.bars ?? []).map((h, i, all) => { const w = (W - PAD.l - PAD.r) / all.length; return `<rect class="hs-bar${h > 20 ? ' hot' : ''}" x="${n1(PAD.l + i * w + 3)}" y="${n1(base - h * 1.6)}" width="${n1(w - 6)}" height="${n1(h * 1.6)}" rx="2"/>`; }).join('')}
    ${(k.sizes ?? []).map(([x, h, words]) => `<rect class="hs-bar hot" x="${n1(px(x))}" y="${n1(base - h)}" width="54" height="${h}" rx="3"/><text class="hs-note" x="${n1(px(x) + 27)}" y="${base + 16}" text-anchor="middle">${esc(words)}</text>`).join('')}
    <path class="hs-own" d="${curve(P, k.from, k.to)}L${n1(sx)} ${base}L${n1(bx)} ${base}Z"/>
    ${k.lines.map(([c, name, pts, at]) => `<path class="hs-line ${c}" d="${curve(pts.map(([x, y]) => [px(x), py(y)]))}"/>${name ? `<text class="hs-name ${c}" x="${n1(px(at[0]))}" y="${n1(py(at[1]) + 15)}" text-anchor="middle">${esc(name)}</text>` : ''}`).join('')}
    <path class="hs-price" d="${curve(P)}"/><path class="hs-hold" d="${curve(P, k.from, k.to)}"/>
    ${(k.dots ?? []).map((i) => `<circle class="hs-dot buy" cx="${n1(P[i][0])}" cy="${n1(P[i][1])}" r="4.5"/>`).join('')}
    <circle class="hs-dot buy" cx="${n1(bx)}" cy="${n1(by)}" r="5.5"/>${id === 'core' ? '' : `<circle class="hs-dot sell" cx="${n1(sx)}" cy="${n1(sy)}" r="5.5"/>`}
    ${k.pins.map((q) => pin(q, kindOf(q))).join('')}</svg>`;
}

/** A finished trade on real candles: closes around it, and the prices it really bought and sold at. */
export function tradeSvg(bars, a, b, label, up, short = false, paid = null, got = null) {
  const price = (i) => (i === a ? paid : i === b ? got : null) ?? bars[i].close;
  const gap = Math.max(12, Math.round((b - a) * 0.35)), from = Math.max(0, a - gap), to = Math.min(bars.length - 1, b + gap), step = Math.max(1, Math.ceil((to - from) / 220));
  const idx = []; for (let i = from; i <= to; i++) if (i === a || i === b || i === to || (i - from) % step === 0) idx.push(i);
  const c = idx.map(price), lo = Math.min(...c), hi = Math.max(...c), y = (v) => H - PAD.b - ((v - lo) / (hi - lo || 1)) * (H - PAD.t - PAD.b - 8), x = (i) => PAD.l + ((i - from) / (to - from || 1)) * (W - PAD.l - PAD.r);
  const line = (list) => `M${list.map((i) => `${n1(x(i))} ${n1(y(price(i)))}`).join('L')}`, held = idx.filter((i) => i >= a && i <= b), base = H - PAD.b;
  const at = (i, text, kind) => { const Y = y(price(i)); return `<circle class="hs-dot ${kind}" cx="${n1(x(i))}" cy="${n1(Y)}" r="5.5"/>${pin([0, text, ((x(i) - PAD.l) / (W - PAD.l - PAD.r)) * 100, ((base - Y) / (H - PAD.t - PAD.b)) * 100, Y > H / 2 ? 'down' : 'up'], kind)}`; };
  return `<svg class="how-pic real" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(label)}"><path class="hs-own${up ? '' : ' lost'}" d="${line(held)}L${n1(x(b))} ${base}L${n1(x(a))} ${base}Z"/><path class="hs-price" d="${line(idx)}"/><path class="hs-hold${up ? '' : ' lost'}" d="${line(held)}"/>${at(a, short ? 'Sold short' : 'Bought', 'buy')}${at(b, short ? 'Bought back' : 'Sold', 'sell')}</svg>`;
}

const span = (sec) => { const d = sec / 86400; if (d < 1.5) return d < 1 / 24 ? 'under an hour' : d < 1 ? `${Math.round(d * 24)} hours` : '1 day'; if (d < 60) return `${Math.round(d)} days`; if (d < 700) return `${Math.round(d / 30.4)} months`; return `${Math.round((d / 365.25) * 10) / 10} years`; };
/** What it is like to follow: how often it trades, how long it holds, how often it is right. Null without a finished trade. */
export function habits(trades, times) {
  const done = trades.filter((x) => times[x.entryIndex] != null && times[x.exitIndex] != null); if (!done.length || times.length < 2) return null;
  const years = (times[times.length - 1] - times[0]) / (365.25 * 86400), year = done.length / Math.max(years, 1 / 365), mean = (f) => done.reduce((s, x) => s + f(x), 0) / done.length;
  const won = done.filter((x) => x.pnl > 0), lost = done.filter((x) => x.pnl <= 0), avg = (l) => (l.length ? l.reduce((s, x) => s + x.pnlPct, 0) / l.length : null);
  return { often: year >= 1.5 ? `${Math.round(year)} times a year` : year >= 0.8 ? 'About once a year' : `Once every ${Math.round(1 / year)} years`, holds: span(mean((x) => times[x.exitIndex] - times[x.entryIndex])), right: Math.round((won.length / done.length) * 100), win: avg(won), loss: avg(lost), count: done.length };
}
