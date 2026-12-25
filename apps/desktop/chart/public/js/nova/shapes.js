// The drawing tools TradingView has and Wickline did not. Each tool is one entry in SHAPES: its name,
// how many points it takes, an icon, and `build`, which turns the points (in pixels) into a short list
// of marks. The same list is painted and hit-tested, so what you see is what you can grab.

const FIB = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1];
const FIB_COLORS = { 0: '#8E8A82', 0.236: '#EC5246', 0.25: '#FF9800', 0.382: '#FF9800', 0.5: '#34B886', 0.618: '#00BCD4', 0.75: '#4FA3F7', 0.786: '#4FA3F7', 1: '#8E8A82' };
const TIMES = [0, 1, 2, 3, 5, 8, 13, 21, 34];
const lerp = (a, b, k) => a + (b - a) * k;
const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
const dist = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
const FAR = 6000;

/** From a through b and on past the edge of the chart. */
function beyond(a, b) {
  const l = dist(a, b) || 1;
  return [a[0] + ((b[0] - a[0]) / l) * FAR, a[1] + ((b[1] - a[1]) / l) * FAR];
}

/** Collects the marks of one drawing. */
class Pen {
  constructor(color, width, dash) { this.marks = []; this.color = color; this.width = width; this.dash = dash; }
  line(pts, o = {}) { this.marks.push({ kind: 'line', pts, color: this.color, width: this.width, dash: this.dash, ...o }); return this; }
  thin(pts, o = {}) { return this.line(pts, { width: 1, dash: [], ...o }); }
  dashed(pts, o = {}) { return this.line(pts, { width: 1, dash: [4, 4], ...o }); }
  area(pts, o = {}) { return this.line(pts, { close: true, fill: 0.15, ...o }); }
  text(text, x, y, o = {}) { this.marks.push({ kind: 'text', text: String(text), x, y, color: this.color, align: 'center', size: 12, ...o }); return this; }
  tag(text, x, y, o = {}) { return this.text(text, x, y, { bg: this.color, size: 11, ...o }); }
}

const ellipse = (cx, cy, rx, ry, from = 0, to = Math.PI * 2) => {
  const n = Math.max(12, Math.min(160, Math.round((Math.max(rx, ry) * Math.abs(to - from)) / 6)));
  return Array.from({ length: n + 1 }, (_, i) => { const a = lerp(from, to, i / n); return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)]; });
};
const quad = (a, c, b, n = 40) => Array.from({ length: n + 1 }, (_, i) => {
  const t = i / n, u = 1 - t;
  return [u * u * a[0] + 2 * u * t * c[0] + t * t * b[0], u * u * a[1] + 2 * u * t * c[1] + t * t * b[1]];
});
const cubic = (a, c, d, b, n = 60) => Array.from({ length: n + 1 }, (_, i) => {
  const t = i / n, u = 1 - t, k = [u ** 3, 3 * u * u * t, 3 * u * t * t, t ** 3];
  return [k[0] * a[0] + k[1] * c[0] + k[2] * d[0] + k[3] * b[0], k[0] * a[1] + k[1] * c[1] + k[2] * d[1] + k[3] * b[1]];
});
const box = (a, b) => [[a[0], a[1]], [b[0], a[1]], [b[0], b[1]], [a[0], b[1]]];
const head = (pen, a, b, s = 12) => {
  const g = Math.atan2(b[1] - a[1], b[0] - a[0]);
  pen.area([b, [b[0] - s * Math.cos(g - 0.45), b[1] - s * Math.sin(g - 0.45)], [b[0] - s * Math.cos(g + 0.45), b[1] - s * Math.sin(g + 0.45)]], { fill: 1, width: 1, dash: [] });
};
const pctOf = (from, to) => (from ? `${to >= from ? '+' : ''}${(((to - from) / Math.abs(from)) * 100).toFixed(2)}%` : '');

/** Straight line of best fit through the closes, and how far they spread around it. */
export function regression(closes) {
  const n = closes.length;
  if (n < 2) return null;
  const mx = (n - 1) / 2, my = closes.reduce((s, v) => s + v, 0) / n;
  let sxy = 0, sxx = 0;
  closes.forEach((v, i) => { sxy += (i - mx) * (v - my); sxx += (i - mx) ** 2; });
  const slope = sxy / sxx, start = my - slope * mx;
  const dev = Math.sqrt(closes.reduce((s, v, i) => s + (v - start - slope * i) ** 2, 0) / n);
  return { start, end: start + slope * (n - 1), dev };
}

/** The ratios harmonic patterns are read by: how much of the leg before it each leg took back. */
export const ratio = (a, b, c) => (Math.abs(b - a) > 0 ? Math.abs(c - b) / Math.abs(b - a) : 0);

function fork(pen, [a, b, c], start) {
  const m = mid(b, c), end = beyond(start, m), dx = end[0] - start[0], dy = end[1] - start[1];
  const at = (p) => [p, [p[0] + dx, p[1] + dy]];
  const [hb, hc] = [mid(m, b), mid(m, c)];
  const band = (p, q, color) => { const [p1, p2] = at(p), [q1, q2] = at(q); pen.line([p1, p2, q2, q1], { close: true, fill: 0.08, color, width: 0 }); };
  band(b, hb, '#4FA3F7'); band(hb, hc, '#34B886'); band(hc, c, '#4FA3F7');
  pen.line([start, end]).line([b, c]).line(at(b)).line(at(c)).thin(at(hb)).thin(at(hc));
  if (start !== a) pen.dashed([a, b]);
}

function waves(pen, P, names) {
  pen.line(P);
  P.forEach((p, i) => {
    const near = P[i - 1] || P[i + 1];
    const up = !near || p[1] <= near[1];
    if (names[i]) pen.text(names[i], p[0], p[1] + (up ? -14 : 14), { size: 13, bold: true });
  });
}

function harmonic(pen, P, pts, names) {
  const fill = (i) => pen.line([P[i], P[i + 1], P[i + 2]], { close: true, fill: 0.16, width: 0 });
  if (P.length >= 3) fill(0);
  if (P.length >= 5) fill(2);
  pen.line(P);
  const link = (i, j, text) => { if (P[j]) { pen.dashed([P[i], P[j]]); const m = mid(P[i], P[j]); pen.tag(text, m[0], m[1]); } };
  const v = pts.map((p) => p.price), r = (a, b, c) => ratio(v[a], v[b], v[c]).toFixed(3);
  link(0, 2, r(0, 1, 2)); link(1, 3, r(1, 2, 3)); link(2, 4, r(2, 3, 4));
  if (P[4]) link(0, 4, (Math.abs(v[4] - v[1]) / (Math.abs(v[1] - v[0]) || 1)).toFixed(3));
  P.forEach((p, i) => pen.text(names[i], p[0], p[1] + (i % 2 === (P[1][1] < P[0][1] ? 1 : 0) ? -13 : 13), { bold: true }));
}

