// Nova's own additions: earnings/dividend marks, company logos, and the data behind them.
import assert from 'node:assert/strict';
import { expect, it as test } from 'vitest';
import { shapeEvents, performance, limiter } from '../lib/nova-data.mjs';
globalThis.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };
const { placeEvents, tipHtml } = await import('../public/js/nova/events.js');
const { logoKey, lookOf } = await import('../public/js/nova/logos.js');
const D = 86400, day0 = 1735689600;

test('events land on the bar that holds them', () => {
  const days = [0, 1, 2, 5, 6].map((d) => day0 + d * D); // a weekend between bars 2 and 3
  const at = (d) => ({ day: day0 + d * D, t: day0 + d * D + 1000 });
  assert.deepEqual(placeEvents([at(1), at(3), at(6)], days, 5, true).map(([i]) => i), [1, 2, 4]);
  assert.deepEqual(placeEvents([at(-4), at(9)], days, 5, true), [], 'before the first bar and after the last one');
  assert.deepEqual(placeEvents([at(7)], [...days, day0 + 7 * D], 5, true).map(([i]) => i), [5], 'an empty future bar can hold one');
  assert.deepEqual(placeEvents([at(1)], [], 0, true), []);
});
test('weekly bars hold the whole week', () => {
  const weeks = [0, 7, 14, 21].map((d) => day0 + d * D);
  assert.deepEqual(placeEvents([{ day: day0 + 10 * D, t: 0 }, { day: day0 + 25 * D, t: 0 }], weeks, 4, true).map(([i]) => i), [1, 3]);
});
test('earnings are read once per day, with the surprise', () => {
  const r = shapeEvents([{ startdatetime: '2025-01-30T21:30:00Z', startdatetimetype: 'AMC', epsestimate: 2, epsactual: 2.5 }, { startdatetime: '2025-01-30T21:00:00Z', epsestimate: 9 }, { startdatetime: 'bad' }], { dividends: { a: { amount: 0.25, date: day0 } }, splits: { b: { date: day0, splitRatio: '4:1' } } });
  assert.equal(r.earnings.length, 1); assert.equal(r.earnings[0].surprise, 25);
  assert.equal(r.dividends[0].amount, 0.25); assert.equal(r.splits[0].ratio, '4:1');
  assert.deepEqual(shapeEvents(null, null), { earnings: [], dividends: [], splits: [] });
});
test('the card escapes text from outside', () => assert.ok(!tipHtml({ kind: 'splits', day: day0, ratio: '<img>' }).includes('<img>')));
test('logo names', () => {
  assert.equal(logoKey('YAHOO', 'RELIANCE.NS'), 'RELIANCE.NS'); assert.equal(logoKey('YAHOO', 'BTC-USD'), 'BTCUSD');
  assert.equal(logoKey('YAHOO', '^NSEI'), null); assert.equal(logoKey('YAHOO', 'EURUSD=X'), null);
  assert.equal(logoKey('BINANCE', 'BTCUSDT'), 'BTCUSD');
});
test('a white shape gets a dark tile, a filled square none', () => {
  const px = (rgba, clear) => { const a = new Uint8ClampedArray(8 * 8 * 4); for (let i = 0; i < 64; i++) { const x = i % 8, y = i >> 3; if (clear && (x < 2 || y < 2 || x > 5 || y > 5)) continue; a.set(rgba, i * 4); } return a; };
  assert.equal(lookOf(px([255, 255, 255, 255], true), 8), 'dark'); assert.equal(lookOf(px([20, 20, 20, 255], true), 8), 'light'); assert.equal(lookOf(px([255, 0, 0, 255]), 8), 'full');
});
test('performance and the download limit', async () => {
  const now = day0 + 400 * D, t = Array.from({ length: 400 }, (_, i) => day0 + i * D);
  assert.equal(performance(t, t.map((_, i) => 100 + i), now).at(-1).id, '1Y');
  assert.deepEqual(performance([], [], now), []);
  let busy = 0, most = 0; const run = limiter(2);
  await Promise.all(Array.from({ length: 6 }, () => run(async () => { most = Math.max(most, ++busy); await new Promise((r) => setTimeout(r, 2)); busy--; })));
  assert.equal(most, 2);
});

test('the listening bar fills from the left and then moves along', async () => {
  const { wave, clock } = await import('../public/js/nova/listen.js');
  expect(wave([0.5, 2], 4)).toEqual([[0.5, true], [1, true], [0.12, false], [0.12, false]]);
  expect(wave([0.2, 0.3, 0.4], 2)).toEqual([[0.3, true], [0.4, true]]); expect(clock(64900)).toBe('1:04');
});
test('the strategy builder reads the answer of an AI and says rules in plain words', async () => {
  const { parseReply, inWords, PRESETS } = await import('../public/js/nova/builder.js');
  const code = '//@version=6\nstrategy("Dip", overlay = true)\nplot(close)';
  const a = parseReply('```json\n{"name":"Dip","say":"Done.","buy":["RSI under 30",5],"sell":"x"}\n```\n```pine\n' + code + '\n```');
  expect(a).toMatchObject({ name: 'Dip', say: 'Done.', buy: ['RSI under 30'], sell: [], code });
  expect(parseReply('```pine\n' + code).name).toBe('Dip'); // cut short, no facts
  expect(parseReply('What should make you buy?')).toMatchObject({ code: null, say: 'What should make you buy?' });
  expect(parseReply('```js\nalert(1)\n```').code).toBeNull();
  for (const p of PRESETS) { const w = inWords(p); expect(w.buy.length && w.sell.length).toBeTruthy(); expect(JSON.stringify(w)).not.toMatch(/undefined|null/); }
});
test('trades are sorted into steps that never mix wins and losses', async () => {
  const { spread, performanceHtml, tradesHtml } = await import('../public/js/nova/report.js');
  const v = [-4.2, -0.1, 0, 0.1, 3, 9.9], b = spread(v.map((pnlPct) => ({ pnlPct })));
  expect(b.reduce((n, x) => n + x.n, 0)).toBe(6); expect(b.filter((x) => x.win).reduce((n, x) => n + x.n, 0)).toBe(3);
  for (const x of b) expect(x.from < 0 && x.to > 1e-9).toBe(false);
  expect(spread([])).toEqual([]); expect(spread([{ pnlPct: 0 }]).reduce((n, x) => n + x.n, 0)).toBe(1);
  const { runBacktest } = await import('../public/js/backtest.js'), f = { money: String, pct: String, num: String, cls: () => '' };
  expect(typeof runBacktest).toBe('function');
  const none = { trades: 0, wins: 0, losses: 0 }, r = { trades: [], openTrades: [], summary: { ...none, long: none, short: none } };
  expect(tradesHtml(r, f)).toMatch(/No trade has closed/); expect(performanceHtml(r, f)).toMatch(/nothing to compare/);
});
