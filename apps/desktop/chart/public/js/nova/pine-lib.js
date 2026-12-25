// The functions Pine scripts call, written for Nova. Each `ta` function keeps its own running state (S), one per place it is called from.

const num = (x) => typeof x === 'number' && x === x; // eslint-disable-line no-self-compare
export const isNa = (x) => x == null || x !== x; // eslint-disable-line no-self-compare
export const truthy = (x) => x === true || (typeof x === 'number' && x === x && x !== 0); // eslint-disable-line no-self-compare
export class Arr { constructor(a) { this.a = a; } }
export class Obj { constructor(kind, f) { this.kind = kind; this.f = f; } }

const HEX = { aqua: '#00BCD4', black: '#363A45', blue: '#2196F3', fuchsia: '#E040FB', gray: '#787B86', green: '#4CAF50', lime: '#00E676', maroon: '#880E4F', navy: '#311B92', olive: '#808000', orange: '#FF9800', purple: '#9C27B0', red: '#F23645', silver: '#B2B5BE', teal: '#089981', white: '#FFFFFF', yellow: '#FDD835' };
export function rgb(c) {
  if (typeof c !== 'string') return null;
  if (c[0] === '#') return [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)).concat(c.length === 9 ? parseInt(c.slice(7), 16) / 255 : 1);
  const m = c.match(/[\d.]+/g);
  return m ? m.map(Number) : null;
}
const css = (r, g, b, a = 1) => (a >= 1 ? '#' + [r, g, b].map((x) => Math.max(0, Math.min(255, Math.round(x))).toString(16).padStart(2, '0')).join('').toUpperCase() : `rgba(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)}, ${Math.round(a * 1000) / 1000})`);

