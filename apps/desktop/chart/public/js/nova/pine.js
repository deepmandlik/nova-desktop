// Runs Pine Script on the chart's candles, one candle at a time, written for Nova. The result has the same shape
// as the editor's JavaScript scripts, so plots, settings, drawings and the strategy tester need nothing extra.

import { Arr, CONST, Obj, OLD, WORDS, isNa, library, rgb, truthy } from './pine-lib.js';
import { PineError, isPine, parse } from './pine-parser.js';

export { isPine, PineError };
const BREAK = Symbol('break'), NEXT = Symbol('continue');
const BARS = ['open', 'high', 'low', 'close', 'volume', 'hl2', 'hlc3', 'ohlc4', 'hlcc4'];
const DATE = ['year', 'month', 'dayofmonth', 'dayofweek', 'hour', 'minute', 'second', 'weekofyear'];

/** api: what a script may use (script-worker.js). ctx: { tfSec, symbol, tzOffset }. Returns { onBar(i, s), finish() }. */
export function preparePine(code, api, ctx = {}) {
  const tree = parse(code), n = api.n, tz = ctx.tzOffset || 0, sec = ctx.tfSec || 86400;
  const lastClose = api.close[n - 1] || 1;
  const rt = { i: 0, line: null, s: null, n, open: api.open, high: api.high, low: api.low, close: api.close, volume: api.volume, time: api.time, mintick: lastClose >= 1 ? 0.01 : 0.0001 };
  const lib = library(rt), series = { ...Object.fromEntries(BARS.slice(0, 8).map((k) => [k, api[k]])), hlcc4: api.close.map((c, i) => (api.high[i] + api.low[i] + 2 * c) / 4) };
  const ms = (i) => (rt.time[i] - tz) * 1000, notes = new Set();
  const note = (t) => { if (!notes.has(t)) { notes.add(t); api.log(t); } };
  const isStrategy = tree.body.some((b) => b.k === 'expr' && b.e.k === 'call' && b.e.f.name === 'strategy');

  // --- drawings: kept as objects until the end, then the newest ones go on the chart --------------
  const drawn = [];
  const where = (v, loc) => { if (loc !== 'bar_time') return v; let a = 0, b = n - 1; while (a < b) { const m = (a + b + 1) >> 1; if (ms(m) <= v) a = m; else b = m - 1; } return a; };
  const maker = (kind, names) => {
    const params = names.split(' ');
    lib[`${kind}.new`] = { p: params, f: (S, ...a) => { const f = {}; params.forEach((k, j) => { f[k] = a[j]; }); const o = new Obj(kind, f); drawn.push(o); return o; } };
    for (const k of params) {
      lib[`${kind}.set_${k}`] = { p: ['id', k], f: (S, o, v) => { if (o) o.f[k] = v; } };
      lib[`${kind}.get_${k}`] = { p: ['id'], f: (S, o) => (o ? o.f[k] : NaN) };
    }
    lib[`${kind}.delete`] = { p: ['id'], f: (S, o) => { if (o) o.gone = true; } };
    lib[`${kind}.copy`] = { p: ['id'], f: (S, o) => { const c = new Obj(kind, { ...o.f }); drawn.push(c); return c; } };
  };
  maker('line', 'x1 y1 x2 y2 xloc extend color style width');
  maker('label', 'x y text xloc yloc color style textcolor size textalign tooltip');
  maker('box', 'left top right bottom border_color border_width border_style extend xloc bgcolor text text_size text_color text_halign text_valign');
  maker('table', 'position columns rows bgcolor frame_color frame_width border_color border_width');
  const pair = (kind, m, a, b) => { lib[`${kind}.${m}`] = { p: ['id', a, b], f: (S, o, u, v) => { if (o) { o.f[a] = u; o.f[b] = v; } } }; };
  pair('line', 'set_xy1', 'x1', 'y1'); pair('line', 'set_xy2', 'x2', 'y2'); pair('label', 'set_xy', 'x', 'y'); pair('box', 'set_lefttop', 'left', 'top'); pair('box', 'set_rightbottom', 'right', 'bottom');
  lib['table.cell'] = { p: 'table_id column row text width height text_color text_halign text_valign text_size bgcolor'.split(' '), f: (S, t, c, r, v) => { if (t) ((t.cells ||= [])[r] ||= [])[c] = String(v ?? ''); } };
  lib['table.clear'] = { p: ['table_id'], f: (S, t) => { if (t) t.cells = []; } };

  // --- what a script shows ------------------------------------------------------------------------
  const outs = [];
  const shown = (S, make) => { if (!S.o) { S.o = make(); outs.push(S.o); } return S.o; };
  const hidden = (d) => d === 'none' || d === false;
  lib.plot = { p: 'series title color linewidth style trackprice histbase offset join editable show_last display'.split(' '), f(S, v, title, color, w, style, tp, hb, offset = 0, j, e, last, display) {
    const o = shown(S, () => ({ k: 'plot', title, color: null, w, style, offset: Math.round(offset) || 0, last, off: hidden(display), v: new Float64Array(n).fill(NaN), c: new Array(n).fill(null), many: false }));
    const gone = color === null || (typeof color === 'number' && isNa(color));
    o.v[rt.i] = gone || typeof v === 'boolean' ? (gone ? NaN : Number(v)) : v ?? NaN;
    if (typeof color === 'string') { o.c[rt.i] = color; if (o.color && o.color !== color) o.many = true; o.color ||= color; }
    return o;
  } };
  lib.hline = { p: 'price title color linestyle linewidth editable display'.split(' '), f: (S, price, title, color, a, b, c, display) => shown(S, () => ({ k: 'hline', price, color: color || undefined, off: hidden(display) })) };
  lib.fill = { p: 'a b color title editable show_last fillgaps display'.split(' '), f(S, a, b, color) { const o = shown(S, () => ({ k: 'fill', a, b, color: null })); if (typeof color === 'string') o.color ||= color; } };
  const SH = (s = '') => (/up$/.test(s) ? 'arrowUp' : /down$/.test(s) ? 'arrowDown' : /square|diamond|flag/.test(s) ? 'square' : 'circle');
  const SIZE = { tiny: 1, small: 1, normal: 2, large: 3, huge: 4, auto: 1 };
  const mark = (char) => (S, v, title, style, location = 'abovebar', color, offset = 0, text, tc, ed, size, last, display) => {
    const o = shown(S, () => ({ k: 'mark', shape: char ? 'circle' : SH(style), position: location === 'belowbar' || location === 'bottom' ? 'below' : 'above', size: char ? 0 : SIZE[size] ?? 1, text: char ? style || '•' : text, color: null, off: hidden(display), at: [] }));
    const on = typeof v === 'number' ? !isNa(v) && v !== 0 : truthy(v), to = rt.i + (Math.round(offset) || 0);
    if (on && typeof color !== 'object') { o.color ||= typeof color === 'string' ? color : null; if (to >= 0 && to < n) o.at.push(to); }
  };
  lib.plotshape = { p: 'series title style location color offset text textcolor editable size show_last display'.split(' '), f: mark(false) };
  lib.plotchar = { p: 'series title char location color offset text textcolor editable size show_last display'.split(' '), f: mark(true) };
  lib.plotarrow = { p: 'series title colorup colordown'.split(' '), f(S, v, t, up, dn) { if (v > 0) mark(false)((S.u ||= {}), true, t, 'arrowup', 'belowbar', up || '#26A69A'); else if (v < 0) mark(false)((S.d ||= {}), true, t, 'arrowdown', 'abovebar', dn || '#EF5350'); } };
  for (const k of ['bgcolor', 'barcolor', 'plotbar', 'plotcandle']) lib[k] = { p: [], any: true, f: () => note(`${k}() isn't drawn on this chart. Everything else runs.`) };
  for (const k of ['alertcondition', 'alert', 'max_bars_back', 'strategy.risk.max_drawdown', 'strategy.risk.max_intraday_loss', 'strategy.risk.max_position_size', 'strategy.risk.allow_entry_in']) lib[k] = { p: [], any: true, f: () => note(`${k}() is skipped here. ${/^alert/.test(k) ? 'Use the Alert button for price alerts.' : 'The test does not apply it.'}`) };
  lib['log.info'] = lib['log.warning'] = lib['log.error'] = { p: ['message'], f: (S, m) => { if (rt.i === n - 1) api.log(m); } };
  lib['runtime.error'] = { p: ['message'], f: (S, m) => { throw new PineError(String(m), rt.line); } };

  // --- settings -----------------------------------------------------------------------------------
  const input = (names, read) => ({ p: names.split(' '), once: true, f: (S, ...a) => { const o = {}; names.split(' ').forEach((k, j) => { o[k] = a[j]; }); return read(o); } });
  const ask = (o, def, extra = {}) => api.input(String(o.title || 'Setting'), def, { min: o.minval, max: o.maxval, step: o.step, group: o.group, inline: o.inline, tooltip: o.tooltip, options: o.options ? [].concat(o.options.a ?? o.options).map(String) : undefined, ...extra });
  const NUM = 'defval title minval maxval step tooltip inline group confirm options';
  const number = (int) => (o) => { if (o.options) return Number(ask({ ...o, minval: undefined }, String(o.defval))); const v = ask(o, Number(o.defval)); return int ? Math.round(v) : v; };
  const word = (o) => ask(o, String(o.defval ?? ''));
  const colour = (o) => { const c = rgb(o.defval) || [79, 163, 247, 1], v = ask(o, '#' + c.slice(0, 3).map((q) => Math.round(q).toString(16).padStart(2, '0')).join('')); const d = rgb(v); return c[3] < 1 ? `rgba(${d[0]}, ${d[1]}, ${d[2]}, ${c[3]})` : v; };
  lib['input.int'] = input(NUM, number(true)); lib['input.float'] = input(NUM, number(false)); lib['input.price'] = input(NUM, number(false));
  lib['input.time'] = input('defval title tooltip inline group confirm', (o) => o.defval);
  lib['input.bool'] = input('defval title tooltip inline group confirm', (o) => ask(o, truthy(o.defval)));
  for (const k of ['string', 'timeframe', 'session', 'symbol', 'text_area']) lib[`input.${k}`] = input('defval title options tooltip inline group confirm', word);
  lib['input.source'] = input('defval title tooltip inline group confirm', (o) => o.defval); // a built-in price is handled in call()
  lib['input.color'] = input('defval title tooltip inline group confirm', colour);
  lib.input = input('defval title tooltip inline group type minval maxval step options confirm', (o) => (typeof o.defval === 'boolean' ? ask(o, o.defval) : typeof o.defval === 'number' ? number(false)(o) : /^#|^rgba/.test(o.defval) ? colour(o) : word(o)));

  // --- declarations and orders --------------------------------------------------------------------
  const HEAD = 'title shorttitle overlay format precision scale max_bars_back timeframe timeframe_gaps explicit_plot_zorder max_lines_count max_labels_count max_boxes_count';
  let cap = {};
  const head = (o) => { cap = { line: o.max_lines_count, label: o.max_labels_count, box: o.max_boxes_count }; };
  lib.indicator = input(HEAD, (o) => { head(o); api.indicator(o.title, { overlay: truthy(o.overlay), shortName: o.shorttitle, precision: o.precision }); });
  lib.strategy = input(`${HEAD.replace(' timeframe timeframe_gaps', '')} pyramiding calc_on_order_fills calc_on_every_tick backtest_fill_limits_assumption default_qty_type default_qty_value initial_capital currency slippage commission_type commission_value process_orders_on_close close_entries_rule margin_long margin_short risk_free_rate use_bar_magnifier fill_orders_on_standard_ohlc`, (o) => {
    head(o);
    const q = o.default_qty_value ?? 1;
    api.strategy(o.title, { overlay: truthy(o.overlay), shortName: o.shorttitle, precision: o.precision, capital: o.initial_capital ?? 1000000, pyramiding: o.pyramiding, commission: /cash/.test(o.commission_type) ? 0 : o.commission_value, feePerOrder: o.commission_type === 'cash_per_order' ? o.commission_value : undefined, feePerUnit: o.commission_type === 'cash_per_contract' ? o.commission_value : undefined,
      slippage: o.slippage ? ((o.slippage * rt.mintick) / lastClose) * 100 : undefined, fillOn: truthy(o.process_orders_on_close) ? 'close' : 'open',
      size: o.default_qty_type === 'percent_of_equity' ? { percent: q } : o.default_qty_type === 'cash' ? { cash: q } : { qty: q } });
  });
  const exits = new Map();
  const order = (f) => (S, ...a) => { if (!rt.s) throw new PineError('Orders only work in a script that starts with strategy().', rt.line); return f(...a); };
  const enter = (id, dir, qty, limit, stop, on, on2, comment, a, b, when) => { if (when !== undefined && !truthy(when)) return; rt.s[dir === 'short' || dir === false ? 'short' : 'long'](id, { qty: isNa(qty) ? undefined : qty, limit: isNa(limit) ? undefined : limit, stop: isNa(stop) ? undefined : stop, comment }); };
  const ENTRY = 'id direction qty limit stop oca_name oca_type comment alert_message disable_alert when'.split(' ');
  lib['strategy.entry'] = { p: ENTRY, f: order(enter) }; lib['strategy.order'] = { p: ENTRY, f: order(enter) };
  lib['strategy.close'] = { p: 'id comment qty qty_percent alert_message immediately disable_alert when'.split(' '), f: order((id, comment, qty, pct, a, b, c, when) => { if (when === undefined || truthy(when)) rt.s.close(id, { comment, share: share(id, qty, pct) }); }) };
  lib['strategy.close_all'] = { p: 'comment alert_message immediately disable_alert when'.split(' '), f: order((comment, a, b, c, when) => { if (when === undefined || truthy(when)) rt.s.close(null, { comment: typeof comment === 'string' ? comment : undefined }); }) };
  lib['strategy.cancel'] = { p: ['id', 'when'], f: order((id, when) => { if (when === undefined || truthy(when)) rt.s.cancel(id); }) }; lib['strategy.cancel_all'] = { p: [], f: order(() => rt.s.cancel(null)) };
/** How much of a trade an exit closes, from 0 to 1. */
  const share = (id, qty, pct) => { if (!isNa(qty)) { const held = (rt.s.lots ?? []).filter((l) => !id || l.id === id).reduce((t, l) => t + (l.full ?? l.qty), 0); return held ? Math.min(1, qty / held) : 1; } return isNa(pct) ? 1 : Math.max(0, Math.min(1, pct / 100)); };
  lib['strategy.exit'] = { p: 'id from_entry qty qty_percent profit limit loss stop trail_price trail_points trail_offset oca_name comment comment_profit comment_loss comment_trailing alert_message alert_profit alert_loss alert_trailing disable_alert when'.split(' '), f: order((id, from, qty, pct, profit, limit, loss, stop, tprice, tpoints, toffset, ...rest) => {
    if (rest.at(-1) !== undefined && !truthy(rest.at(-1)) && rest.length === 11) return;
    const key = `${id}|${from ?? ''}`;
    let x = exits.get(key);
    if (!x) { x = { rule: { from: from ? String(from) : null, stopLoss: 0, takeProfit: 0, trailing: 0 }, set: -1 }; for (const k of ['stopPrice', 'limitPrice', 'stopDist', 'limitDist', 'trailDist', 'trailStart', 'trailPrice']) x.rule[k] = new Float64Array(n).fill(NaN); exits.set(key, x); api.addExit(x.rule); }
    const put = (k, v, m = 1) => { x.rule[k][rt.i] = isNa(v) ? NaN : v * m; };
    put('stopPrice', stop); put('limitPrice', limit); put('stopDist', loss, rt.mintick); put('limitDist', profit, rt.mintick); put('trailDist', isNa(toffset) ? NaN : toffset, rt.mintick); put('trailStart', tpoints, rt.mintick); put('trailPrice', tprice);
    x.rule.share = share(from, qty, pct);
    x.set = rt.i;
  }) };
  /** An exit stays in force until its trade ends, even on candles where the script doesn't call it again. */
  const carryExits = () => { for (const x of exits.values()) if (x.set < rt.i && rt.i && (rt.s.position.qty || rt.s.waiting)) for (const k of Object.keys(x.rule)) if (x.rule[k] instanceof Float64Array) x.rule[k][rt.i] = x.rule[k][rt.i - 1]; };

  // --- time and symbol ----------------------------------------------------------------------------
  const part = (t, what) => { const d = new Date(t + tz * 1000); return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, dayofmonth: d.getUTCDate(), dayofweek: d.getUTCDay() + 1, hour: d.getUTCHours(), minute: d.getUTCMinutes(), second: d.getUTCSeconds(), weekofyear: Math.ceil(((d - Date.UTC(d.getUTCFullYear(), 0, 1)) / 86400000 + 1) / 7) }[what]; };
  for (const k of DATE) lib[k] = { p: ['time', 'timezone'], f: (S, t) => part(t, k) };
  lib.timestamp = { p: null, f: (S, ...a) => { if (typeof a[0] === 'string') { if (a.length === 1) { const d = Date.parse(/[zZ]|[+-]\d\d:?\d\d$/.test(a[0]) ? a[0] : `${a[0]} UTC`); return Number.isFinite(d) ? d : NaN; } a = a.slice(1); } return Date.UTC(a[0], (a[1] ?? 1) - 1, a[2] ?? 1, a[3] ?? 0, a[4] ?? 0, a[5] ?? 0) - tz * 1000; } };
  const inside = (s) => { const m = /(\d\d)(\d\d)-(\d\d)(\d\d)/.exec(s || ''); if (!m) return true; const d = part(ms(rt.i), 'hour') * 60 + part(ms(rt.i), 'minute'), a = m[1] * 60 + +m[2], b = m[3] * 60 + +m[4]; return a <= b ? d >= a && d < b : d >= a || d < b; };
  lib.time = { p: ['timeframe', 'session', 'timezone'], f: (S, tf, s) => { if (!inside(s)) return NaN; const step = tfSeconds(tf); return step > sec ? Math.floor(rt.time[rt.i] / step) * step * 1000 - tz * 1000 : ms(rt.i); } };
  lib.time_close = { p: ['timeframe', 'session', 'timezone'], f: (S, tf, s) => (inside(s) ? ms(rt.i) + sec * 1000 : NaN) };
  const tfSeconds = (tf) => { if (!tf) return sec; const m = /^(\d*)([SDWM]?)$/.exec(String(tf)); return m ? (Number(m[1]) || 1) * { S: 1, '': 60, D: 86400, W: 604800, M: 2592000 }[m[2]] : sec; };
  lib['timeframe.change'] = { p: ['timeframe'], f: (S, tf) => { const k = tfSeconds(tf), id = k === 2592000 ? part(ms(rt.i), 'month') : Math.floor((rt.time[rt.i] + (k === 604800 ? 3 * 86400 : 0)) / k), o = S.v !== undefined && S.v !== id; S.v = id; return o; } };
  lib['timeframe.in_seconds'] = { p: ['timeframe'], f: (S, tf) => tfSeconds(tf) };
  const ticker = String(ctx.symbol || '').replace(/^[A-Z]+:/, '');
  const period = sec >= 2592000 ? 'M' : sec >= 604800 ? 'W' : sec >= 86400 ? (sec === 86400 ? 'D' : `${sec / 86400}D`) : sec >= 60 ? String(sec / 60) : `${sec}S`;
  const mine = (sym) => !sym || String(sym).replace(/^[A-Z]+:/, '') === ticker;
  lib['request.security'] = { p: 'symbol timeframe expression gaps lookahead ignore_invalid_symbol currency calc_bars_count'.split(' '), f: () => NaN }; // read in security()
  // Reports and dividends sit on the first candle that could react to them: a report after the close belongs to the next day.
  const firstAfter = (e, live) => {
    if (sec < 86400) { let a = 0, b = n; const at = e.t + (live ? tz : 0); while (a < b) { const m = (a + b) >> 1; if (api.time[m] >= at) b = m; else a = m + 1; } return a; }
    const known = e.day + (e.when === 'before the market opens' || !live ? 0 : 86400);
    let a = 0, b = n; while (a < b) { const m = (a + b) >> 1; if (api.time[m] + sec > known) b = m; else a = m + 1; }
    return a;
  };
  const facts = (list, field, live) => { const out = new Float64Array(n).fill(NaN); for (const e of list ?? []) { const v = e[field], i = Number.isFinite(v) ? firstAfter(e, live) : n; if (i < n && (i || e.day >= api.time[0] - sec)) out[i] = v; } return out; };
  const reported = (kind, fields, live) => ({ p: 'ticker field gaps lookahead ignore_invalid_symbol currency'.split(' '), f: (S, sym, field, gaps) => {
    if (sym && !mine(sym)) throw new PineError("Nova can't mix in another symbol yet.", rt.line);
    S.v ||= facts(ctx.events?.[kind], fields[field] ?? Object.values(fields)[0], live);
    const v = S.v[rt.i]; if (gaps === 'gaps_on') return v;
    if (S.at !== rt.i) { S.at = rt.i; if (!isNa(v)) S.last = v; }
    return S.last ?? NaN;
  } });
  lib['request.earnings'] = reported('earnings', { actual: 'act', estimate: 'est', standardized: 'act' }, true);
  lib['request.dividends'] = reported('dividends', { gross: 'amount', net: 'amount' }, false);
  // Bigger candles, built from the chart's own: { bars, key: the bigger candle each chart candle belongs to }.
  const bigger = new Map();
  const group = (tf) => {
    const step = tfSeconds(tf);
    if (bigger.has(step)) return bigger.get(step);
    const g = { key: new Array(n), open: [], high: [], low: [], close: [], volume: [], time: [] };
    let last = null, day = null, first = 0;
    for (let i = 0; i < n; i++) {
      const t = api.time[i], d = Math.floor(t / 86400);
      if (d !== day) { day = d; first = t; }
      const id = step >= 2592000 ? `${new Date(t * 1000).getUTCFullYear()}-${Math.floor(new Date(t * 1000).getUTCMonth() / Math.round(step / 2592000))}` : step >= 604800 ? Math.floor((d + 3) / (step / 86400)) : step >= 86400 ? Math.floor(d / (step / 86400)) : `${d}-${Math.floor((t - first) / step)}`;
      let k = g.time.length - 1;
      if (id !== last) { last = id; k++; g.time[k] = t; g.open[k] = api.open[i]; g.high[k] = api.high[i]; g.low[k] = api.low[i]; g.volume[k] = 0; }
      g.high[k] = Math.max(g.high[k], api.high[i]); g.low[k] = Math.min(g.low[k], api.low[i]); g.close[k] = api.close[i]; g.volume[k] += api.volume[i]; g.key[i] = k;
    }
    g.hl2 = g.high.map((h, k) => (h + g.low[k]) / 2); g.hlc3 = g.high.map((h, k) => (h + g.low[k] + g.close[k]) / 3); g.ohlc4 = g.high.map((h, k) => (g.open[k] + h + g.low[k] + g.close[k]) / 4); g.hlcc4 = g.high.map((h, k) => (h + g.low[k] + 2 * g.close[k]) / 4);
    bigger.set(step, g);
    return g;
  };
  const RAW = ['open', 'high', 'low', 'close', 'volume', 'time'], plain = { ...series };
  /** Runs f with the bigger candles in place of the chart's, at candle k. */
  const on = (g, k, f) => {
    const was = { i: rt.i, s: rt.s };
    for (const x of RAW) rt[x] = g[x]; for (const x of BARS) series[x] = g[x]; rt.i = k;
    try { return f(); } finally { for (const x of RAW) rt[x] = api[x]; Object.assign(series, plain); rt.i = was.i; rt.s = was.s; }
  };
  const TRADE = { profit: (t, open) => (open ? ((t.side === 'long' ? 1 : -1) * (rt.close[rt.i] - t.price)) * t.qty : t.pnl), entry_price: (t) => t.entryPrice ?? t.price, exit_price: (t) => t.exitPrice ?? NaN, entry_bar_index: (t) => t.entryIndex ?? t.i, exit_bar_index: (t) => t.exitIndex ?? NaN, entry_id: (t) => t.id, exit_id: (t) => t.reason ?? '', entry_comment: (t) => t.comment ?? '', size: (t) => (t.side === 'short' ? -t.qty : t.qty), entry_time: (t) => ms(t.entryIndex ?? t.i), exit_time: (t) => ms(t.exitIndex), profit_percent: (t) => t.pnlPct ?? NaN, max_runup: (t) => t.runup, max_drawdown: (t) => t.drawdown ?? t.dd, commission: (t) => t.commission ?? t.entryComm };
  for (const [k, f] of Object.entries(TRADE)) for (const open of [true, false]) lib[`strategy.${open ? 'open' : 'closed'}trades.${k}`] = { p: ['trade_num'], f: (S, j) => { const t = (open ? rt.s?.lots : rt.s?.closed)?.[j]; return t ? f(t, open) : /_id|comment/.test(k) ? '' : NaN; } };
  const pos = () => rt.s?.position ?? { side: null, qty: 0, avgPrice: null, openProfit: 0 };
  const VARS = {
    ...Object.fromEntries(BARS.map((k) => [k, () => series[k][rt.i]])), ...Object.fromEntries(DATE.map((k) => [k, () => part(ms(rt.i), k)])),
    na: () => NaN, time: () => ms(rt.i), time_close: () => ms(rt.i) + sec * 1000, time_tradingday: () => Math.floor(api.time[rt.i] / 86400) * 86400000, timenow: () => Date.now(), bar_index: () => rt.i, last_bar_index: () => n - 1, last_bar_time: () => ms(n - 1), n: () => rt.i,
    'ta.tr': () => lib['ta.tr'].f({}, true), 'barstate.isfirst': () => rt.i === 0, 'barstate.islast': () => rt.i === n - 1, 'barstate.isconfirmed': () => true, 'barstate.isnew': () => true, 'barstate.ishistory': () => rt.i < n - 1, 'barstate.isrealtime': () => rt.i === n - 1, 'barstate.islastconfirmedhistory': () => rt.i === n - 2,
    'syminfo.ticker': () => ticker, 'syminfo.tickerid': () => ticker, 'syminfo.root': () => ticker, 'syminfo.description': () => ticker, 'syminfo.prefix': () => '', 'syminfo.currency': () => (/\.(NS|BO)$/.test(ticker) ? 'INR' : 'USD'), 'syminfo.mintick': () => rt.mintick, 'syminfo.pointvalue': () => 1, 'syminfo.type': () => 'stock', 'syminfo.timezone': () => 'exchange', 'syminfo.session': () => 'regular',
    'timeframe.period': () => period, 'timeframe.multiplier': () => (sec >= 86400 ? sec / 86400 : sec / 60), 'timeframe.isintraday': () => sec < 86400, 'timeframe.isdaily': () => sec === 86400, 'timeframe.isweekly': () => sec === 604800, 'timeframe.ismonthly': () => sec >= 2592000, 'timeframe.isdwm': () => sec >= 86400, 'timeframe.isminutes': () => sec < 86400, 'timeframe.isseconds': () => false,
    'strategy.position_size': () => { const q = pos(); return q.side === 'short' ? -q.qty : q.qty; }, 'strategy.position_avg_price': () => pos().avgPrice ?? NaN, 'strategy.openprofit': () => pos().openProfit, 'strategy.opentrades': () => rt.s?.open ?? 0, 'strategy.closedtrades': () => rt.s?.closed.length ?? 0, 'strategy.equity': () => rt.s?.equity ?? NaN, 'strategy.netprofit': () => (rt.s?.closed ?? []).reduce((a, t) => a + t.pnl, 0), 'strategy.wintrades': () => (rt.s?.closed ?? []).filter((t) => t.pnl > 0).length, 'strategy.losstrades': () => (rt.s?.closed ?? []).filter((t) => t.pnl <= 0).length, 'strategy.initial_capital': () => rt.s?.capital ?? NaN,
    'strategy.long': () => 'long', 'strategy.short': () => 'short', 'strategy.fixed': () => 'fixed', 'strategy.cash': () => 'cash', 'strategy.percent_of_equity': () => 'percent_of_equity', 'strategy.commission.percent': () => 'percent', 'strategy.commission.cash_per_order': () => 'cash_per_order', 'strategy.commission.cash_per_contract': () => 'cash_per_contract', 'strategy.oca.none': () => 'none', 'strategy.oca.cancel': () => 'cancel', 'strategy.oca.reduce': () => 'reduce',
    ...Object.fromEntries('integer float bool string color source resolution session symbol time'.split(' ').map((k) => [`input.${k}#`, () => k])),
  };
  const running = (step) => { let at = -1, v = 0; return () => { while (at < rt.i) { at++; v = step(v, at); } return v; }; }; // running totals such as on-balance volume
  VARS['ta.obv'] = running((v, i) => (i ? v + Math.sign(api.close[i] - api.close[i - 1]) * api.volume[i] : 0));
  VARS['ta.accdist'] = running((v, i) => v + (api.high[i] === api.low[i] ? 0 : ((2 * api.close[i] - api.low[i] - api.high[i]) / (api.high[i] - api.low[i])) * api.volume[i]));
  { const st = {}; let at = -1, v = NaN; VARS['ta.vwap'] = () => { if (at !== rt.i) { at = rt.i; v = lib['ta.vwap'].f(st); } return v; }; }

  // --- compile the tree to closures ---------------------------------------------------------------
  // A frame is one running copy of the script or of a function: v = values now, h = past values, st = state per place in the code.
  const frame = () => ({ v: [], h: [], st: [] });
  const decls = new Map(), changed = new Set(); // the script's own top-level variables
  for (const b of tree.body) if (b.k === 'decl') decls.set(b.name, b);
  JSON.stringify(tree.body, (k, v) => { if (v?.k === 'set' && v.to.k === 'id') changed.add(v.to.name); return v; });
  const G = frame(), funcs = new Map(), types = new Map();
  let head1 = null; // the strategy() line
  const newFn = () => ({ slots: 0, nodes: 0, keep: new Set() });
  const top = newFn();
  const path = (e) => (e.k === 'id' ? e.name : e.k === 'member' ? (path(e.o) ? `${path(e.o)}.${e.name}` : null) : null);
  const full = (nm) => (lib[nm] || VARS[nm] || nm in CONST ? nm : OLD[nm] && !(nm in VARS && !lib[OLD[nm]]) ? OLD[nm] : nm);

  class Scope {
    constructor(fn, up) { this.fn = fn; this.up = up; this.names = new Map(); }
    add(nm) { const slot = this.fn.slots++; this.names.set(nm, { fn: this.fn, slot }); return slot; }
    find(nm) { for (let s = this; s; s = s.up) if (s.names.has(nm)) return s.names.get(nm); return null; }
  }
  const root = new Scope(top, null);
  const pick = (ref, fn) => (ref.fn === fn ? (fr) => fr.v[ref.slot] : () => G.v[ref.slot]);
  const at = (line, f) => (fr) => { rt.line = line; return f(fr); };

  function block(list, sc) {
    const fs = list.map((s) => stmt(s, sc)).filter(Boolean);
    if (fs.length === 1) return fs[0];
    return (fr) => { let v = NaN; for (const f of fs) { v = f(fr); if (v === BREAK || v === NEXT) return v; } return v; };
  }
  function stmt(s, sc) {
    const fn = sc.fn;
    if (s.k === 'func') { funcs.set(s.name, { ...s, scope: sc }); return null; }
    if (s.k === 'type') { types.set(s.name, s.fields.map((f) => ({ name: f.name, def: f.def ? expr(f.def, sc) : () => NaN }))); return null; }
    if (s.k === 'break') return () => BREAK;
    if (s.k === 'continue') return () => NEXT;
    if (s.k === 'expr') { const f = at(s.line, expr(s.e, sc)); if (s.e.k === 'call' && s.e.f.name === 'strategy') head1 = f; return f; }
    if (s.k === 'decl') {
      const e = expr(s.e, sc), slot = sc.add(s.name);
      if (!s.persist) return at(s.line, (fr) => (fr.v[slot] = e(fr)));
      const id = fn.nodes++;
      return at(s.line, (fr) => { if (!fr.st[id]) { fr.st[id] = true; fr.v[slot] = e(fr); } return fr.v[slot]; });
    }
    if (s.k === 'tuple') {
      const e = expr(s.e, sc), slots = s.names.map((nm) => sc.add(nm));
      return at(s.line, (fr) => { const v = e(fr); if (!Array.isArray(v)) { if (isNa(v)) { for (const k of slots) fr.v[k] = NaN; return v; } throw new PineError('This function does not return a list of values.', s.line); } slots.forEach((k, j) => { fr.v[k] = v[j]; }); return v; });
    }
    // set
    const e = expr(s.e, sc);
    if (s.to.k === 'member') { const o = expr(s.to.o, sc), f = s.to.name; return at(s.line, (fr) => { const t = o(fr); if (!t?.f) throw new PineError(`"${f}" can't be set on an empty value.`, s.line); return (t.f[f] = e(fr)); }); }
    const ref = sc.find(s.to.name);
    if (!ref) throw new PineError(`"${s.to.name}" is changed before it is created. Use = the first time.`, s.line);
    return at(s.line, ref.fn === fn ? (fr) => (fr.v[ref.slot] = e(fr)) : (fr) => (G.v[ref.slot] = e(fr)));
  }

  function expr(e, sc) {
    const fn = sc.fn;
    switch (e.k) {
      case 'lit': { const v = e.v; return () => v; }
      case 'list': { const f = e.items.map((x) => expr(x, sc)); return (fr) => f.map((g) => g(fr)); }
      case 'neg': { const a = expr(e.a, sc); return (fr) => -a(fr); }
      case 'not': { const a = expr(e.a, sc); return (fr) => !truthy(a(fr)); }
      case 'cond': { const c = expr(e.c, sc), a = expr(e.a, sc), b = expr(e.b, sc); return (fr) => (truthy(c(fr)) ? a(fr) : b(fr)); }
      case 'bin': return binary(e, sc);
      case 'if': { const c = expr(e.c, sc), a = block(e.then, new Scope(fn, sc)), b = e.other ? block(e.other, new Scope(fn, sc)) : () => NaN; return (fr) => (truthy(c(fr)) ? a(fr) : b(fr)); }
      case 'switch': {
        const on = e.on && expr(e.on, sc), cs = e.cases.map((c) => [c.c && expr(c.c, sc), block(c.body, new Scope(fn, sc))]);
        return (fr) => { const v = on && on(fr); for (const [c, b] of cs) if (!c || (on ? c(fr) === v : truthy(c(fr)))) return b(fr); return NaN; };
      }
      case 'while': { const c = expr(e.c, sc), b = block(e.body, new Scope(fn, sc)); return (fr) => { let v = NaN; while (truthy(c(fr))) { const r = b(fr); if (r === BREAK) break; if (r !== NEXT) v = r; } return v; }; }
      case 'for': {
        const a = expr(e.from, sc), z = expr(e.to, sc), by = e.by && expr(e.by, sc), inner = new Scope(fn, sc), slot = inner.add(e.v), b = block(e.body, inner);
        return (fr) => { const s = a(fr), t = z(fr); let v = NaN; if (isNa(s) || isNa(t)) return v; const step = Math.abs(by ? by(fr) : 1) * (s <= t ? 1 : -1); if (!step) return v; for (let i = s; step > 0 ? i <= t : i >= t; i += step) { fr.v[slot] = i; const r = b(fr); if (r === BREAK) break; if (r !== NEXT) v = r; } return v; };
      }
      case 'forin': {
        const a = expr(e.a, sc), inner = new Scope(fn, sc), i = e.i && inner.add(e.i), slot = inner.add(e.v), b = block(e.body, inner);
        return (fr) => { let v = NaN; const list = a(fr)?.a ?? []; for (let k = 0; k < list.length; k++) { if (e.i) fr.v[i] = k; fr.v[slot] = list[k]; const r = b(fr); if (r === BREAK) break; if (r !== NEXT) v = r; } return v; };
      }
      case 'id': case 'member': return value(e, sc);
      case 'hist': return past(e, sc);
      case 'call': return call(e, sc);
      default: throw new PineError("Nova can't read this part.", e.line);
    }
  }
  function binary(e, sc) {
    const a = expr(e.a, sc), b = expr(e.b, sc), whole = tree.version <= 5 && e.a.int && e.b.int;
    switch (e.op) {
      case '+': return (fr) => { const x = a(fr), y = b(fr); return typeof x === 'string' || typeof y === 'string' ? `${x ?? ''}${y ?? ''}` : x + y; };
      case '-': return (fr) => a(fr) - b(fr);
      case '*': return (fr) => a(fr) * b(fr);
      case '/': return whole ? (fr) => Math.trunc(a(fr) / b(fr)) : (fr) => { const y = b(fr), x = a(fr); return y === 0 ? NaN : x / y; };
      case '%': return (fr) => a(fr) % b(fr);
      case '<': return (fr) => a(fr) < b(fr);
      case '>': return (fr) => a(fr) > b(fr);
      case '<=': return (fr) => a(fr) <= b(fr);
      case '>=': return (fr) => a(fr) >= b(fr);
      case '==': return (fr) => a(fr) === b(fr);
      case '!=': return (fr) => { const x = a(fr), y = b(fr); return x !== y && !(x !== x || y !== y); }; // eslint-disable-line no-self-compare
      case 'and': return tree.version >= 6 ? (fr) => truthy(a(fr)) && truthy(b(fr)) : (fr) => { const x = truthy(a(fr)), y = truthy(b(fr)); return x && y; };
      default: return tree.version >= 6 ? (fr) => truthy(a(fr)) || truthy(b(fr)) : (fr) => { const x = truthy(a(fr)), y = truthy(b(fr)); return x || y; };
    }
  }
  /** Is the left end of a.b.c a variable of the script (then it's a field or a method), not a built-in group? */
  const own = (e, sc) => { let x = e; while (x.k === 'member') x = x.o; return x.k !== 'id' || !!sc.find(x.name); };
  // Inside request.security(), a variable of the script is worked out again on the bigger candles, as Pine does.
  let zoom = null;
  const again = (nm, sc, line) => {
    const d = decls.get(nm);
    if (!d || d.persist || changed.has(nm)) throw new PineError(`"${nm}" changes as the script runs, so Nova can't move it to another timeframe. Write the calculation inside request.security().`, line);
    return expr(d.e, new Scope(sc.fn, root));
  };
  function security(e, sc) {
    const d = lib['request.security'], get = (k) => e.args.find((a, j) => (a.n ? a.n === k : d.p[j] === k))?.e, body = get('expression');
    if (!body) throw new PineError('request.security() needs something to work out.', e.line);
    const sym = get('symbol') && expr(get('symbol'), sc), tf = get('timeframe') && expr(get('timeframe'), sc), ahead = /lookahead_on|^true$/.test(String(path(get('lookahead') ?? {}) ?? get('lookahead')?.v ?? ''));
    const id = sc.fn.nodes++, near = expr(body, sc), was = zoom, inner = newFn();
    zoom = inner;
    let far; try { far = expr(body, new Scope(inner, sc.fn === top ? sc : root)); } catch (x) { far = () => { throw x; }; } finally { zoom = was; }
    const future = ahead && !(body.k === 'hist' || (body.k === 'list' && body.items.every((x) => x.k === 'hist')));
    return (fr) => {
      const S = (fr.st[id] ||= { at: -1, v: NaN, fr: frame() });
      if (!S.tf) { S.tf = String((tf && tf(fr)) || period); if (sym && !mine(sym(fr))) throw new PineError("Nova can't mix in another symbol yet.", e.line); if (tfSeconds(S.tf) < sec) throw new PineError(`This script asks for ${S.tf} candles, which are smaller than the chart's. Open a smaller timeframe.`, e.line); }
      if (tfSeconds(S.tf) === sec) return near(fr);
      if (future) note('This script looks ahead on the bigger timeframe, so past signals and test results look better than real life.');
      const g = group(S.tf), i = rt.i, k = g.key[i], to = ahead || i === n - 1 || g.key[i + 1] !== k ? k : k - 1;
      while (S.at < to) { S.at++; S.v = on(g, S.at, () => { const v = far(S.fr); remember(inner, S.fr); return v; }); }
      return S.v;
    };
  }
  function value(e, sc) {
    if (e.k === 'member' && own(e, sc)) { const o = expr(e.o, sc), f = e.name; return (fr) => { const v = o(fr); return v?.f ? v.f[f] : NaN; }; }
    const nm = path(e), ref = e.k === 'id' && sc.find(nm);
    if (ref) return zoom && ref.fn === top ? again(nm, sc, e.line) : pick(ref, sc.fn);
    const name = full(nm);
    if (VARS[name]) return VARS[name];
    if (name in CONST) { const v = CONST[name]; return () => v; }
    const [g, ...rest] = nm.split('.');
    if (rest.length && ['line', 'label'].includes(g) && /^style_/.test(rest[0])) return () => rest[0];
    if (rest.length && WORDS.includes(g)) { const w = rest.join('.'); return g === 'dayofweek' ? () => ['', 'sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'].indexOf(w) : () => w; }
    if (VARS[`${name}#`]) return VARS[`${name}#`];
    throw new PineError(lib[name] ? `${nm} is a function: add its brackets.` : `Nova doesn't know "${nm}".`, e.line);
  }
  function past(e, sc) {
    const back = expr(e.n, sc), fn = sc.fn;
    const bad = (k) => { if (k < 0) throw new PineError('Pine can only look back, not into the future.', e.line); };
    if (e.e.k === 'id') {
      const ref = sc.find(e.e.name);
      if (ref && !(zoom && ref.fn === top)) {
        ref.fn.keep.add(ref.slot);
        const f = ref.fn === fn ? (fr) => fr : () => G;
        return (fr) => { const k = back(fr), g = f(fr); if (isNa(k)) return NaN; bad(k); return k === 0 ? g.v[ref.slot] : (g.h[ref.slot]?.[rt.i - k] ?? NaN); };
      }
      const nm = e.e.name;
      if (series[nm]) return (fr) => { const k = back(fr); bad(k); return series[nm][rt.i - k] ?? NaN; };
      if (e.e.name === 'time') return (fr) => { const k = rt.i - back(fr); return k >= 0 ? ms(k) : NaN; };
    }
    const v = expr(e.e, sc), id = fn.nodes++;
    return (fr) => { const h = (fr.st[id] ||= []), k = back(fr); h[rt.i] = v(fr); bad(k); return h[rt.i - k] ?? NaN; };
  }
  function call(e, sc) {
    const fn = sc.fn;
    let nm = path(e.f), self = null;
    const user = e.f.k === 'id' && funcs.get(e.f.name);
    if (user) return invoke(user, e.args, sc, e.line);
    if (e.f.k === 'member' && types.has(path(e.f.o)) && e.f.name === 'new') return build(types.get(path(e.f.o)), path(e.f.o), e.args, sc);
    if (e.f.k === 'member' && own(e.f, sc)) { // x.push(v)
      const m = funcs.get(e.f.name);
      if (m) return invoke(m, [{ n: null, e: e.f.o }, ...e.args], sc, e.line);
      self = expr(e.f.o, sc); nm = e.f.name;
    }
    if (self) {
      const id = fn.nodes++, fs = e.args.map((a) => [a.n, expr(a.e, sc)]);
      return (fr) => {
        const o = self(fr); rt.line = e.line;
        if (nm === 'copy' && o?.f && !lib[`${o.kind}.copy`]) return new Obj(o.kind, { ...o.f });
        const d = lib[`${o instanceof Arr ? 'array' : o?.kind}.${nm}`];
        if (!d) { if (isNa(o)) return NaN; throw new PineError(`Nova doesn't know ".${nm}()".`, e.line); }
        const v = [o]; fs.forEach(([k, f], j) => { v[k ? d.p.indexOf(k) : j + 1] = f(fr); });
        return d.f((fr.st[id] ||= {}), ...v);
      };
    }
    if (full(nm ?? '') === 'request.security') return security(e, sc);
    if (nm === 'iff') return expr({ k: 'cond', c: e.args[0].e, a: e.args[1].e, b: e.args[2].e }, sc);
    const name = full(nm ?? ''), d = lib[name];
    if (!d) throw new PineError(`Nova doesn't know "${nm}()"${/^(request|ticker|matrix|map|polyline|linefill)\b/.test(nm) ? ' yet' : ''}.`, e.line);
    const id = fn.nodes++;
    if ((name === 'input.source' || name === 'input') && e.args.length) { // a price source stays a live series
      const src = e.args.find((a) => a.n === 'defval') ?? e.args[0], k = src.e.k === 'id' && series[src.e.name] && !sc.find(src.e.name) ? src.e.name : null;
      if (k) { const t = e.args.find((a) => a.n === 'title') ?? (e.args[1]?.n ? null : e.args[1]); return (fr) => series[(fr.st[id] ||= [api.input(String(t ? expr(t.e, sc)(fr) : 'Source'), k, { options: BARS })])[0]][rt.i]; }
    }
    const list = [];
    e.args.forEach((a, j) => {
      const slot = a.n ? (d.p ? d.p.indexOf(a.n) : -1) : j;
      if (slot < 0) { if (d.any || ['transp', 'when', 'type', 'defval'].includes(a.n) || a.n) { if (d.any) return; throw new PineError(`${nm}() has no setting called "${a.n}".`, e.line); } }
      list.push([slot, expr(a.e, sc)]);
    });
    const size = list.reduce((m, [k]) => Math.max(m, k + 1), 0);
    const go = (fr) => { const v = new Array(size).fill(undefined); for (const [k, f] of list) v[k] = f(fr); rt.line = e.line; return d.f((fr.st[id] ||= {}), ...v); };
    if (!d.once) return go;
    return (fr) => { const c = (fr.st[id] ||= {}); if (!('once' in c)) c.once = go(fr); return c.once; };
  }
  function build(fields, kind, args, sc) {
    const set = args.map((a, j) => [a.n ?? fields[j]?.name, expr(a.e, sc)]);
    return (fr) => { const f = {}; for (const x of fields) f[x.name] = x.def(fr); for (const [k, g] of set) f[k] = g(fr); return new Obj(kind, f); };
  }
  /** Each place a function is called from gets its own copy of the function's memory. */
  function invoke(uu, args, sc, line) {
    const u = zoom ? (uu.zoomed ||= { ...uu, ready: false, busy: false }) : uu;
    if (!u.ready) {
      if (u.busy) throw new PineError(`${u.name}() calls itself, which Pine doesn't allow.`, line);
      u.busy = true;
      u.fn = newFn();
      const inner = new Scope(u.fn, u.scope);
      u.slots = u.params.map((p) => inner.add(p.name));
      u.defs = u.params.map((p) => p.def && expr(p.def, u.scope));
      u.run = block(u.body, inner); u.ready = true;
    }
    const id = sc.fn.nodes++, given = u.params.map(() => null);
    args.forEach((a, j) => { const k = a.n ? u.params.findIndex((p) => p.name === a.n) : j; if (k < 0 || k >= given.length) throw new PineError(`${u.name}() takes ${given.length} values.`, line); given[k] = expr(a.e, sc); });
    given.forEach((g, k) => { if (!g && !u.defs[k]) throw new PineError(`${u.name}() needs a value for "${u.params[k].name}".`, line); });
    return (fr) => {
      const f = (fr.st[id] ||= frame()), v = given.map((g, k) => (g ? g(fr) : u.defs[k](G)));
      u.slots.forEach((s, k) => { f.v[s] = v[k]; });
      const r = u.run(f);
      remember(u.fn, f);
      return r;
    };
  }
  const remember = (fn, fr) => { for (const s of fn.keep) (fr.h[s] ||= [])[rt.i] = fr.v[s]; };

  // Functions are found first, so a script may use one above the line that writes it.
  const main = tree.body.map((s) => stmt(s, root)).filter(Boolean);
  if (isStrategy) head1?.(G); // strategy() has to be known before the test starts

  const onBar = (i, s = null) => {
    rt.i = i; rt.s = s;
    try { for (const f of main) f(G); } catch (e) { throw e instanceof PineError ? e : new PineError(String(e?.message || e), rt.line); }
    remember(top, G);
    if (s) carryExits();
  };

  const finish = () => {
    const keys = new Map(), solid = (c, d) => (typeof c === 'string' ? c : d);
    for (const o of outs) {
      if (o.k === 'plot' && !o.off) {
        let v = o.v, c = o.c;
        if (o.offset) { const move = (a, z) => Array.from(a, (_, i) => a[i - o.offset] ?? z); v = move(v, NaN); c = move(c, null); }
        if (o.last) v = v.map((q, i) => (i >= n - o.last ? q : NaN));
        const st = o.style || '';
        keys.set(o, api.plot(v, { title: o.title, color: o.many ? c : solid(o.color, '#2962FF'), width: o.w, style: /hist|col|area/.test(st) ? 'histogram' : /step/.test(st) ? 'step' : /circ|cross/.test(st) ? 'dots' : 'line' }));
      } else if (o.k === 'hline') { if (!o.off) api.hline(o.price, { color: o.color }); keys.set(o, Number(o.price)); }
    }
    for (const o of outs) {
      if (o.k === 'fill' && keys.has(o.a) && keys.has(o.b) && o.color) api.fill(keys.get(o.a), keys.get(o.b), { color: o.color });
      if (o.k === 'mark' && !o.off && o.at.length) { const on = new Array(n).fill(false); for (const i of o.at) on[i] = true; api.marker(on, { shape: o.shape, position: o.position, size: o.size, text: o.text, color: solid(o.color, '#2962FF') }); }
    }
    const clip = (i) => Math.max(0, Math.min(n - 1, Math.round(i))), left = { line: cap.line || 50, label: cap.label || 50, box: cap.box || 50, table: 1 };
    let room = 500;
    for (const o of drawn.reverse()) {
      if (o.gone || !room || !(left[o.kind]-- > 0)) continue;
      const f = o.f; room--;
      if (o.kind === 'line' && !isNa(f.y1) && !isNa(f.y2)) {
        let a = where(f.x1, f.xloc), b = where(f.x2, f.xloc), p = f.y1, q = f.y2;
        if (a > b) [a, b, p, q] = [b, a, q, p];
        const m = b === a ? 0 : (q - p) / (b - a), e = f.extend || '';
        const x1 = /left|both/.test(e) ? 0 : clip(a), x2 = /right|both/.test(e) ? n - 1 : clip(b);
        api.draw.line(x1, p + m * (x1 - a), x2, p + m * (x2 - a), { color: solid(f.color, '#2962FF'), width: f.width, style: /dash/.test(f.style) ? 'dashed' : /dot/.test(f.style) ? 'dotted' : 'solid' });
      } else if (o.kind === 'label' && f.text) {
        const i = clip(where(f.x, f.xloc)), plain = /none/.test(f.style || ''), up = f.yloc === 'belowbar' || /_up/.test(f.style || '');
        api.draw.text(i, f.yloc === 'abovebar' ? api.high[i] : f.yloc === 'belowbar' ? api.low[i] : f.y, { text: String(f.text).replace(/\n/g, ' '), color: solid(plain ? f.textcolor : f.color, solid(f.textcolor, '#2962FF')), position: up ? 'below' : 'above', align: 'center' });
      } else if (o.kind === 'box') {
        const a = clip(where(f.left, f.xloc)), b = /right|both/.test(f.extend || '') ? n - 1 : clip(where(f.right, f.xloc)), c = rgb(f.bgcolor ?? '#2962FF');
        if (c) api.draw.box(Math.min(a, b), f.top, Math.max(a, b), f.bottom, { color: `rgb(${c.slice(0, 3).map(Math.round).join(', ')})`, opacity: c[3] * 100, borderWidth: f.border_width ?? 1 });
        if (f.text && c) api.draw.text(Math.min(a, b), Math.max(f.top, f.bottom), { text: String(f.text), color: solid(f.text_color, '#787B86'), position: 'below' });
      } else if (o.kind === 'table' && o.cells?.length) {
        const cols = Math.min(8, Math.max(...o.cells.map((r) => r?.length ?? 0)));
        api.draw.table(Array.from(o.cells.slice(0, 24), (r) => Array.from({ length: cols }, (_, k) => r?.[k] ?? '')), { position: /bottom/.test(f.position) ? (/left/.test(f.position) ? 'bottomLeft' : 'bottomRight') : /left/.test(f.position) ? 'topLeft' : 'topRight' });
      }
    }
  };
  return { onBar, finish, isStrategy, bars: n };
}