const bubble = (pen, text, x, y, o = {}) => pen.tag(text || 'Text', x, y, { pad: 8, size: 12, ...o });

const S = 'stroke="currentColor" stroke-width="1.6" fill="none" stroke-linecap="round" stroke-linejoin="round"';
const ic = (d, more = '') => `<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="${d}" ${S}/>${more}</svg>`;
const icT = (d, text, y = 9, x = 12) => ic(d, `<text x="${x}" y="${y}" text-anchor="middle" font-size="7.5" font-weight="700" fill="currentColor">${text}</text>`);

/** One mark drawn at a point: polygons on a 24 x 24 grid. */
const icon = (label, polys, svg) => ({
  label, points: 1, color: '#FF9800', icon: svg,
  build: (pen, { P: [[x, y]], d }) => {
    const s = (d.size || 26) / 24;
    for (const { pts, open } of polys) pen.line(pts.map(([px, py]) => [x + (px - 12) * s, y + (py - 12) * s]), { close: !open, fill: open ? 0 : 1, width: open ? 3 * s : 1, dash: [] });
  },
});
const star = Array.from({ length: 10 }, (_, i) => { const a = -Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 4.4 : 10.5; return [12 + r * Math.cos(a), 12 + r * Math.sin(a)]; });

/** points: how many clicks; Infinity: click as many as you like and finish on the last one again. */
export const SHAPES = {
  // --- Lines -------------------------------------------------------------------------------------
  infoLine: {
    label: 'Info line', points: 2, color: '#4FA3F7', stroke: true, flat: true,
    icon: ic('M4 20L15 9', '<rect x="13" y="3" width="8" height="6" rx="1.5" stroke="currentColor" stroke-width="1.6" fill="none"/>'),
    build: (pen, { P: [a, b], pts: [p, q], fmt, logical }) => {
      const deg = (Math.atan2(a[1] - b[1], b[0] - a[0]) * 180) / Math.PI;
      pen.line([a, b]).tag(`${fmt(q.price - p.price)} (${pctOf(p.price, q.price)})\n${Math.round(logical(q.time) - logical(p.time))} bars, ${deg.toFixed(1)}°`, b[0] + 12, b[1] - 24, { align: 'left' });
    },
  },
  trendAngle: {
    label: 'Trend angle', points: 2, color: '#4FA3F7', stroke: true, flat: true, icon: ic('M4 19L18 5M4 19h15M11 19a7 7 0 0 0-2-5'),
    build: (pen, { P: [a, b] }) => {
      const g = Math.atan2(b[1] - a[1], b[0] - a[0]), r = Math.min(40, dist(a, b) / 2);
      pen.line([a, b]).dashed([a, [a[0] + Math.max(50, r + 14), a[1]]]).thin(ellipse(a[0], a[1], r, r, 0, g));
      pen.text(`${((-g * 180) / Math.PI).toFixed(1)}°`, a[0] + r + 24, a[1] + (g > 0 ? 14 : -10));
    },
  },
  crossLine: {
    label: 'Cross line', points: 1, color: '#FF9800', stroke: true, icon: ic('M3 12h18M12 3v18'),
    build: (pen, { P: [[x, y]], size }) => pen.line([[0, y], [size.width, y]]).line([[x, 0], [x, size.height]]),
  },
  // --- Channels ----------------------------------------------------------------------------------
  regressionTrend: {
    label: 'Regression trend', points: 2, color: '#4FA3F7', priceOnly: true, icon: ic('M4 15L20 7M4 19L20 11M4 11L20 3'),
    build: (pen, { P, pts: [p, q], bars, logical, xAt, yAt }) => {
      const [i, j] = [p, q].map((v) => Math.max(0, Math.min(bars.length - 1, Math.round(logical(v.time))))).sort((a, b) => a - b);
      const r = regression(bars.slice(i, j + 1).map((b) => b.close));
      if (!r) { pen.line(P); return; }
      const row = (k) => [[xAt(i), yAt(r.start + k * r.dev)], [xAt(j), yAt(r.end + k * r.dev)]];
      const [up, base, low] = [row(2), row(0), row(-2)];
      pen.line([...up, ...[...base].reverse()], { close: true, fill: 0.12, width: 0 }).line([...base, ...[...low].reverse()], { close: true, fill: 0.12, width: 0, color: '#EC5246' });
      pen.line(up).line(low, { color: '#EC5246' }).dashed(base);
    },
  },
  flatChannel: {
    label: 'Flat top/bottom', points: 3, color: '#4FA3F7', stroke: true, icon: ic('M4 14L20 5M4 19h16'),
    build: (pen, { P: [a, b, c] }) => pen.line([a, b, [b[0], c[1]], [a[0], c[1]]], { close: true, fill: 0.12, width: 0 }).line([a, b]).line([[a[0], c[1]], [b[0], c[1]]]),
  },
  disjointChannel: {
    label: 'Disjoint channel', points: 3, color: '#4FA3F7', stroke: true, icon: ic('M4 10L20 4M4 14L20 20'),
    build: (pen, { P: [a, b, c] }) => {
      const l = [a[0], c[1] + (b[1] - a[1])], r = [b[0], c[1]];
      pen.line([a, b, r, l], { close: true, fill: 0.12, width: 0 }).line([a, b]).line([l, r]);
    },
  },
  // --- Pitchforks --------------------------------------------------------------------------------
  pitchfork: { label: 'Pitchfork', points: 3, color: '#EC5246', stroke: true, icon: ic('M3 21L21 3M8 10L15 3M14 16L21 9M8 10l6 6'), build: (pen, { P }) => fork(pen, P, P[0]) },
  schiff: { label: 'Schiff pitchfork', points: 3, color: '#EC5246', stroke: true, icon: ic('M4 17L21 6M8 9l12-7M12 20l9-6M8 9l4 11'), build: (pen, { P }) => fork(pen, P, [P[0][0], (P[0][1] + P[1][1]) / 2]) },
  modSchiff: { label: 'Modified Schiff pitchfork', points: 3, color: '#EC5246', stroke: true, icon: ic('M6 15L21 7M8 8l12-6M11 20l10-6M8 8l3 12M3 20l3-5'), build: (pen, { P }) => fork(pen, P, mid(P[0], P[1])) },
  // --- Fibonacci ---------------------------------------------------------------------------------
  fibTime: {
    label: 'Fib time zone', points: 2, color: '#4FA3F7', icon: ic('M4 4v16M7 4v16M12 4v16M20 4v16'),
    build: (pen, { P: [a, b], size }) => {
      pen.dashed([a, b]);
      for (const k of TIMES) { const x = a[0] + (b[0] - a[0]) * k; pen.thin([[x, 0], [x, size.height]]).text(k, x + 4, size.height - 10, { align: 'left', size: 11 }); }
    },
  },
  fibTrendTime: {
    label: 'Trend-based fib time', points: 3, color: '#4FA3F7', icon: ic('M3 18l4-9 4 6M14 4v16M17 4v16M21 4v16'),
    build: (pen, { P: [a, b, c], size }) => {
      pen.dashed([a, b, c]);
      for (const k of [0, 0.382, 0.618, 1, 1.618, 2.618]) { const x = c[0] + (b[0] - a[0]) * k; pen.thin([[x, 0], [x, size.height]], { color: FIB_COLORS[k] || pen.color }).text(k, x + 4, size.height - 10, { align: 'left', size: 11, color: FIB_COLORS[k] || pen.color }); }
    },
  },
  fibFan: {
    label: 'Fib speed resistance fan', points: 2, color: '#8E8A82', icon: ic('M4 20L20 4M4 20L20 10M4 20L20 15M4 20L10 4M4 20L15 4'),
    build: (pen, { P: [a, b] }) => {
      pen.thin(box(a, b), { close: true });
      for (const k of FIB) {
        const color = FIB_COLORS[k], p = [b[0], lerp(a[1], b[1], k)], q = [lerp(a[0], b[0], k), b[1]];
        if (k) pen.thin([a, beyond(a, p)], { color }).text(k, b[0] + 6, p[1], { align: 'left', size: 10, color });
        if (k && k < 1) pen.thin([a, beyond(a, q)], { color });
      }
    },
  },
  fibCircles: {
    label: 'Fib circles', points: 2, color: '#8E8A82', icon: ic('M12 12m-9 0a9 9 0 1 0 18 0a9 9 0 1 0-18 0M12 12m-5 0a5 5 0 1 0 10 0a5 5 0 1 0-10 0M12 12m-2 0a2 2 0 1 0 4 0a2 2 0 1 0-4 0'),
    build: (pen, { P: [a, b] }) => {
      const m = mid(a, b), r = dist(a, b) / 2;
      pen.dashed([a, b]);
      for (const k of [0.236, 0.382, 0.5, 0.618, 0.786, 1, 1.618]) pen.thin(ellipse(m[0], m[1], r * k, r * k), { color: FIB_COLORS[k] || '#E040FB' }).text(k, m[0], m[1] + r * k - 7, { size: 10, color: FIB_COLORS[k] || '#E040FB' });
    },
  },
  fibSpiral: {
    label: 'Fib spiral', points: 2, color: '#FF9800', stroke: true, icon: ic('M12 12a2 2 0 0 1 3 2a4 4 0 0 1-6 1a6 6 0 0 1 2-9a8 8 0 0 1 10 6'),
    build: (pen, { P: [a, b] }) => {
      const g = Math.atan2(b[1] - a[1], b[0] - a[0]), r = dist(a, b), grow = Math.log(1.618) / (Math.PI / 2);
      pen.dashed([a, b]).line(Array.from({ length: 241 }, (_, i) => { const w = lerp(-4 * Math.PI, 2 * Math.PI, i / 240); const q = r * Math.exp(grow * w); return [a[0] + q * Math.cos(g + w), a[1] + q * Math.sin(g + w)]; }));
    },
  },
  fibArcs: {
    label: 'Fib speed resistance arcs', points: 2, color: '#8E8A82', icon: ic('M3 6a9 9 0 0 0 18 0M7 6a5 5 0 0 0 10 0M10 6a2 2 0 0 0 4 0'),
    build: (pen, { P: [a, b] }) => {
      const r = dist(a, b), down = a[1] > b[1];
      pen.dashed([a, b]);
      for (const k of [0.236, 0.382, 0.5, 0.618, 0.786, 1]) pen.thin(ellipse(b[0], b[1], r * k, r * k, 0, down ? Math.PI : -Math.PI), { color: FIB_COLORS[k] }).text(k, b[0], b[1] + (down ? 1 : -1) * (r * k - 8), { size: 10, color: FIB_COLORS[k] });
    },
  },
  fibWedge: {
    label: 'Fib wedge', points: 3, color: '#8E8A82', icon: ic('M3 12L20 4M3 12L20 20M9 9a7 7 0 0 1 0 6M15 6.500a14 14 0 0 1 0 11'),
    build: (pen, { P: [a, b, c] }) => {
      const g1 = Math.atan2(b[1] - a[1], b[0] - a[0]);
      let g2 = Math.atan2(c[1] - a[1], c[0] - a[0]);
      while (g2 - g1 > Math.PI) g2 -= 2 * Math.PI;
      while (g2 - g1 < -Math.PI) g2 += 2 * Math.PI;
      const r = dist(a, b);
      pen.line([a, b]).line([a, [a[0] + r * Math.cos(g2), a[1] + r * Math.sin(g2)]]);
      for (const k of FIB.slice(1)) pen.thin(ellipse(a[0], a[1], r * k, r * k, g1, g2), { color: FIB_COLORS[k] });
    },
  },
  pitchfan: {
    label: 'Pitchfan', points: 3, color: '#EC5246', icon: ic('M4 20L20 4M4 20L20 12M4 20L12 4'),
    build: (pen, { P: [a, b, c] }) => {
      pen.thin([b, c]);
      for (const k of [0, 0.25, 0.5, 0.75, 1]) pen.line([a, beyond(a, [lerp(b[0], c[0], k), lerp(b[1], c[1], k)])], { width: k === 0.5 ? 2 : 1, color: k === 0.5 ? pen.color : FIB_COLORS[k] || pen.color });
    },
  },
  // --- Gann --------------------------------------------------------------------------------------
  gannBox: {
    label: 'Gann box', points: 2, color: '#8E8A82', icon: ic('M4 4h16v16H4zM4 9h16M4 14h16M9 4v16M14 4v16'),
    build: (pen, { P: [a, b] }) => {
      pen.line(box(a, b), { close: true, fill: 0.05, width: 0 });
      for (const k of [0, 0.25, 0.382, 0.5, 0.618, 0.75, 1]) {
        const color = FIB_COLORS[k], x = lerp(a[0], b[0], k), y = lerp(a[1], b[1], k);
        pen.thin([[x, a[1]], [x, b[1]]], { color }).thin([[a[0], y], [b[0], y]], { color });
        pen.text(k, Math.min(a[0], b[0]) - 6, y, { align: 'right', size: 10, color });
      }
    },
  },
  gannSquare: {
    label: 'Gann square', points: 2, color: '#8E8A82', icon: ic('M4 4h16v16H4zM4 20L20 4M4 20L20 12M4 20L12 4'),
    build: (pen, { P: [a, b] }) => {
      const at = (kx, ky) => [lerp(a[0], b[0], kx), lerp(a[1], b[1], ky)];
      for (let i = 0; i <= 5; i++) pen.thin([at(i / 5, 0), at(i / 5, 1)]).thin([at(0, i / 5), at(1, i / 5)]);
      [[1, 1], [1, 0.5], [0.5, 1], [1, 0.25], [0.25, 1]].forEach(([kx, ky], i) => pen.thin([a, at(kx, ky)], { color: ['#EC5246', '#4FA3F7', '#4FA3F7', '#34B886', '#34B886'][i] }));
      for (const k of [0.2, 0.4, 0.6, 0.8, 1]) pen.thin(Array.from({ length: 31 }, (_, i) => at(k * Math.cos((i / 30) * (Math.PI / 2)), k * Math.sin((i / 30) * (Math.PI / 2)))), { color: '#FF9800' });
    },
  },
  gannFan: {
    label: 'Gann fan', points: 2, color: '#8E8A82', icon: ic('M4 20L20 4M4 20L20 12M4 20L20 16M4 20L12 4M4 20L8 4'),
    build: (pen, { P: [a, b] }) => {
      const colors = ['#8E8A82', '#EC5246', '#FF9800', '#FFB74D', '#34B886', '#00BCD4', '#4FA3F7', '#9C27B0', '#E040FB'];
      [[1, 8], [1, 4], [1, 3], [1, 2], [1, 1], [2, 1], [3, 1], [4, 1], [8, 1]].forEach(([t, p], i) => {
        const to = [a[0] + (b[0] - a[0]) * (p > 1 ? 1 / p : 1), a[1] + (b[1] - a[1]) * (t > 1 ? 1 / t : 1)];
        pen.line([a, beyond(a, to)], { color: colors[i], width: t === p ? 2 : 1 }).text(`${t}/${p}`, to[0] + 4, to[1], { align: 'left', size: 10, color: colors[i] });
      });
    },
  },
  // --- Chart patterns ----------------------------------------------------------------------------
  xabcd: { label: 'XABCD pattern', points: 5, color: '#4FA3F7', stroke: true, icon: ic('M3 19L8 6l4 8 4-6 5 11M3 19l9-5 9 5'), build: (pen, { P, pts }) => harmonic(pen, P, pts, 'XABCD') },
  cypher: { label: 'Cypher pattern', points: 5, color: '#34B886', stroke: true, icon: ic('M3 19L8 9l4 5 5-10 4 12M3 19l9-5 9 2'), build: (pen, { P, pts }) => harmonic(pen, P, pts, 'XABCD') },
  headShoulders: {
    label: 'Head and shoulders', points: 7, color: '#34B886', stroke: true, icon: ic('M2 19l4-7 3 4 3-11 3 11 3-4 4 7M2 16h20'),
    build: (pen, { P }) => {
      for (const i of [0, 2, 4]) if (P[i + 2]) pen.line([P[i], P[i + 1], P[i + 2]], { close: true, fill: 0.14, width: 0 });
      pen.line(P);
      if (P[4]) pen.dashed([beyond(P[4], P[2]), beyond(P[2], P[4])]);
      ['', 'Left shoulder', '', 'Head', '', 'Right shoulder'].forEach((n, i) => { if (n && P[i]) pen.tag(n, P[i][0], P[i][1] + (P[i][1] <= P[i - 1][1] ? -14 : 14)); });
    },
  },
  abcd: {
    label: 'ABCD pattern', points: 4, color: '#34B886', stroke: true, icon: ic('M4 19L9 6l5 8 6-10'),
    build: (pen, { P, pts }) => {
      waves(pen, P, 'ABCD');
      const v = pts.map((p) => p.price), link = (i) => { if (P[i + 2]) { const m = mid(P[i], P[i + 2]); pen.dashed([P[i], P[i + 2]]).tag(ratio(v[i], v[i + 1], v[i + 2]).toFixed(3), m[0], m[1]); } };
      link(0); link(1);
    },
  },
  trianglePattern: {
    label: 'Triangle pattern', points: 4, color: '#9C27B0', stroke: true, icon: ic('M3 18L6 5l5 10 4-7M6 5l15 7L3 18'),
    build: (pen, { P }) => {
      waves(pen, P, 'ABCD');
      if (!P[3]) return;
      const [a, b, c, d] = P, m1 = (c[1] - a[1]) / (c[0] - a[0] || 1), m2 = (d[1] - b[1]) / (d[0] - b[0] || 1);
      const x = m1 === m2 ? d[0] : (b[1] - a[1] + m1 * a[0] - m2 * b[0]) / (m1 - m2);
      const end = x > d[0] && x < d[0] + 3000 ? x : d[0] + 60;
      pen.dashed([a, [end, a[1] + m1 * (end - a[0])]]).dashed([b, [end, b[1] + m2 * (end - b[0])]]);
      pen.line([a, b, [end, b[1] + m2 * (end - b[0])], [end, a[1] + m1 * (end - a[0])]], { close: true, fill: 0.1, width: 0 });
    },
  },
  threeDrives: {
    label: 'Three drives pattern', points: 7, color: '#9C27B0', stroke: true, icon: ic('M2 20l4-7 3 4 4-8 3 4 5-10'),
    build: (pen, { P, pts }) => {
      waves(pen, P, ['', '1', '', '2', '', '3', '']);
      const v = pts.map((p) => p.price);
      for (const i of [1, 3]) if (P[i + 2]) { const m = mid(P[i], P[i + 2]); pen.dashed([P[i], P[i + 2]]).tag(ratio(v[i], v[i + 1], v[i + 2]).toFixed(3), m[0], m[1]); }
    },
  },
  // --- Elliott waves -----------------------------------------------------------------------------
  elliottImpulse: { label: 'Elliott impulse wave (1 2 3 4 5)', points: 6, color: '#4FA3F7', stroke: true, icon: icT('M3 21l4-6 3 3 5-9 2 4 4-6', '12345', 8, 9), build: (pen, { P }) => waves(pen, P, ['(0)', '(1)', '(2)', '(3)', '(4)', '(5)']) },
  elliottCorrection: { label: 'Elliott correction wave (A B C)', points: 4, color: '#4FA3F7', stroke: true, icon: icT('M4 12l5 7 5-5 6 7', 'ABC'), build: (pen, { P }) => waves(pen, P, ['(0)', '(A)', '(B)', '(C)']) },
  elliottTriangle: { label: 'Elliott triangle wave (A B C D E)', points: 6, color: '#4FA3F7', stroke: true, icon: icT('M3 12l3 9 4-7 4 5 3-4 4 2', 'ABCDE'), build: (pen, { P }) => waves(pen, P, ['(0)', '(A)', '(B)', '(C)', '(D)', '(E)']) },
  elliottDouble: { label: 'Elliott double combo wave (W X Y)', points: 4, color: '#4FA3F7', stroke: true, icon: icT('M4 12l5 7 5-5 6 7', 'WXY'), build: (pen, { P }) => waves(pen, P, ['(0)', '(W)', '(X)', '(Y)']) },
  elliottTriple: { label: 'Elliott triple combo wave (W X Y X Z)', points: 6, color: '#4FA3F7', stroke: true, icon: icT('M3 12l3 7 4-5 4 6 3-5 4 6', 'WXYXZ'), build: (pen, { P }) => waves(pen, P, ['(0)', '(W)', '(X)', '(Y)', '(X)', '(Z)']) },
  // --- Cycles ------------------------------------------------------------------------------------
  cyclicLines: {
    label: 'Cyclic lines', points: 2, color: '#4FA3F7', stroke: true, icon: ic('M4 4v16M9 4v16M14 4v16M19 4v16'),
    build: (pen, { P: [a, b], size }) => {
      const w = Math.max(4, Math.abs(b[0] - a[0])), dir = b[0] < a[0] ? -1 : 1;
      for (let i = 0; i < 300; i++) { const x = a[0] + dir * w * i; if (dir > 0 ? x > size.width : x < 0) break; if (x >= 0 && x <= size.width) pen.line([[x, 0], [x, size.height]]); }
    },
  },
  timeCycles: {
    label: 'Time cycles', points: 2, color: '#34B886', stroke: true, icon: ic('M2 17a5 5 0 0 1 10 0M12 17a5 5 0 0 1 10 0'),
    build: (pen, { P: [a, b], size }) => {
      const w = Math.max(8, Math.abs(b[0] - a[0])), from = Math.min(a[0], b[0]);
      for (let x = from, i = 0; x < size.width && i < 300; x += w, i++) if (x + w > 0) pen.line(ellipse(x + w / 2, a[1], w / 2, w / 2, Math.PI, 2 * Math.PI), { fill: 0.08 });
    },
  },
  sineLine: {
    label: 'Sine line', points: 2, color: '#4FA3F7', stroke: true, icon: ic('M2 12c3-10 7-10 10 0s7 10 10 0'),
    build: (pen, { P: [a, b], size }) => {
      const half = Math.max(6, Math.abs(b[0] - a[0])), c = (a[1] + b[1]) / 2, h = (a[1] - b[1]) / 2, out = [];
      for (let x = 0; x <= size.width; x += 3) out.push([x, c + h * Math.cos(((x - a[0]) / half) * Math.PI)]);
      pen.line(out);
    },
  },
  // --- Forecasting -------------------------------------------------------------------------------
  forecast: {
    label: 'Forecast', points: 2, color: '#4FA3F7', icon: ic('M4 18c4 0 5-11 14-11M15 4l3 3-3 3'),
    build: (pen, { P: [a, b], pts: [p, q], fmt, bars, logical }) => {
      const up = q.price >= p.price, color = up ? '#34B886' : '#EC5246';
      pen.line(quad(a, [b[0], a[1]], b), { color, dash: [] });
      head(Object.assign(pen, { color }), [b[0], a[1]], b, 10);
      // The bars after the start say whether the price got there in time.
      const from = Math.round(logical(p.time)), to = Math.round(logical(q.time)), after = bars.slice(from + 1, to + 1);
      const hit = after.some((x) => (up ? x.high >= q.price : x.low <= q.price)), over = to < bars.length - 1;
      pen.tag(`${fmt(q.price)} (${pctOf(p.price, q.price)})\n${hit ? 'Reached' : over ? 'Not reached' : `in ${Math.max(0, to - from)} bars`}`, b[0], b[1] + (up ? -28 : 28), { bg: hit ? '#1F8A61' : over ? '#B73535' : '#34373C' });
    },
  },
  barsPattern: {
    label: 'Bars pattern', points: 2, color: '#4FA3F7', stroke: true, priceOnly: true, icon: ic('M4 8v11M8 5v9M12 10v9M16 4v10M20 8v9'),
    finish: (d, { bars, logical }) => {
      const [i, j] = [d.p1, d.p2].map((p) => Math.max(0, Math.min(bars.length - 1, Math.round(logical(p.time))))).sort((a, b) => a - b);
      const cut = bars.slice(i, Math.min(j, i + 500) + 1), base = cut[0]?.open || 0;
      d.copy = cut.map((b) => [b.open, b.high, b.low, b.close].map((v) => Number((v - base).toPrecision(8))));
      d.p1 = { time: bars[i].time, price: base };
      d.p2 = { time: bars[i + cut.length - 1].time, price: cut.at(-1).close };
    },
    build: (pen, { P: [a, b], d, yAt }) => {
      if (!d.copy) { pen.area(box(a, b), { fill: 0.08, width: 1 }); return; }
      const step = (b[0] - a[0]) / Math.max(1, d.copy.length - 1), tick = Math.max(1, Math.min(5, Math.abs(step) * 0.35));
      d.copy.forEach(([o, h, l, c], i) => {
        const x = a[0] + step * i, y = (v) => yAt(d.p1.price + v);
        pen.line([[x, y(h)], [x, y(l)]]).line([[x - tick, y(o)], [x, y(o)]]).line([[x, y(c)], [x + tick, y(c)]]);
      });
    },
  },
  ghostFeed: {
    label: 'Ghost feed', points: Infinity, color: '#8E8A82', priceOnly: true, icon: ic('M4 16V9M4 7V5M8 19v-7M12 15V8M16 12V5M20 14V7'),
    build: (pen, { P, pts, logical, xAt, yAt, bars }) => {
      pen.dashed(P);
      const recent = bars.slice(-50), range = recent.reduce((s, b) => s + b.high - b.low, 0) / (recent.length || 1);
      for (let k = 0; k + 1 < pts.length; k++) {
        const from = Math.round(logical(pts[k].time)), to = Math.round(logical(pts[k + 1].time)), n = Math.min(300, Math.abs(to - from));
        for (let i = 1; i <= n; i++) {
          // Made-up candles along your line, sized like the last 50 real ones; the same ones every time.
          const w = (s) => Math.abs(Math.sin((k + 1) * 97.3 + i * 12.9898 * s) * 43758.5453) % 1;
          const at = (m) => lerp(pts[k].price, pts[k + 1].price, m / n);
          const o = at(i - 1) + (w(1) - 0.5) * range * 0.5, c = at(i) + (w(2) - 0.5) * range * 0.5, x = xAt(from + Math.sign(to - from) * i), half = Math.max(1, Math.min(6, Math.abs(xAt(1) - xAt(0)) * 0.35));
          const color = c >= o ? '#7FB8A4' : '#D08A84';
          pen.thin([[x, yAt(Math.max(o, c) + w(3) * range * 0.3)], [x, yAt(Math.min(o, c) - w(4) * range * 0.3)]], { color }).line(box([x - half, yAt(o)], [x + half, yAt(c)]), { close: true, fill: 0.7, width: 1, dash: [], color });
        }
      }
    },
  },
  projection: {
    label: 'Projection', points: 3, color: '#34B886', icon: ic('M4 19L12 5l8 9M4 19a18 18 0 0 0 16-5'),
    build: (pen, { P: [a, b, c], pts }) => pen.line([a, ...quad(b, [(b[0] + c[0]) / 2 + (b[1] - c[1]) * 0.2, (b[1] + c[1]) / 2 + (c[0] - b[0]) * 0.2], c)], { close: true, fill: 0.14, width: 1 }).line([a, b]).line([a, c]).tag(ratio(pts[0].price, pts[1].price, pts[2].price).toFixed(3), (b[0] + c[0]) / 2, (b[1] + c[1]) / 2),
  },
  // --- Measurers ---------------------------------------------------------------------------------
  priceRange: {
    label: 'Price range', points: 2, color: '#4FA3F7', icon: ic('M4 4h16M4 20h16M12 7v10M9.500 9.500L12 7l2.500 2.500M9.500 14.500L12 17l2.500-2.500'),
    build: (pen, { P: [a, b], pts: [p, q], fmt }) => {
      pen.color = q.price >= p.price ? '#4FA3F7' : '#EC5246';
      const x = (a[0] + b[0]) / 2;
      pen.area(box(a, b), { width: 0 }).thin([a, [b[0], a[1]]]).thin([[a[0], b[1]], b]).thin([[x, a[1]], [x, b[1]]]);
      head(pen, [x, a[1]], [x, b[1]], 8);
      pen.tag(`${fmt(q.price - p.price)} (${pctOf(p.price, q.price)})`, x, b[1] + (b[1] <= a[1] ? -16 : 16), { bg: q.price >= p.price ? '#285BC4' : '#B73535' });
    },
  },
  dateRange: {
    label: 'Date range', points: 2, color: '#4FA3F7', icon: ic('M4 4v16M20 4v16M7 12h10M9.500 9.500L7 12l2.500 2.500M14.500 9.500L17 12l-2.500 2.500'),
    build: (pen, { P: [a, b], pts: [p, q], bars, logical, duration }) => {
      const y = (a[1] + b[1]) / 2, [i, j] = [p, q].map((v) => Math.round(logical(v.time))).sort((m, n) => m - n);
      const vol = bars.slice(Math.max(0, i), j + 1).reduce((s, x) => s + (x.volume || 0), 0);
      pen.area(box(a, b), { width: 0 }).thin([a, [a[0], b[1]]]).thin([[b[0], a[1]], b]).thin([[a[0], y], [b[0], y]]);
      head(pen, [a[0], y], [b[0], y], 8);
      pen.tag(`${j - i} bars, ${duration(q.time - p.time)}${vol ? `\nVol ${Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 2 }).format(vol)}` : ''}`, (a[0] + b[0]) / 2, Math.max(a[1], b[1]) + 24, { bg: '#285BC4' });
    },
  },
  // --- Arrows and shapes -------------------------------------------------------------------------
  arrowMarker: {
    label: 'Arrow marker', points: 2, color: '#4FA3F7', icon: ic('M4 17l9-7-2-3 9-2-3 9-2-2-9 7z'),
    build: (pen, { P: [a, b] }) => {
      const l = dist(a, b) || 1, u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], n = [-u[1], u[0]], w = Math.min(14, l * 0.18), k = Math.max(0, l - w * 2.2);
      const at = (along, side) => [a[0] + u[0] * along + n[0] * side, a[1] + u[1] * along + n[1] * side];
      pen.area([a, at(k, w * 0.6), at(k, w * 1.4), b, at(k, -w * 1.4), at(k, -w * 0.6)], { fill: 1, width: 1, dash: [] });
    },
  },
  rotRect: {
    label: 'Rotated rectangle', points: 3, color: '#34B886', icon: ic('M3 13L14 4l7 8-11 9z'),
    build: (pen, { P: [a, b, c] }) => {
      const l = dist(a, b) || 1, n = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l], w = (c[0] - a[0]) * n[0] + (c[1] - a[1]) * n[1];
      pen.area([a, b, [b[0] + n[0] * w, b[1] + n[1] * w], [a[0] + n[0] * w, a[1] + n[1] * w]]);
    },
  },
  path: {
    label: 'Path', points: Infinity, color: '#4FA3F7', stroke: true, icon: ic('M3 19l6-8 4 5 7-11M15 5h5v5'),
    build: (pen, { P }) => { pen.line(P); if (P.length > 1) head(pen, P.at(-2), P.at(-1), 11); },
  },
  circle: { label: 'Circle', points: 2, color: '#FF9800', icon: ic('M12 12m-9 0a9 9 0 1 0 18 0a9 9 0 1 0-18 0'), build: (pen, { P: [a, b] }) => pen.area(ellipse(a[0], a[1], dist(a, b), dist(a, b))) },
  ellipse: { label: 'Ellipse', points: 2, color: '#EC5246', icon: ic('M12 12m-10 0a10 6 0 1 0 20 0a10 6 0 1 0-20 0'), build: (pen, { P: [a, b] }) => pen.area(ellipse((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.abs(b[0] - a[0]) / 2, Math.abs(b[1] - a[1]) / 2)) },
  polyline: { label: 'Polyline', points: Infinity, color: '#00BCD4', stroke: true, icon: ic('M4 9l7-5 9 6-3 10H7z'), build: (pen, { P }) => pen.line(P, P.length > 2 ? { close: true, fill: 0.15 } : {}) },
  triangle: { label: 'Triangle', points: 3, color: '#00BCD4', icon: ic('M12 4l9 16H3z'), build: (pen, { P }) => pen.area(P) },
  arc: { label: 'Arc', points: 3, color: '#E040FB', icon: ic('M4 18a8 11 0 0 1 16 0z'), build: (pen, { P: [a, b, c] }) => pen.area(quad(a, [2 * c[0] - (a[0] + b[0]) / 2, 2 * c[1] - (a[1] + b[1]) / 2], b)) },
  curve: { label: 'Curve', points: 3, color: '#4FA3F7', stroke: true, icon: ic('M4 19C5 6 14 5 20 5'), build: (pen, { P: [a, b, c] }) => pen.line(quad(a, [2 * c[0] - (a[0] + b[0]) / 2, 2 * c[1] - (a[1] + b[1]) / 2], b)) },
  doubleCurve: { label: 'Double curve', points: 4, color: '#4FA3F7', stroke: true, icon: ic('M3 17C8 2 14 22 21 7'), build: (pen, { P: [a, b, c, d] }) => pen.line(cubic(a, c, d || c, b)) },
  // --- Text and notes ----------------------------------------------------------------------------
  note: {
    label: 'Note', points: 1, color: '#FF9800', text: 'Note', icon: ic('M5 4h14v12l-4 4H5zM15 20v-4h4'),
    build: (pen, { P: [[x, y]], d }) => { pen.area([[x - 8, y - 10], [x + 8, y - 10], [x + 8, y + 5], [x + 3, y + 10], [x - 8, y + 10]], { fill: 1, width: 1 }); bubble(pen, d.text, x + 16, y, { align: 'left' }); },
  },
  pin: {
    label: 'Pin', points: 1, color: '#4FA3F7', text: 'Pin', icon: ic('M12 21c-4-5-6-8-6-11a6 6 0 0 1 12 0c0 3-2 6-6 11zM12 10m-2 0a2 2 0 1 0 4 0a2 2 0 1 0-4 0'),
    build: (pen, { P: [[x, y]], d }) => { pen.area([...ellipse(x, y - 20, 8, 8, Math.PI * 0.85, Math.PI * 2.15), [x, y]], { fill: 1, width: 1 }); if (d.text) bubble(pen, d.text, x, y - 42); },
  },
  callout: {
    label: 'Callout', points: 2, color: '#00897B', text: 'Callout', icon: ic('M7 4h13v10h-7l-8 6 4-6H7z'),
    build: (pen, { P: [a, b], d }) => { const s = b[0] >= a[0] ? 1 : -1; pen.area([a, [b[0] - 8 * s, b[1] - 7], [b[0] + 8 * s, b[1] + 7]], { fill: 1, width: 1 }); bubble(pen, d.text, b[0], b[1]); },
  },
  comment: {
    label: 'Comment', points: 1, color: '#4FA3F7', text: 'Comment', icon: ic('M5 20V9a5 5 0 0 1 5-5h4a5 5 0 0 1 0 12H9z'),
    build: (pen, { P: [[x, y]], d }) => { pen.area([[x, y], [x + 4, y - 14], [x + 14, y - 14]], { fill: 1, width: 1 }); bubble(pen, d.text, x, y - 24, { align: 'left' }); },
  },
  priceLabel: {
    label: 'Price label', points: 1, color: '#4FA3F7', icon: ic('M4 12l5-6h11v12H9z'),
    build: (pen, { P: [[x, y]], pts: [p], fmt }) => { pen.area([[x, y], [x + 9, y - 7], [x + 9, y + 7]], { fill: 1, width: 1 }); bubble(pen, fmt(p.price), x + 8, y, { align: 'left' }); },
  },
  signpost: {
    label: 'Signpost', points: 1, color: '#EC5246', text: 'Signpost', icon: ic('M12 21v-8M5 4h11l4 4.500-4 4.500H5z'),
    build: (pen, { P: [[x, y]], d }) => { pen.line([[x, y], [x, y - 46]]); bubble(pen, d.text, x, y - 56); },
  },
  flagMark: { label: 'Flag mark', points: 1, color: '#4FA3F7', icon: ic('M6 21V4h12l-3 4 3 4H6'), build: (pen, { P: [[x, y]] }) => pen.line([[x, y], [x, y - 26]]).area([[x, y - 26], [x + 18, y - 26], [x + 13, y - 20], [x + 18, y - 14], [x, y - 14]], { fill: 1, width: 1 }) },
  // --- Icons -------------------------------------------------------------------------------------
  iconStar: icon('Star', [{ pts: star }], ic('M12 3l2.800 5.800 6.200.9-4.500 4.400 1 6.300-5.500-3-5.500 3 1-6.300L3 9.700l6.200-.9z')),
  iconCheck: icon('Tick', [{ pts: [[4, 13], [10, 19], [21, 6]], open: true }], ic('M4 13l6 6L21 6')),
  iconCross: icon('Cross', [{ pts: [[5, 5], [19, 19]], open: true }, { pts: [[19, 5], [5, 19]], open: true }], ic('M5 5l14 14M19 5L5 19')),
  iconBolt: icon('Bolt', [{ pts: [[13, 2], [4, 14], [11, 14], [9, 22], [20, 9], [13, 9]] }], ic('M13 2L4 14h7l-2 8 11-13h-7z')),
  iconDiamond: icon('Diamond', [{ pts: [[12, 2], [21, 12], [12, 22], [3, 12]] }], ic('M12 2l9 10-9 10-9-10z')),
  iconWarning: icon('Warning', [{ pts: [[12, 3], [22, 20], [2, 20]] }], ic('M12 3l10 17H2zM12 10v4M12 17v.2')),
};