/** x: the run ({ i, open, high, low, close, volume, n, mintick }). Returns { name: [parameter names, function(S, …)] }. */
export function library(x) {
  const F = {};
  const def = (n, params, fn) => { F[n] = { p: params ? params.split(' ') : [], f: fn }; };
  // --- moving windows -------------------------------------------------------------------------
  const push = (S, v, k = 'b') => { (S[k] ||= []).push(v); return S[k]; };
  const roll = (S, src, len, f) => { // last `len` real values
    const b = (S.b ||= []);
    if (num(src)) b.push(src);
    return len >= 1 && b.length >= len ? f(b, b.length - Math.floor(len), Math.floor(len)) : NaN;
  };
  const mean = (b, s, l) => { let a = 0; for (let k = s; k < s + l; k++) a += b[k]; return a / l; };
  const sma = (S, src, len) => roll(S, src, len, mean);
  const smooth = (S, src, len, a) => { // seeded with a simple average, like the originals
    if (!num(src)) return S.v ?? NaN;
    if (S.v !== undefined) return (S.v = a * src + (1 - a) * S.v);
    S.s = (S.s || 0) + src; S.c = (S.c || 0) + 1;
    return S.c >= len ? (S.v = S.s / S.c) : NaN;
  };
  const ema = (S, src, len) => smooth(S, src, len, 2 / (len + 1));
  const rma = (S, src, len) => smooth(S, src, len, 1 / len);
  const wma = (S, src, len) => roll(S, src, len, (b, s, l) => { let a = 0; for (let k = 0; k < l; k++) a += b[s + k] * (k + 1); return a / (l * (l + 1) / 2); });
  const stdev = (S, src, len, biased = true) => roll(S, src, len, (b, s, l) => { const m = mean(b, s, l); let a = 0; for (let k = s; k < s + l; k++) a += (b[k] - m) ** 2; return Math.sqrt(a / (biased === false ? l - 1 : l)); });
  const sub = (S, k) => (S[k] ||= {});
  const best = (S, src, len, up) => { // offset (0 or negative) of the highest or lowest value
    const b = push(S, src), s = b.length - len;
    if (s < 0) return NaN;
    let at = -1;
    for (let k = b.length - 1; k >= s; k--) if (num(b[k]) && (at < 0 || (up ? b[k] > b[at] : b[k] < b[at]))) at = k;
    return at < 0 ? NaN : at - b.length + 1;
  };
  const highest = (S, a, b) => { const [src, len] = b === undefined ? [x.high[x.i], a] : [a, b], o = best(S, src, len, true); return num(o) ? S.b[S.b.length - 1 + o] : NaN; };
  const lowest = (S, a, b) => { const [src, len] = b === undefined ? [x.low[x.i], a] : [a, b], o = best(S, src, len, false); return num(o) ? S.b[S.b.length - 1 + o] : NaN; };
  const trueRange = (first = true) => { const { i, high: h, low: l, close: c } = x; return i ? Math.max(h[i] - l[i], Math.abs(h[i] - c[i - 1]), Math.abs(l[i] - c[i - 1])) : first ? h[i] - l[i] : NaN; };
  const atr = (S, len) => rma(S, trueRange(), len);
  const back = (S, src, n = 1) => { const b = push(S, src); return b.length > n ? b[b.length - 1 - n] : NaN; };
  const cross = (S, a, b) => { const o = [S.a, S.c]; S.a = a; S.c = b; return [o[0], o[1]]; };
  const over = (S, a, b) => { const [p, q] = cross(S, a, b); return a > b && p <= q; };
  const under = (S, a, b) => { const [p, q] = cross(S, a, b); return a < b && p >= q; };

  def('ta.sma', 'source length', sma); def('ta.ema', 'source length', ema); def('ta.rma', 'source length', rma); def('ta.wma', 'source length', wma);
  def('ta.stdev', 'source length biased', stdev); def('ta.variance', 'source length biased', (S, a, b, c) => stdev(S, a, b, c) ** 2);
  def('ta.dev', 'source length', (S, a, len) => roll(S, a, len, (b, s, l) => { const m = mean(b, s, l); let t = 0; for (let k = s; k < s + l; k++) t += Math.abs(b[k] - m); return t / l; }));
  def('ta.hma', 'source length', (S, a, len) => wma(sub(S, 'c'), 2 * wma(sub(S, 'a'), a, Math.max(1, Math.floor(len / 2))) - wma(sub(S, 'd'), a, len), Math.max(1, Math.round(Math.sqrt(len)))));
  def('ta.vwma', 'source length', (S, a, len) => sma(sub(S, 'a'), a * x.volume[x.i], len) / sma(sub(S, 'c'), x.volume[x.i], len));
  def('ta.swma', 'source', (S, a) => { const b = push(S, a), n = b.length; return n < 4 ? NaN : (b[n - 1] + 2 * b[n - 2] + 2 * b[n - 3] + b[n - 4]) / 6; });
  def('ta.alma', 'series length offset sigma', (S, a, len, off = 0.85, sig = 6) => roll(S, a, len, (b, s, l) => { const m = off * (l - 1), q = l / sig; let t = 0, w = 0; for (let k = 0; k < l; k++) { const g = Math.exp(-((k - m) ** 2) / (2 * q * q)); t += b[s + k] * g; w += g; } return t / w; }));
  def('ta.linreg', 'source length offset', (S, a, len, off = 0) => roll(S, a, len, (b, s, l) => { let sx = 0, sy = 0, xy = 0, xx = 0; for (let k = 0; k < l; k++) { sx += k; sy += b[s + k]; xy += k * b[s + k]; xx += k * k; } const m = (l * xy - sx * sy) / ((l * xx - sx * sx) || 1); return (sy - m * sx) / l + m * (l - 1 - off); }));
  def('math.sum', 'source length', (S, a, len) => sma(S, a, len) * Math.floor(len));
  def('ta.cum', 'source', (S, a) => (S.v = (S.v || 0) + (num(a) ? a : 0)));
  def('ta.highest', 'source length', highest); def('ta.lowest', 'source length', lowest);
  def('ta.highestbars', 'source length', (S, a, b) => (b === undefined ? best(S, x.high[x.i], a, true) : best(S, a, b, true)));
  def('ta.lowestbars', 'source length', (S, a, b) => (b === undefined ? best(S, x.low[x.i], a, false) : best(S, a, b, false)));
  def('ta.range', 'source length', (S, a, b) => highest(sub(S, 'a'), a, b) - lowest(sub(S, 'c'), a, b));
  def('ta.median', 'source length', (S, a, len) => roll(S, a, len, (b, s, l) => { const v = b.slice(s, s + l).sort((p, q) => p - q), m = l >> 1; return l % 2 ? v[m] : (v[m - 1] + v[m]) / 2; }));
  def('ta.percentrank', 'source length', (S, a, len) => { const b = push(S, a), n = b.length; if (n <= len) return NaN; let c = 0; for (let k = n - 1 - len; k < n - 1; k++) if (b[k] <= a) c++; return (c / len) * 100; });
  def('ta.change', 'source length', (S, a, n = 1) => { const o = back(S, a, n); return typeof a === 'boolean' ? typeof o === 'boolean' && a !== o : a - o; });
  def('ta.mom', 'source length', (S, a, n) => a - back(S, a, n));
  def('ta.roc', 'source length', (S, a, n) => { const o = back(S, a, n); return (100 * (a - o)) / o; });
  def('ta.crossover', 'source1 source2', over); def('ta.crossunder', 'source1 source2', under);
  def('ta.cross', 'source1 source2', (S, a, b) => { const [p, q] = cross(S, a, b); return (a > b && p <= q) || (a < b && p >= q); });
  const run = (up) => (S, a, len) => { const b = push(S, a), n = b.length; if (n <= len) return false; for (let k = n - len; k < n; k++) if (!(up ? b[k] > b[k - 1] : b[k] < b[k - 1])) return false; return true; };
  def('ta.rising', 'source length', run(true)); def('ta.falling', 'source length', run(false));
  def('ta.barssince', 'condition', (S, c) => (truthy(c) ? (S.v = 0) : S.v === undefined ? NaN : ++S.v));
  def('ta.valuewhen', 'condition source occurrence', (S, c, a, n = 0) => { const b = (S.b ||= []); if (truthy(c)) b.push(a); return b.length > n ? b[b.length - 1 - n] : NaN; });
  const pivot = (up) => (S, a, b, c) => { // the middle candle beats every candle around it
    const [src, l, r] = c === undefined ? [up ? x.high[x.i] : x.low[x.i], a, b] : [a, b, c], v = push(S, src), m = v.length - 1 - r;
    if (m - l < 0) return NaN;
    for (let k = m - l; k <= m + r; k++) if (k !== m && (up ? (k < m ? v[k] > v[m] : v[k] >= v[m]) : (k < m ? v[k] < v[m] : v[k] <= v[m]))) return NaN;
    return v[m];
  };
  def('ta.pivothigh', 'source leftbars rightbars', pivot(true)); def('ta.pivotlow', 'source leftbars rightbars', pivot(false));
  // --- indicators -----------------------------------------------------------------------------
  const rsi = (S, a, len) => { const d = a - (S.p ?? NaN); S.p = a; const u = rma(sub(S, 'u'), num(d) ? Math.max(d, 0) : NaN, len), w = rma(sub(S, 'w'), num(d) ? Math.max(-d, 0) : NaN, len); return !num(u) || !num(w) ? NaN : w === 0 ? 100 : 100 - 100 / (1 + u / w); };
  def('ta.rsi', 'source length', rsi);
  def('ta.tr', 'handle_na', (S, h = false) => trueRange(truthy(h)));
  def('ta.atr', 'length', atr);
  def('ta.macd', 'source fastlen slowlen siglen', (S, a, f, s, g) => { const m = ema(sub(S, 'a'), a, f) - ema(sub(S, 'c'), a, s), k = ema(sub(S, 'd'), m, g); return [m, k, m - k]; });
  const bb = (S, a, len, mult) => { const m = sma(sub(S, 'a'), a, len), d = mult * stdev(sub(S, 'c'), a, len); return [m, m + d, m - d]; };
  def('ta.bb', 'series length mult', bb); def('ta.bbw', 'series length mult', (S, a, l, k) => { const [m, u, d] = bb(S, a, l, k); return ((u - d) / m) * 100; });
  def('ta.kc', 'series length mult useTrueRange', (S, a, len, mult, tr = true) => { const m = ema(sub(S, 'a'), a, len), r = ema(sub(S, 'c'), truthy(tr) ? trueRange() : x.high[x.i] - x.low[x.i], len) * mult; return [m, m + r, m - r]; });
  def('ta.stoch', 'source high low length', (S, a, h, l, len) => { const hi = highest(sub(S, 'a'), h, len), lo = lowest(sub(S, 'c'), l, len); return (100 * (a - lo)) / (hi - lo); });
  def('ta.cci', 'source length', (S, a, len) => roll(S, a, len, (b, s, l) => { const m = mean(b, s, l); let t = 0; for (let k = s; k < s + l; k++) t += Math.abs(b[k] - m); return (a - m) / (0.015 * (t / l)); }));
  def('ta.wpr', 'length', (S, len) => { const hi = highest(sub(S, 'a'), x.high[x.i], len), lo = lowest(sub(S, 'c'), x.low[x.i], len); return (100 * (x.close[x.i] - hi)) / (hi - lo); });
  def('ta.cmo', 'series length', (S, a, len) => { const d = a - (S.p ?? NaN); S.p = a; const u = sma(sub(S, 'u'), num(d) ? Math.max(d, 0) : NaN, len), w = sma(sub(S, 'w'), num(d) ? Math.max(-d, 0) : NaN, len); return (100 * (u - w)) / (u + w); });
  def('ta.tsi', 'source short_length long_length', (S, a, s, l) => { const d = a - (S.p ?? NaN); S.p = a; const f = (k, v) => ema(sub(S, k + '2'), ema(sub(S, k + '1'), v, l), s); return f('a', d) / f('b', Math.abs(d)); });
  def('ta.mfi', 'series length', (S, a, len) => { const d = a - (S.p ?? NaN), v = a * x.volume[x.i]; S.p = a; const u = sma(sub(S, 'u'), num(d) ? (d > 0 ? v : 0) : NaN, len), w = sma(sub(S, 'w'), num(d) ? (d < 0 ? v : 0) : NaN, len); return 100 - 100 / (1 + u / w); });
  def('ta.dmi', 'diLength adxSmoothing', (S, len, sm) => {
    const i = x.i, u = i ? x.high[i] - x.high[i - 1] : NaN, d = i ? x.low[i - 1] - x.low[i] : NaN, t = rma(sub(S, 't'), i ? trueRange() : NaN, len);
    const p = (100 * rma(sub(S, 'p'), num(u) ? (u > d && u > 0 ? u : 0) : NaN, len)) / t, m = (100 * rma(sub(S, 'm'), num(d) ? (d > u && d > 0 ? d : 0) : NaN, len)) / t;
    return [p, m, 100 * rma(sub(S, 'x'), num(p) && num(m) ? Math.abs(p - m) / ((p + m) || 1) : NaN, sm)];
  });
  def('ta.supertrend', 'factor atrPeriod', (S, k, len) => {
    const i = x.i, a = atr(sub(S, 'a'), len), mid = (x.high[i] + x.low[i]) / 2, c1 = i ? x.close[i - 1] : NaN;
    if (!num(a)) return [NaN, 1];
    let up = mid + k * a, dn = mid - k * a;
    if (S.dn !== undefined) { dn = dn > S.dn || c1 < S.dn ? dn : S.dn; up = up < S.up || c1 > S.up ? up : S.up; }
    const dir = S.v === undefined ? 1 : S.v === S.up ? (x.close[i] > up ? -1 : 1) : (x.close[i] < dn ? 1 : -1);
    S.up = up; S.dn = dn; S.v = dir < 0 ? dn : up;
    return [S.v, dir];
  });
  def('ta.sar', 'start inc max', (S, st, inc, mx) => {
    const { i, high: h, low: l, close: c } = x;
    if (i < 1) return NaN;
    if (S.v === undefined) { S.up = c[i] > c[i - 1]; S.ep = S.up ? h[i] : l[i]; S.v = S.up ? l[i - 1] : h[i - 1]; S.af = st; return S.v; }
    let v = S.v + S.af * (S.ep - S.v);
    v = S.up ? Math.min(v, l[i - 1], i > 1 ? l[i - 2] : Infinity) : Math.max(v, h[i - 1], i > 1 ? h[i - 2] : -Infinity);
    if (S.up ? l[i] < v : h[i] > v) { v = S.up ? Math.max(S.ep, h[i]) : Math.min(S.ep, l[i]); S.up = !S.up; S.ep = S.up ? h[i] : l[i]; S.af = st; } else if (S.up ? h[i] > S.ep : l[i] < S.ep) { S.ep = S.up ? h[i] : l[i]; S.af = Math.min(mx, S.af + inc); }
    return (S.v = v);
  });
  def('ta.vwap', 'source anchor', (S, a = (x.high[x.i] + x.low[x.i] + x.close[x.i]) / 3, anchor) => { const day = Math.floor(x.time[x.i] / 86400); if (anchor === undefined ? day !== S.d : truthy(anchor)) { S.pv = 0; S.vv = 0; } S.d = day; S.pv = (S.pv || 0) + a * x.volume[x.i]; S.vv = (S.vv || 0) + x.volume[x.i]; return S.pv / S.vv; });
  def('ta.correlation', 'source1 source2 length', (S, a, b, len) => { const p = push(S, a, 'p'), q = push(S, b, 'q'), s = p.length - len; if (s < 0) return NaN; const m = mean(p, s, len), k = mean(q, s, len); let u = 0, v = 0, w = 0; for (let j = s; j < s + len; j++) { u += (p[j] - m) * (q[j] - k); v += (p[j] - m) ** 2; w += (q[j] - k) ** 2; } return u / Math.sqrt(v * w); });
  // --- math -----------------------------------------------------------------------------------
  for (const f of ['abs', 'floor', 'ceil', 'sqrt', 'exp', 'log', 'log10', 'sin', 'cos', 'tan', 'asin', 'acos', 'atan', 'sign']) def(`math.${f}`, 'number', (S, a) => (num(a) ? Math[f](a) : NaN));
  def('math.pow', 'base exponent', (S, a, b) => a ** b);
  def('math.round', 'number precision', (S, a, d = 0) => (num(a) ? Math.round(a * 10 ** d) / 10 ** d : NaN));
  def('math.round_to_mintick', 'number', (S, a) => Math.round(a / x.mintick) * x.mintick);
  def('math.todegrees', 'radians', (S, a) => (a * 180) / Math.PI); def('math.toradians', 'degrees', (S, a) => (a * Math.PI) / 180);
  def('math.max', null, (S, ...a) => Math.max(...a)); def('math.min', null, (S, ...a) => Math.min(...a)); def('math.avg', null, (S, ...a) => a.reduce((p, q) => p + q, 0) / a.length);
  def('math.random', 'min max seed', (S, a = 0, b = 1) => a + Math.random() * (b - a));
  def('nz', 'source replacement', (S, a, r = 0) => (isNa(a) ? r : a));
  def('na', 'x', (S, a) => isNa(a));
  def('fixnan', 'source', (S, a) => (isNa(a) ? S.v ?? NaN : (S.v = a)));
  def('int', 'x', (S, a) => (num(a) ? Math.trunc(a) : NaN)); def('float', 'x', (S, a) => (isNa(a) ? NaN : Number(a))); def('bool', 'x', (S, a) => truthy(a)); def('string', 'x', (S, a) => a); def('color', 'x', (S, a) => a);
  // --- text -----------------------------------------------------------------------------------
  const text = (v, f) => {
    if (v instanceof Arr) return `[${v.a.map((y) => text(y, f)).join(', ')}]`;
    if (typeof v !== 'number') return v == null ? 'NaN' : String(v);
    if (!num(v)) return 'NaN';
    if (f === 'mintick') return v.toFixed(Math.max(0, Math.round(-Math.log10(x.mintick))));
    if (f === 'percent') return `${v.toFixed(2)}%`;
    if (f === 'volume') return Math.abs(v) >= 1e9 ? `${(v / 1e9).toFixed(2)}B` : Math.abs(v) >= 1e6 ? `${(v / 1e6).toFixed(2)}M` : Math.abs(v) >= 1e3 ? `${(v / 1e3).toFixed(2)}K` : String(v);
    const m = typeof f === 'string' && /[#0,]*(?:\.([0#]*))?/.exec(f.replace(/[^#0.,%]/g, ''));
    if (f && m) { const d = (m[1] || '').length, min = (m[1] || '').replace(/#/g, '').length; let s = (f.includes('%') ? v * 100 : v).toFixed(d); if (d > min) s = s.replace(new RegExp(`(\\.\\d{${min}}\\d*?)0+$`), '$1').replace(/\.$/, ''); return s + (f.includes('%') ? '%' : ''); }
    return String(Math.round(v * 1e10) / 1e10);
  };
  def('str.tostring', 'value format', (S, v, f) => text(v, f));
  def('str.format', null, (S, f, ...a) => String(f).replace(/\{(\d+)(?:,\s*number,?\s*([^}]*))?\}/g, (m, k, g) => text(a[k], g || undefined)));
  def('str.length', 'string', (S, s) => String(s).length); def('str.contains', 'source str', (S, a, b) => String(a).includes(b)); def('str.startswith', 'source str', (S, a, b) => String(a).startsWith(b)); def('str.endswith', 'source str', (S, a, b) => String(a).endsWith(b));
  def('str.replace_all', 'source target replacement', (S, a, b, c) => String(a).split(b).join(c)); def('str.upper', 'source', (S, a) => String(a).toUpperCase()); def('str.lower', 'source', (S, a) => String(a).toLowerCase());
  def('str.split', 'string separator', (S, a, b) => new Arr(String(a).split(b))); def('str.tonumber', 'string', (S, a) => parseFloat(a)); def('str.substring', 'source begin_pos end_pos', (S, a, b, c) => String(a).slice(b, c)); def('str.trim', 'source', (S, a) => String(a).trim());
  // --- colour ---------------------------------------------------------------------------------
  def('color.new', 'color transp', (S, c, t = 0) => { const v = rgb(c); return v ? css(v[0], v[1], v[2], 1 - t / 100) : null; });
  def('color.rgb', 'red green blue transp', (S, r, g, b, t = 0) => css(r, g, b, 1 - t / 100));
  def('color.from_gradient', 'value bottom_value top_value bottom_color top_color', (S, v, a, b, p, q) => { const k = Math.max(0, Math.min(1, (v - a) / ((b - a) || 1))), m = rgb(p), n = rgb(q); return m && n && num(k) ? css(...m.map((y, i) => y + (n[i] - y) * k)) : null; });
  for (const [n, i] of [['r', 0], ['g', 1], ['b', 2]]) def(`color.${n}`, 'color', (S, c) => rgb(c)?.[i] ?? NaN);
  // --- arrays ---------------------------------------------------------------------------------
  const make = (d) => (S, n = 0, v = d) => new Arr(new Array(Math.max(0, n)).fill(v));
  for (const [n, d] of [['', NaN], ['_float', NaN], ['_int', NaN], ['_bool', false], ['_string', ''], ['_color', null], ['_line', null], ['_label', null], ['_box', null]]) def(`array.new${n}`, 'size initial_value', make(d));
  def('array.from', null, (S, ...a) => new Arr(a));
  const at = (a, i) => { const k = i < 0 ? a.a.length + i : i; if (!(k >= 0 && k < a.a.length)) throw new Error(`Index ${i} is outside this array (it has ${a.a.length} items).`); return k; };
  const nums = (a) => a.a.filter(num), A = (n, p, f) => def(`array.${n}`, `id${p ? ` ${p}` : ''}`, f);
  A('push', 'value', (S, a, v) => { a.a.push(v); }); A('unshift', 'value', (S, a, v) => { a.a.unshift(v); }); A('pop', '', (S, a) => a.a.pop() ?? NaN); A('shift', '', (S, a) => a.a.shift() ?? NaN);
  A('get', 'index', (S, a, i) => a.a[at(a, i)]); A('set', 'index value', (S, a, i, v) => { a.a[at(a, i)] = v; }); A('size', '', (S, a) => (a ? a.a.length : 0)); A('clear', '', (S, a) => { a.a.length = 0; });
  A('insert', 'index value', (S, a, i, v) => { a.a.splice(i, 0, v); }); A('remove', 'index', (S, a, i) => a.a.splice(at(a, i), 1)[0]); A('first', '', (S, a) => a.a[at(a, 0)]); A('last', '', (S, a) => a.a[at(a, a.a.length - 1)]);
  A('includes', 'value', (S, a, v) => a.a.includes(v)); A('indexof', 'value', (S, a, v) => a.a.indexOf(v)); A('reverse', '', (S, a) => { a.a.reverse(); }); A('copy', '', (S, a) => new Arr([...a.a])); A('slice', 'index_from index_to', (S, a, b, c) => new Arr(a.a.slice(b, c)));
  A('concat', 'id2', (S, a, b) => { a.a.push(...b.a); return a; }); A('join', 'separator', (S, a, s = ',') => a.a.map((v) => text(v)).join(s)); A('fill', 'value index_from index_to', (S, a, v, b, c) => { a.a.fill(v, b, c); });
  A('sort', 'order', (S, a, o) => { a.a.sort((p, q) => (typeof p === 'string' ? p.localeCompare(q) : p - q)); if (o === 'descending') a.a.reverse(); });
  A('max', 'nth', (S, a, k = 0) => nums(a).sort((p, q) => q - p)[k] ?? NaN); A('min', 'nth', (S, a, k = 0) => nums(a).sort((p, q) => p - q)[k] ?? NaN); A('sum', '', (S, a) => nums(a).reduce((p, q) => p + q, 0)); A('avg', '', (S, a) => { const v = nums(a); return v.reduce((p, q) => p + q, 0) / v.length; });
  A('median', '', (S, a) => { const v = nums(a).sort((p, q) => p - q), m = v.length >> 1; return v.length ? (v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2) : NaN; }); A('stdev', '', (S, a) => { const v = nums(a), m = v.reduce((p, q) => p + q, 0) / v.length; return Math.sqrt(v.reduce((p, q) => p + (q - m) ** 2, 0) / v.length); });
  // --- matrices and maps ----------------------------------------------------------------------
  const M = (n, p, f) => def(`matrix.${n}`, `id${p ? ` ${p}` : ''}`, f), row = (m, r) => { if (!m?.f.m[r]) throw new Error(`Row ${r} is outside this matrix.`); return m.f.m[r]; };
  def('matrix.new', 'rows columns initial_value', (S, r = 0, c = 0, v = NaN) => new Obj('matrix', { m: Array.from({ length: r }, () => new Array(c).fill(v)), w: c }));
  M('get', 'row column', (S, m, r, c) => row(m, r)[c] ?? NaN); M('set', 'row column value', (S, m, r, c, v) => { row(m, r)[c] = v; }); M('rows', '', (S, m) => m.f.m.length); M('columns', '', (S, m) => m.f.m[0]?.length ?? m.f.w);
  M('row', 'row', (S, m, r) => new Arr([...row(m, r)])); M('col', 'column', (S, m, c) => new Arr(m.f.m.map((r) => r[c])));
  M('add_row', 'row array_id', (S, m, r = m.f.m.length, a) => { m.f.m.splice(r, 0, a ? [...a.a] : new Array(m.f.m[0]?.length ?? m.f.w).fill(NaN)); }); M('add_col', 'column array_id', (S, m, c = m.f.m[0]?.length ?? 0, a) => { m.f.m.forEach((r, k) => r.splice(c, 0, a ? a.a[k] : NaN)); });
  M('remove_row', 'row', (S, m, r = m.f.m.length - 1) => new Arr(m.f.m.splice(r, 1)[0] ?? [])); M('fill', 'value', (S, m, v) => { m.f.m.forEach((r) => r.fill(v)); });
  const P = (n, p, f) => def(`map.${n}`, `id${p ? ` ${p}` : ''}`, f);
  def('map.new', '', () => new Obj('map', { m: new Map() }));
  P('put', 'key value', (S, m, k, v) => { m.f.m.set(k, v); }); P('get', 'key', (S, m, k) => m.f.m.get(k) ?? NaN); P('contains', 'key', (S, m, k) => m.f.m.has(k)); P('remove', 'key', (S, m, k) => { m.f.m.delete(k); }); P('size', '', (S, m) => m.f.m.size); P('clear', '', (S, m) => { m.f.m.clear(); }); P('keys', '', (S, m) => new Arr([...m.f.m.keys()])); P('values', '', (S, m) => new Arr([...m.f.m.values()]));
  return F;
}

/** Plain values: colours and the words functions take. A word's value is its own last part ("line_left"). */
export const CONST = { 'math.pi': Math.PI, 'math.e': Math.E, 'math.phi': 1.618033988749895, ...Object.fromEntries(Object.entries(HEX).map(([k, v]) => [`color.${k}`, v])) };
export const WORDS = ['plot', 'shape', 'location', 'size', 'position', 'extend', 'xloc', 'yloc', 'text', 'format', 'display', 'order', 'font', 'scale', 'currency', 'barmerge', 'earnings', 'dividends', 'alert', 'dayofweek', 'hline', 'session', 'adjustment'];

/** Names from Pine 3 and 4 that later moved into a group. */
export const OLD = {
  study: 'indicator', tostring: 'str.tostring', security: 'request.security', tr: 'ta.tr', iff: 'iff',
  ...Object.fromEntries('sma ema rma wma vwma swma hma alma rsi atr macd bb bbw kc stoch cci mfi highest lowest highestbars lowestbars crossover crossunder cross change mom roc stdev variance dev cum barssince valuewhen pivothigh pivotlow supertrend sar dmi vwap linreg percentrank rising falling median tsi cmo wpr correlation'.split(' ').map((n) => [n, `ta.${n}`])),
  ...Object.fromEntries('abs max min round floor ceil sqrt pow exp log log10 sign sum avg sin cos tan random'.split(' ').map((n) => [n, `math.${n}`])),
  ...Object.fromEntries(Object.keys(HEX).map((n) => [n, `color.${n}`])),
};
