// The drawing tools added for the TradingView toolbar: every one can be placed, drawn, grabbed and saved.
import assert from 'node:assert/strict';
import { it as test } from 'vitest';
globalThis.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };
const { SHAPES, ACTIONS, GROUPS, distanceTo, marksOf, paintMarks, pointKeys, regression, ratio } = await import('../public/js/nova/shapes.js');
const { DrawingLayer, TOOLS } = await import('../public/js/drawings.js');

const bars = Array.from({ length: 200 }, (_, i) => ({ time: 1_700_000_000 + i * 3600, open: 100 + i / 10, high: 102 + i / 10, low: 98 + i / 10, close: 101 + i / 10, volume: 1000 + i }));
const ctx = new Proxy({ calls: 0 }, { get: (o, k) => (k === 'measureText' ? (s) => ({ width: s.length * 6 }) : k in o ? o[k] : () => { o.calls++; }), set: (o, k, v) => { o[k] = v; return true; } });
function layer() {
  const l = new DrawingLayer({ formatPrice: (v) => v.toFixed(2) });
  const series = { priceToCoordinate: (p) => 400 - (p - 90) * 8, coordinateToPrice: (y) => 90 + (400 - y) / 8 };
  l.attached({ chart: { timeScale: () => ({ width: () => 1000, logicalToCoordinate: (i) => i * 5, coordinateToLogical: (x) => Math.round(x / 5), getVisibleLogicalRange: () => ({ from: 0, to: 200 }) }) }, series, requestUpdate() {} });
  l.key = 'TEST';
  l.setBars(bars);
  return l;
}
const clicks = [[300, 250], [400, 200], [500, 280], [600, 180], [700, 260], [760, 220], [840, 300]];

test('every tool in the toolbar exists, once, with an icon', () => {
  const ids = GROUPS.flatMap((g) => g.tools);
  assert.equal(new Set(ids).size, ids.length);
  for (const id of ids) assert.ok(TOOLS[id]?.label, id);
  for (const id of Object.keys(SHAPES)) assert.ok(ids.includes(id), `${id} is not in the toolbar`);
  for (const [id, s] of Object.entries({ ...SHAPES, ...ACTIONS })) assert.match(s.icon, /^<svg/, id);
});

for (const [id, spec] of Object.entries(SHAPES)) {
  test(`${id}: place, draw, grab, move, undo`, () => {
    const l = layer();
    l.setTool(id);
    const n = spec.points === Infinity ? 4 : spec.points;
    for (let i = 0; i < n; i++) {
      l.handleMove({ point: { x: clicks[i][0], y: clicks[i][1] } });
      if (l.pending) paintMarks(ctx, l._marks(l.pending), '#000'); // half-placed must draw too
      l.handleClick({ point: { x: clicks[i][0], y: clicks[i][1] } });
    }
    if (spec.points === Infinity) l.handleClick({ point: { x: clicks[n - 1][0], y: clicks[n - 1][1] } });
    assert.equal(l.items.length, 1, 'placed');
    assert.equal(l.tool, 'cursor');
    const d = l.items[0];
    if (spec.points !== 1) assert.equal(pointKeys(d).length, n);
    assert.equal(l._handles(d).length, n);
    const marks = l._marks(d);
    assert.ok(marks.length > 0);
    ctx.calls = 0;
    paintMarks(ctx, marks, '#000');
    assert.ok(ctx.calls > 3);
    const line = marks.find((m) => m.kind === 'line' && (m.width || m.fill));
    const [x, y] = line.pts[0];
    assert.ok(distanceTo(marks, x, y) < 2, 'can be grabbed where it is drawn');
    assert.deepEqual(Object.keys(JSON.parse(JSON.stringify(d))).filter((k) => k.startsWith('_')), []);
    const before = d.p1.price;
    l.select(null);
    assert.ok(l.beginDrag(x, y), 'drag starts');
    l.dragMove(x + 50, y - 40);
    l.endDrag();
    assert.notEqual(l.items[0].p1.price, before);
    assert.ok(l.undo());
    assert.ok(Math.abs(l.items[0].p1.price - before) < 1e-9);
  });
}

test('locked drawings stay, stay-in-drawing keeps the tool, the ruler leaves nothing', () => {
  const l = layer();
  l.stay = true;
  l.setTool('crossLine');
  l.handleClick({ point: { x: 300, y: 200 } });
  assert.equal(l.tool, 'crossLine');
  l.cancel(); l.setTool('cursor');
  l.lockAll = true;
  assert.equal(l.beginDrag(300, 200), false);
  l.setTool('ruler');
  l.handleClick({ point: { x: 100, y: 100 } });
  l.clearMeasurement(); // what every press of the mouse does first
  l.handleClick({ point: { x: 200, y: 150 } });
  assert.equal(l.tool, 'cursor'); assert.equal(l.items.length, 1); assert.ok(l.measurement);
  let seen = null; l.onZoom = (a, b) => { seen = [a, b]; };
  l.setTool('zoom');
  l.handleClick({ point: { x: 500, y: 100 } }); l.handleClick({ point: { x: 200, y: 150 } });
  assert.deepEqual(seen, [40, 100]);
});

test('an anchored volume profile runs to the newest bar', () => {
  const l = layer();
  l.setTool('avprofile'); l.handleClick({ point: { x: 500, y: 200 } });
  const d = l.items[0], p = l._vp(l._vpSpan(d));
  const sum = bars.slice(100).reduce((s, b) => s + b.volume, 0);
  assert.ok(Math.abs(p.points.reduce((s, x) => s + x.vol, 0) - sum) < 1);
});

test('the sums behind the patterns', () => {
  const r = regression([1, 2, 3, 4]);
  assert.ok(Math.abs(r.start - 1) < 1e-9 && Math.abs(r.end - 4) < 1e-9 && r.dev < 1e-9);
  assert.equal(regression([1]), null);
  assert.equal(ratio(100, 110, 105), 0.5);
  assert.equal(ratio(5, 5, 9), 0);
});

test('the eraser leaves drawings alone while all are locked', () => {
  const l = layer();
  l.items = [{ id: 'a', type: 'hline', color: '#fff', p1: { time: bars[50].time, price: 110 }, p2: { time: bars[50].time, price: 110 } }];
  const y = 400 - (110 - 90) * 8;
  l.lockAll = true;
  assert.equal(l.eraseAt(300, y), null); assert.equal(l.items.length, 1);
  l.lockAll = false;
  assert.equal(l.eraseAt(300, y), 'a'); assert.equal(l.items.length, 0);
});