/** Tools that act on the chart instead of leaving a drawing. */
export const ACTIONS = {
  eraser: { label: 'Eraser', points: 0, icon: ic('M4 15L13 6l6 6-8 8H8zM9 10l6 6M12 20h8') },
  ruler: { label: 'Measure', points: 0, icon: ic('M3 16L16 3l5 5L8 21zM7 12l2 2M10 9l3 3M13 6l2 2') },
  zoom: { label: 'Zoom in', points: 0, icon: ic('M10.500 10.500m-7 0a7 7 0 1 0 14 0a7 7 0 1 0-14 0M16 16l5 5M10.500 7.500v6M7.500 10.500h6') },
};

/** The toolbar, in TradingView's order. `Volume profile` for the visible range is an indicator there too. */
export const GROUPS = [
  { id: 'cursor', name: 'Cursors', sections: [['', ['cursor', 'eraser']]] },
  { id: 'lines', name: 'Trend line tools', sections: [['Lines', ['trend', 'ray', 'infoLine', 'extended', 'trendAngle', 'hline', 'hray', 'vline', 'crossLine']], ['Channels', ['channel', 'regressionTrend', 'flatChannel', 'disjointChannel']], ['Pitchforks', ['pitchfork', 'schiff', 'modSchiff']]] },
  { id: 'fib', name: 'Gann and Fibonacci tools', sections: [['Fibonacci', ['fib', 'fibext', 'fibchannel', 'fibTime', 'fibFan', 'fibTrendTime', 'fibCircles', 'fibSpiral', 'fibArcs', 'fibWedge', 'pitchfan']], ['Gann', ['gannBox', 'gannSquare', 'gannFan']]] },
  { id: 'patterns', name: 'Patterns', sections: [['Chart patterns', ['xabcd', 'cypher', 'headShoulders', 'abcd', 'trianglePattern', 'threeDrives']], ['Elliott waves', ['elliottImpulse', 'elliottCorrection', 'elliottTriangle', 'elliottDouble', 'elliottTriple']], ['Cycles', ['cyclicLines', 'timeCycles', 'sineLine']]] },
  { id: 'forecast', name: 'Forecasting and measuring tools', sections: [['Forecasting', ['long', 'short', 'forecast', 'barsPattern', 'ghostFeed', 'projection']], ['Volume based', ['avwap', 'vprofile', 'avprofile', '+vpvr', '+vps']], ['Measurers', ['priceRange', 'dateRange', 'measure']]] },
  { id: 'shapes', name: 'Geometric shapes', sections: [['Brushes', ['pencil', 'highlighter']], ['Arrows', ['arrowMarker', 'arrow', 'arrowUp', 'arrowDown']], ['Shapes', ['rect', 'rotRect', 'path', 'circle', 'ellipse', 'polyline', 'triangle', 'arc', 'curve', 'doubleCurve']]] },
  { id: 'text', name: 'Text and notes', sections: [['', ['text', 'note', 'priceNote', 'pin', 'callout', 'comment', 'priceLabel', 'signpost', 'flagMark']]] },
  { id: 'icons', name: 'Icons', sections: [['', ['iconStar', 'iconCheck', 'iconCross', 'iconBolt', 'iconDiamond', 'iconWarning']]] },
].map((g) => ({ ...g, tools: g.sections.flatMap(([, tools]) => tools).filter((id) => id[0] !== '+') }));

