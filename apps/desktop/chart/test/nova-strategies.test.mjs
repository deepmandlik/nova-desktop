import { test } from 'vitest';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { combine } from '../public/js/nova/portfolio.js';
import { LIBRARY, libraryScript, named, scriptIdOf } from '../public/js/nova/library.js';
import { compile } from './pine-run.mjs';

const DAY = 86400, T0 = Date.UTC(2015, 0, 5) / 1000;
/** Weekday candles from a seeded walk with trend, swings and volume. */
export function walk(seed, n = 1600, drift = 0.0009) {
  let s = seed, c = 100, t = T0; const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; }, out = [];
  while (out.length < n) {
    if (![0, 6].includes(new Date(t * 1000).getUTCDay())) { const o = c * (1 + (r() - 0.5) * 0.006); c = o * (1 + (r() - 0.5) * 0.04 + drift + Math.sin(out.length / 70) * 0.001); out.push({ time: t, open: o, high: Math.max(o, c) * (1 + r() * 0.01), low: Math.min(o, c) * (1 - r() * 0.01), close: c, volume: 1e6 * (0.5 + r() * r() * 4) }); }
    t += DAY;
  }
  return out;
}
const reports = (bars) => { const out = []; for (let i = 60; i < bars.length; i += 63) out.push({ t: bars[i].time + 72000, day: bars[i].time, est: 1, act: i % 2 ? 1.2 : 0.9, when: i % 3 ? 'after the market closes' : 'before the market opens' }); return out; };

test('every ready strategy runs and trades', () => {
  const bars = walk(7);
  for (const s of LIBRARY) {
    const r = compile(s.code, bars, { symbol: 'YAHOO:TEST', events: { earnings: reports(bars) } }).strategy;
    assert.ok(r, `${s.id} is a strategy`);
    assert.ok(r.trades.length + r.openTrades.length > 0, `${s.id} trades`);
    assert.ok(Number.isFinite(r.summary.finalEquity), s.id);
    assert.ok(s.steps.length && s.good && s.bad && s.short, `${s.id} is explained`);
  }
  assert.equal(new Set(LIBRARY.map((s) => s.id)).size, LIBRARY.length);
});

test('a report is used only once it is known', () => {
  const bars = walk(3, 30), d = (i) => bars[i].time;
  const run = (e) => compile('//@version=6\nindicator("x")\nplot(request.earnings(syminfo.tickerid, earnings.actual, barmerge.gaps_on), "a")\nplot(request.earnings(syminfo.tickerid, earnings.estimate), "b")', bars, { symbol: 'YAHOO:TEST', events: { earnings: [e] } }).plots.map((p) => [...p.values]);
  const seen = (e) => run(e)[0].findIndex(Number.isFinite);
  assert.equal(seen({ t: d(5) + 30000, day: d(5), act: 2, est: 1, when: 'before the market opens' }), 5);
  assert.equal(seen({ t: d(5) + 75000, day: d(5), act: 2, est: 1, when: 'after the market closes' }), 6);
  assert.equal(seen({ t: d(5), day: d(5), act: 2, est: 1, when: null }), 6);
  const fri = bars.findIndex((b) => new Date(b.time * 1000).getUTCDay() === 5);
  assert.equal(seen({ t: d(fri) + 75000, day: d(fri), act: 2, est: 1, when: 'after the market closes' }), fri + 1);
  assert.equal(seen({ t: d(29) + 75000, day: d(29), act: 2, est: 1, when: 'after the market closes' }), -1, 'not before the next candle exists');
  const b = run({ t: d(5), day: d(5), act: 2, est: 1.5, when: 'before the market opens' })[1];
  assert.ok(Number.isNaN(b[4]) && b[5] === 1.5 && b[20] === 1.5, 'without gaps the last one stays');
});

