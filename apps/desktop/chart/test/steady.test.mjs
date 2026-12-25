import { it as test } from 'vitest';
import assert from 'node:assert/strict';
import { Glide, fixedRange, spanOf } from '../public/js/nova/steady.js';
import { ASSET_FILTERS, filterRows } from '../public/js/search-filter.js';

function clock() {
  let t = 1000; const frames = [];
  return { g: (redraw, still = false) => new Glide(redraw, () => t, (f) => frames.push(f), () => still), go: (ms) => { t += ms; }, frame() { frames.splice(0).forEach((f) => f()); }, frames };
}

test('the range glides after a zoom and ends exactly where it should', () => {
  const c = clock(); let seen; const g = c.g(() => { seen = g.to(0, 200); });
  g.to(0, 100); g.moved(); c.go(16);
  const first = g.to(0, 200);
  assert.ok(first.maxValue > 100 && first.maxValue < 150);
  let last = first.maxValue;
  for (let i = 0; i < 60 && c.frames.length; i++) { c.go(16); c.frame(); assert.ok(seen.maxValue >= last); last = seen.maxValue; }
  assert.equal(last, 200); assert.equal(c.frames.length, 0);
});
test('a new symbol, a live price and reduced motion apply at once', () => {
  const c = clock(), g = c.g(() => {});
  g.to(0, 100); g.moved(); c.go(16); g.reset();
  assert.equal(g.to(5, 900).maxValue, 900);
  c.go(5000); assert.equal(g.to(5, 950).maxValue, 950);
  const s = c.g(() => {}, true); s.to(0, 1); s.moved(); assert.equal(s.to(0, 9).maxValue, 9);
});
test('RSI has a fixed scale, MACD does not', () => {
  assert.deepEqual(fixedRange([70, 30], [[NaN, 20, 85]]), [0, 100]);
  assert.deepEqual(fixedRange([-20, -80], [[-99, -1]]), [-100, 0]);
  assert.equal(fixedRange([0], [[-3, 4]]), null);
  assert.equal(fixedRange([70, 30], [[20, 140]]), null);
});
test('values are read from the right candles after older ones were added in front', () => {
  assert.deepEqual(spanOf([[1, 2, 3, 4]], 2, 3), { min: 3, max: 4 });
  assert.deepEqual(spanOf([[1, 2, 3, 4]], 12, 13, 10), { min: 3, max: 4 });
  assert.equal(spanOf([[NaN]], 0, 5), null);
});
test('funds have their own filter in symbol search', () => {
  assert.ok(ASSET_FILTERS.includes('funds'));
  const rows = [{ full: 'YAHOO:SPY', category: 'funds' }, { full: 'YAHOO:AAPL', category: 'stocks' }];
  assert.deepEqual(filterRows(rows, { asset: 'funds' }).map((r) => r.full), ['YAHOO:SPY']);
});