/** p1, p2 … as far as this drawing has them. */
export function pointKeys(d) {
  const out = [];
  for (let i = 1; d[`p${i}`]; i++) out.push(`p${i}`);
  return out;
}

/** The marks of a drawing. While it is still being placed, a plain line through the points so far. */
export function marksOf(d, env, stroke) {
  const spec = SHAPES[d.type], pen = new Pen(d.color || spec.color, stroke.width, stroke.dash);
  const need = spec.points === Infinity ? 1 : spec.points;
  const steps = /^(xabcd|cypher|headShoulders|abcd|trianglePattern|threeDrives|elliott)/.test(d.type); // drawn leg by leg
  if (env.P.length < need && !(steps && env.P.length > 1)) { pen.line(env.P); return pen.marks; }
  spec.build(pen, { ...env, d });
  return pen.marks.filter((m) => (m.kind === 'text' ? Number.isFinite(m.x) && Number.isFinite(m.y) : m.pts.every(([x, y]) => Number.isFinite(x) && Number.isFinite(y))));
}

const alphaOf = (hex, a) => {
  if (!/^#[0-9a-f]{6}$/i.test(hex || '')) return hex;
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
};
const lum = (hex) => { const n = parseInt(String(hex).slice(1), 16); return 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255); };
const textBox = (m, width) => {
  const lines = m.text.split('\n'), pad = m.bg ? m.pad || 6 : 2, w = width + pad * 2, h = lines.length * (m.size + 4) + (m.bg ? 6 : 0);
  return { left: m.align === 'left' ? m.x : m.align === 'right' ? m.x - w : m.x - w / 2, top: m.y - h / 2, w, h, pad, lines };
};

