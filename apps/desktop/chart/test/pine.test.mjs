import { beforeAll, expect, test } from 'vitest';

let reply;
beforeAll(async () => { globalThis.self = { postMessage: (r) => { reply = r; } }; await import('../public/js/script-worker.js'); });

/** 400 candles on a smooth wave, so averages cross several times. */
const N = 400;
const close = Array.from({ length: N }, (_, i) => 100 + 10 * Math.sin(i / 12) + i * 0.02);
const data = { time: close.map((_, i) => 1700006400 + i * 86400), open: close.map((c, i) => (i ? close[i - 1] : c)), high: close.map((c, i) => Math.max(c, i ? close[i - 1] : c) + 0.5), low: close.map((c, i) => Math.min(c, i ? close[i - 1] : c) - 0.5), close, volume: close.map((_, i) => 1000 + (i % 7) * 100) };
const run = (code, inputs = {}, ctx = {}) => { self.onmessage({ data: { id: 1, code, data, inputs, ctx: { tfSec: 86400, symbol: 'YAHOO:AAPL', ...ctx } } }); return reply; };
const ok = (code, ...r) => { const x = run(code, ...r); expect(x.error).toBeUndefined(); return x.result; };
const js = (body) => ok(`indicator('x');\n${body}`).plots.map((p) => Array.from(p.values));
const pine = (body, ...r) => ok(`//@version=5\nindicator("x")\n${body}`, ...r).plots.map((p) => Array.from(p.values));
const near = (a, b, from = 60) => a.forEach((v, i) => { if (i >= from) expect(v).toBeCloseTo(b[i], 6); });

test('averages and indicators match the chart library', () => {
  const [sma, wma, rsi, atr, hi, sd] = pine('plot(ta.sma(close, 20))\nplot(ta.wma(close, 20))\nplot(ta.rsi(close, 14))\nplot(ta.atr(14))\nplot(ta.highest(high, 10))\nplot(ta.stdev(close, 20))');
  const lib = js('plot(ta.sma(close, 20)); plot(ta.wma(close, 20)); plot(ta.rsi(close, 14)); plot(ta.atr(14)); plot(ta.highest(high, 10)); plot(ta.stdev(close, 20));');
  near(sma, lib[0]); near(wma, lib[1]); near(rsi, lib[2], 390); near(atr, lib[3], 390); near(hi, lib[4]); near(sd, lib[5]);
  expect(sma[18]).toBeNaN(); expect(sma[19]).toBeCloseTo(close.slice(0, 20).reduce((a, b) => a + b) / 20, 9);
});

test('var keeps its value, := changes it, [1] looks back', () => {
  const [count, prev, chg] = pine('var int c = 0\nc := c + 1\nplot(c)\nplot(c[1])\nx = close - close[1]\nplot(x)');
  expect(count[9]).toBe(10); expect(prev[0]).toBeNaN(); expect(prev[9]).toBe(9); expect(chg[5]).toBeCloseTo(close[5] - close[4], 9);
});

test('functions keep separate memory for each place they are called', () => {
  const [a, b] = pine('f(src, len) =>\n    float s = 0\n    for i = 0 to len - 1\n        s += src[i]\n    s / len\ncount(on) =>\n    var n = 0\n    if on\n        n += 1\n    n\nplot(f(close, 5))\nplot(count(close > open) + count(close <= open))');
  expect(a[50]).toBeCloseTo(close.slice(46, 51).reduce((x, y) => x + y) / 5, 9); expect(b[99]).toBe(100);
});

test('switch, while, tuples, arrays, methods and types', () => {
  const [m, w, s, t, u] = pine(`[mid, up, dn] = ta.bb(close, 20, 2)
plot(up - dn)
int k = 0
while k < 5
    k += 1
    if k == 3
        break
plot(k)
string kind = "b"
v = switch kind
    "a" => 1
    "b" => 2
    => 3
plot(v)
var a = array.new<float>()
a.push(close)
if a.size() > 3
    a.shift()
plot(a.sum())
type Zone
    float top
    int from = 7
var z = Zone.new(5.0)
z.top := z.top + 1
plot(z.top + z.from)`);
  expect(m[50]).toBeGreaterThan(0); expect(w[0]).toBe(3); expect(s[0]).toBe(2); expect(t[10]).toBeCloseTo(close[8] + close[9] + close[10], 9); expect(u[2]).toBe(15);
});

