import { it as test } from 'vitest';
import assert from 'node:assert/strict';
import { freeMove, moved } from '../public/js/nova/free-move.js';

/** A price scale of 100 pixels with 10 pixels free above and below, showing 100 to 180. */
function chart() {
  const on = {}, win = { addEventListener: (k, f) => { on[k] = f; }, removeEventListener: (k) => { delete on[k]; } };
  const c = { auto: true, range: { from: 100, to: 180 }, on };
  const per = () => (c.range.to - c.range.from) / 80;
  const scale = { options: () => ({ autoScale: c.auto }), getVisibleRange: () => c.range, setAutoScale: (a) => { c.auto = a; } };
  const series = { coordinateToPrice: (y) => c.range.to - (y - 10) * per(), priceToCoordinate: (p) => 10 + (c.range.to - p) / per() };
  c.press = () => freeMove({ clientX: 0, clientY: 50 }, { scale: () => scale, series: () => series, set: (r) => { c.range = r; }, y: 50, height: 100, win });
  c.to = (x, y) => on.pointermove?.({ clientX: x, clientY: y });
  return c;
}

test('a drag down moves the prices with the hand, pixel for pixel', () => {
  const c = chart(); c.press(); c.to(0, 56); c.to(0, 60); c.to(0, 80);
  assert.equal(c.auto, false);
  assert.ok(Math.abs(c.range.from - 130) < 1e-9 && Math.abs(c.range.to - 210) < 1e-9); // 30 pixels of 1 each
  c.on.pointerup(); assert.deepEqual(Object.keys(c.on), []);
});
test('a sideways drag keeps the prices fitted', () => {
  const c = chart(); c.press(); c.to(10, 51); c.to(90, 56); c.to(200, 45);
  assert.equal(c.auto, true); assert.deepEqual(c.range, { from: 100, to: 180 });
});
test('a log scale moves by a factor', () => {
  const r = moved({ from: 10, to: 1000 }, 0.5, true);
  assert.ok(Math.abs(r.from - 100) < 1e-9 && Math.abs(r.to - 10000) < 1e-6);
});
