import assert from 'node:assert/strict';
import { test } from 'vitest';
import { habits, sketchSvg, SKETCH, tradeSvg } from '../public/js/nova/how.js';
import { LIBRARY, sameAs } from '../public/js/nova/library.js';

test('every ready strategy has a reason, a drawing and a pin for each step', () => {
  for (const s of LIBRARY) {
    assert.ok(s.why?.length > 40, s.id); const k = SKETCH[s.id]; assert.ok(k, s.id);
    assert.deepEqual(k.pins.map((p) => p[0]), s.steps.map((_, i) => i + 1), s.id);
    for (let i = 1; i < k.p.length; i++) assert.ok(k.p[i][0] > k.p[i - 1][0], `${s.id} runs left to right`);
    assert.ok(k.from < k.to); assert.ok(!/NaN|undefined/.test(sketchSvg(s.id, s.name)), s.id);
  }
});
test('a renamed copy is recognised, a changed one is not', () => {
  const c = LIBRARY.find((s) => s.id === 'cross'); assert.equal(sameAs(c.code.replace('Average cross', 'My own'))?.id, 'cross'); assert.equal(sameAs(`${c.code}\nplot(close)`)?.id, 'cross'); assert.equal(sameAs(c.code.replace('50', '60')), null);
});
test('habits come from finished trades', () => {
  const D = 86400, times = Array.from({ length: 731 }, (_, i) => i * D), t = (a, b, p) => ({ entryIndex: a, exitIndex: b, pnl: p, pnlPct: p });
  const h = habits([t(0, 10, 5), t(100, 120, -2), t(300, 330, 7), t(500, 520, 3)], times);
  assert.deepEqual([h.often, h.holds, h.right, h.win, h.loss], ['2 times a year', '20 days', 75, 5, -2]); assert.equal(habits([], times), null);
  const bars = times.map((time, i) => ({ time, close: 100 + Math.sin(i / 9) })); assert.ok(!/NaN/.test(tradeSvg(bars, 100, 120, 'x', false)));
});