test('settings reach the script and can be changed', () => {
  const src = '//@version=6\nindicator("My line", overlay = true)\nlen = input.int(20, "Length", minval = 1)\nsrc = input.source(close, "Source")\nshow = input.bool(true, "Show")\nplot(show ? ta.sma(src, len) : na, "Avg", color = color.new(color.red, 40), linewidth = 2)';
  const r = ok(src);
  expect(r.meta).toMatchObject({ name: 'My line', overlay: true }); expect(r.inputs.map((i) => [i.title, i.def, i.type])).toEqual([['Length', 20, 'number'], ['Source', 'close', 'select'], ['Show', true, 'bool']]);
  expect(r.plots[0]).toMatchObject({ title: 'Avg', width: 2, color: 'rgba(242, 54, 69, 0.6)' });
  expect(ok(src, { in0: 5, in1: 'high' }).plots[0].values[4]).toBeCloseTo(data.high.slice(0, 5).reduce((a, b) => a + b) / 5, 9);
});

test('shapes, levels, fills, lines, boxes and labels are drawn', () => {
  const r = ok(`//@version=5
indicator("draw", overlay=true)
a = plot(ta.ema(close, 9), color=color.green)
b = plot(ta.ema(close, 21))
fill(a, b, color=color.new(color.blue, 80))
hline(100, "mid")
plotshape(ta.crossover(ta.ema(close, 9), ta.ema(close, 21)), style=shape.triangleup, location=location.belowbar, color=color.green, text="Buy")
if barstate.islast
    line.new(bar_index - 20, low, bar_index, high, color=color.red, style=line.style_dashed)
    box.new(bar_index - 30, high, bar_index, low, bgcolor=color.new(color.orange, 70))
    label.new(bar_index, high, "Top " + str.tostring(high, "#.##"), style=label.style_label_down)`);
  expect(r.fills).toHaveLength(1); expect(r.hlines[0].price).toBe(100); expect(r.markers.length).toBeGreaterThan(2); expect(r.markers[0]).toMatchObject({ shape: 'arrowUp', position: 'belowBar', text: 'Buy' });
  expect(r.drawings.map((d) => d.type).sort()).toEqual(['box', 'line', 'text']); expect(r.drawings.find((d) => d.type === 'box').opacity).toBeCloseTo(30);
});

test('a strategy gives the same result as the same rules in JavaScript', () => {
  const p = ok(`//@version=5
strategy("cross", overlay=true, initial_capital=10000, default_qty_type=strategy.percent_of_equity, default_qty_value=100, commission_type=strategy.commission.percent, commission_value=0.1)
fast = ta.sma(close, 5)
slow = ta.sma(close, 20)
if ta.crossover(fast, slow)
    strategy.entry("Long", strategy.long)
if ta.crossunder(fast, slow)
    strategy.close("Long")
plot(strategy.position_size)`);
  const j = ok(`strategy('cross', { capital: 10000, size: { percent: 100 }, commission: 0.1 });
const f = ta.sma(close, 5), s = ta.sma(close, 20);
strategy.entry('Long', 'long', ta.crossover(f, s)); strategy.close('Long', ta.crossunder(f, s));`);
  expect(p.strategy.trades.length).toBeGreaterThan(2); expect(p.strategy.summary.netProfit).toBeCloseTo(j.strategy.summary.netProfit, 6); expect(p.strategy.trades.length).toBe(j.strategy.trades.length);
});