const flat = (prices) => prices.map((c, i) => ({ time: T0 + i * DAY, open: c, high: c, low: c, close: c, volume: 1 }));
const one = (symbol, bars, trades, openTrades = []) => ({ symbol, name: symbol, bars, report: { props: { initialCapital: 1000 }, equity: new Float64Array(bars.length).fill(1000), trades, openTrades } });
const tr = (entryIndex, exitIndex, entryPrice, exitPrice, side = 'long') => ({ id: 'Buy', side, qty: 1000 / entryPrice, entryIndex, exitIndex, entryPrice, exitPrice, runup: 0, drawdown: 0, reason: 'Close' });

test('one stock with one place gives the same result as on its own', () => {
  const bars = walk(11), r = compile(LIBRARY.find((s) => s.id === 'yearhigh').code, bars, { symbol: 'X' }).strategy;
  const p = combine([{ symbol: 'X', name: 'X', bars, report: r }], { capital: 10000, fee: 0.1 });
  assert.equal(p.trades.length, r.trades.length);
  assert.ok(Math.abs(p.summary.finalEquity / r.summary.finalEquity - 1) < 0.002, `${p.summary.finalEquity} against ${r.summary.finalEquity}`);
  assert.ok(Math.abs(p.summary.buyHoldPct - r.summary.buyHoldPct) < 1e-6);
});

test('stocks share the money, the places and the clock', () => {
  const up = flat([10, 10, 10, 20, 20]), dn = flat([10, 10, 10, 5, 5]);
  const both = combine([one('A', up, [tr(1, 3, 10, 20)]), one('B', dn, [tr(1, 3, 10, 5)])], { capital: 1000 });
  assert.equal(both.summary.finalEquity, 1250); // 500 doubled, 500 halved
  assert.deepEqual(both.each.map((e) => [e.symbol, e.pnl]), [['A', 500], ['B', -250]]);
  assert.equal(both.summary.buyHoldPct, 25);
  const single = combine([one('A', up, [tr(1, 3, 10, 20)]), one('B', dn, [tr(1, 3, 10, 5)])], { capital: 1000, most: 1 });
  assert.equal(single.trades.length, 1); assert.equal(single.skipped, 1);
  const short = combine([one('B', dn, [tr(1, 3, 10, 5, 'short')])], { capital: 1000 });
  assert.equal(short.summary.finalEquity, 1500);
  const open = combine([one('A', up, [], [{ ...tr(1, undefined, 10, 0), exitIndex: undefined }])], { capital: 1000 });
  assert.equal(open.summary.openPnl, 1000); assert.equal(open.openTrades.length, 1);
  const later = combine([one('A', up, [tr(1, 3, 10, 20)])], { capital: 1000, from: T0 + 2 * DAY });
  assert.equal(later.trades.length, 0, 'a trade from before the period does not count');
});

test('money is never spent twice', () => {
  const list = [1, 2, 3, 4, 5].map((k) => { const bars = walk(k * 31); return { symbol: `S${k}`, name: `S${k}`, bars, report: compile(LIBRARY.find((s) => s.id === 'cross').code, bars, { symbol: 'X' }).strategy }; });
  for (const most of [1, 2, 5]) {
    const p = combine(list, { capital: 10000, most, fee: 0.1 }), n = new Array(p.times.length).fill(0);
    for (const t of p.trades) for (let i = t.entryIndex; i < t.exitIndex; i++) n[i]++;
    assert.ok(Math.max(...n) <= most, `${most} places`);
    const sum = p.trades.reduce((a, t) => a + t.pnl, 0) + p.summary.openPnl;
    assert.ok(Math.abs(10000 + sum - p.summary.finalEquity) < 1e-6, 'profit adds up');
    assert.ok(p.money <= 100.0001 && p.years.length >= 6 && p.alike > -1 && p.alike < 1);
  }
});

test('strategies are found by name', () => {
  assert.equal(named('test earnings drift on Google and Nvidia').id, 'nova:drift');
  assert.equal(named('show the 20 day breakout').id, 'nova:breakout');
  assert.equal(named('what is this chart doing'), null);
  assert.equal(named('run My Idea', [{ id: 'x1', name: 'My idea' }]).id, 'x1');
  assert.equal(libraryScript(scriptIdOf(LIBRARY[0])).name, LIBRARY[0].name);
  assert.equal(libraryScript('abc'), null);
});