export function paintMarks(ctx, marks, bg) {
  for (const m of marks) {
    if (m.kind === 'line') {
      if (!m.pts.length) continue;
      ctx.beginPath();
      m.pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      if (m.close) ctx.closePath();
      if (m.fill) { ctx.fillStyle = alphaOf(m.color, m.fill); ctx.fill(); }
      if (m.width) { ctx.strokeStyle = m.color; ctx.lineWidth = m.width; ctx.lineJoin = 'round'; ctx.setLineDash(m.dash || []); ctx.stroke(); }
      continue;
    }
    ctx.setLineDash([]);
    ctx.font = `${m.bold || m.bg ? 600 : 500} ${m.size}px -apple-system, "Segoe UI", Roboto, sans-serif`;
    m.w = Math.max(...m.text.split('\n').map((l) => ctx.measureText(l).width));
    const b = textBox(m, m.w);
    if (m.bg) {
      ctx.fillStyle = m.bg;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(b.left, b.top, b.w, b.h, 4); else ctx.rect(b.left, b.top, b.w, b.h);
      ctx.fill();
    } else { ctx.shadowColor = bg; ctx.shadowBlur = 4; }
    ctx.fillStyle = m.bg ? (lum(m.bg) > 135 ? '#141414' : '#FFFFFF') : m.color;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    b.lines.forEach((l, i) => ctx.fillText(l, b.left + b.pad, b.top + (m.bg ? 3 : 0) + (i + 0.5) * (m.size + 4)));
    ctx.shadowBlur = 0;
  }
}