test('stops, targets and waiting entries fill at their price', () => {
  const r = ok(`//@version=5
strategy("exit", initial_capital=10000)
if bar_index == 50
    strategy.entry("L", strategy.long, qty=1)
    strategy.exit("X", "L", stop=close - 1, limit=close + 1)
if bar_index == 100
    strategy.entry("B", strategy.long, qty=1, stop=high + 0.2)
if bar_index == 300
    strategy.close_all()`);
  const [a, b] = r.strategy.trades;
  expect(Math.min(Math.abs(a.exitPrice - close[50] - 1), Math.abs(a.exitPrice - close[50] + 1), Math.abs(a.exitPrice - data.open[a.exitIndex]))).toBeCloseTo(0, 6);
  expect(b.entryPrice).toBeGreaterThanOrEqual(data.high[100] + 0.2 - 1e-9); expect(b.entryIndex).toBeGreaterThan(100);
});

test('older Pine still runs', () => {
  const r = ok('//@version=4\nstudy("Old", overlay=true)\nlen = input(14, title="Length", type=input.integer, minval=1)\nplot(sma(close, len), color=color.blue)\nplotshape(crossover(close, sma(close, len)), style=shape.arrowup)');
  expect(r.inputs[0]).toMatchObject({ title: 'Length', def: 14 }); expect(r.plots[0].values[13]).not.toBeNaN();
});

test('mistakes say what is wrong and on which line', () => {
  expect(run('//@version=5\nindicator("x")\nplot(ta.nope(close))')).toMatchObject({ ok: false, line: 3, error: 'Nova doesn\'t know "ta.nope()".' });
  expect(run('//@version=5\nindicator("x")\n\nplot(foo)')).toMatchObject({ ok: false, line: 4 });
  expect(run('//@version=5\nindicator("x")\nx = 1\ny := 2')).toMatchObject({ ok: false, line: 4 });
  expect(run('//@version=5\nindicator("x")\nplot((close)')).toMatchObject({ ok: false, error: 'A bracket is never closed.' });
  expect(run('//@version=5\nindicator("x")\nplot(request.security(syminfo.tickerid, "60", close))').error).toMatch(/timeframe/);
});

test('long lines, comments and multi-line calls are read', () => {
  const [a] = pine('// note\nlongCondition = close > open and // why\n     high > low\n  or close > 0\nplot(\n  longCondition ? 1 : 0, // yes\n  title = "a, b"\n )');
  expect(a[3]).toBe(1);
});

test('a bigger timeframe is built from the chart, without looking ahead', () => {
  const src = (x) => `//@version=5\nindicator("w")\nlen = 3\navg = ta.sma(close, len)\nplot(request.security(syminfo.tickerid, "W", ${x}))`;
  const c = Array.from(ok(src('close')).plots[0].values), week = data.time.map((t) => Math.floor((Math.floor(t / 86400) + 3) / 7));
  for (let i = 20; i < 100; i++) { let last = i; if (week[i + 1] === week[i]) { while (week[last] === week[i]) last--; } expect(c[i]).toBeCloseTo(close[last], 9); }
  const a = Array.from(ok(src('avg')).plots[0].values), ends = close.filter((_, i) => i <= 90 && week[i + 1] !== week[i]).slice(-3), end = close.findIndex((_, i) => i > 83 && i <= 90 && week[i + 1] !== week[i]);
  expect(a[end]).toBeCloseTo(ends.reduce((x, y) => x + y) / 3, 9);
  expect(ok(src('close').replace('close))', 'close, lookahead=barmerge.lookahead_on))')).logs.join()).toMatch(/looks ahead/);
});

test('part exits and fixed fees', () => {
  const r = ok(`//@version=5
strategy("part", initial_capital=10000, commission_type=strategy.commission.cash_per_order, commission_value=1)
if bar_index == 110
    strategy.entry("L", strategy.long, qty=10)
    strategy.exit("A", "L", qty_percent=50, limit=close + 1)
    strategy.exit("B", "L", limit=close + 3)
plot(strategy.closedtrades > 0 ? strategy.closedtrades.profit(0) : na)`);
  expect(r.strategy.trades.map((t) => [Math.round(t.qty * 1000) / 1000, t.reason])).toEqual([[5, 'Take profit'], [5, 'Take profit']]);
  expect(r.strategy.trades[1].exitPrice).toBeGreaterThan(r.strategy.trades[0].exitPrice); expect(r.strategy.summary.commissionPaid).toBeCloseTo(3, 6);
});