function toSegment(x, y, [ax, ay], [bx, by]) {
  const dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy, k = l ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l)) : 0;
  return Math.hypot(x - ax - k * dx, y - ay - k * dy);
}
const inside = (x, y, pts) => pts.reduce((yes, [ax, ay], i) => {
  const [bx, by] = pts[(i + 1) % pts.length];
  return (ay > y) !== (by > y) && x < ((bx - ax) * (y - ay)) / (by - ay) + ax ? !yes : yes;
}, false);

/** How far (x, y) is from the drawing: 0 on a filled area or a label. */
export function distanceTo(marks, x, y) {
  let best = Infinity;
  for (const m of marks) {
    if (m.kind === 'text') {
      const b = textBox(m, m.w ?? Math.max(...m.text.split('\n').map((l) => l.length)) * m.size * 0.58);
      if (x >= b.left - 2 && x <= b.left + b.w + 2 && y >= b.top - 2 && y <= b.top + b.h + 2) return 0;
      continue;
    }
    if (m.fill && m.close && inside(x, y, m.pts)) return 0;
    if (!m.width) continue;
    const n = m.pts.length;
    for (let i = 1; i < n + (m.close ? 1 : 0); i++) best = Math.min(best, toSegment(x, y, m.pts[i - 1], m.pts[i % n]));
  }
  return best;
}
