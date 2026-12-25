import { beforeAll, describe, expect, it } from 'vitest';
import { blocks, draw, fromAi, plan, read, structure, swings, words } from '../public/js/nova/analysis.js';
import { PRESETS, toPine } from '../public/js/nova/builder.js';
import { PINE_TEMPLATES } from '../public/js/nova/templates.js';

let reply;
beforeAll(async () => { globalThis.self = { postMessage: (r) => { reply = r; } }; await import('../public/js/script-worker.js'); });
const path = (dir) => { let c = 100; return Array.from({ length: 320 }, (_, i) => { const o = c; c = Math.max(5, c + dir * 0.35 + 2.4 * Math.cos(i / 6)); return { time: 1700006400 + i * 86400, open: o, high: Math.max(o, c) + 0.6, low: Math.min(o, c) - 0.6, close: c, volume: 1000 }; }); };
const money = (v) => v.toFixed(2), colors = { up: '#00AA00', down: '#AA0000', accent: '#0000AA', muted: '#888888' };

describe('reading a chart', () => {
  it('sees an up trend and a down trend', () => {
    expect(read(path(1)).trend).toBe(1); expect(read(path(-1).map((x) => ({ ...x, open: x.open + 200, high: x.high + 200, low: x.low + 200, close: x.close + 200 }))).trend).toBe(-1);
    expect(read(path(1).slice(0, 20))).toBeNull();
  });
  it('knows a turning point only after the candles that prove it', () => {
    const b = path(1), sw = swings(b, 5);
    expect(sw.length).toBeGreaterThan(8); expect(sw.every((s) => s.seen === s.i + 5)).toBe(true);
    for (const x of structure(b, sw).breaks) { expect(x.i).toBeGreaterThan(x.from + 4); if (x.block) expect(x.block.i).toBeLessThan(x.i); }
  });
  it('keeps only order blocks no candle has closed through', () => {
    const b = path(1), z = blocks(b, structure(b, swings(b, 5)).breaks);
    expect(z.length).toBeGreaterThan(0);
    for (const x of z) expect(b.slice(x.from + 1).some((k) => (x.up ? k.close < x.bottom : k.close > x.top))).toBe(false);
  });
  it('writes and draws the same prices, with support below and resistance above', () => {
    const f = read(path(1)), w = words(f, 'Apple', money), d = draw(f, money, colors, (k) => f.bars.at(-1).time + k * 86400);
    expect(f.support.price).toBeLessThan(f.price); expect(plan(f).fail).toBeLessThan(f.price);
    expect(w.say).toMatch(/up trend/); expect(w.say).not.toMatch(/NaN|undefined/); expect(w.list.map((x) => x.text).join()).not.toMatch(/NaN|undefined/);
    expect(d.some((x) => x.type === 'rect')).toBe(true); expect(d.some((x) => x.type === 'arrowUp')).toBe(true);
    for (const x of d) for (const p of [x.p1, x.p2]) { expect(Number.isFinite(p.time)).toBe(true); expect(Number.isFinite(p.price)).toBe(true); }
  });
  it('drops AI drawings with made-up kinds or far-off prices', () => {
    const f = read(path(1)), ok = { kind: 'level', price: f.price, label: 'x'.repeat(90) };
    const r = fromAi([ok, { kind: 'script', price: f.price }, { kind: 'zone', price: f.price }, { kind: 'zone', price: f.price, price2: 1e9 }, { kind: 'level', price: 'NaN' }, null], f, colors, () => 1);
    expect(r).toHaveLength(2); expect(r[0].label).toHaveLength(40); expect(fromAi('x', f, colors, () => 1)).toEqual([]);
  });
});

describe('Pine that Nova writes', () => {
  const run = (code) => { const b = path(0.2), col = (k) => b.map((x) => x[k]); self.onmessage({ data: { id: 1, code, inputs: {}, ctx: { tfSec: 86400 }, data: Object.fromEntries(['time', 'open', 'high', 'low', 'close', 'volume'].map((k) => [k, col(k)])) } }); return reply; };
  it('every starter and every builder preset runs', () => { for (const t of PINE_TEMPLATES) { const r = run(t.code); expect(r.error, t.label).toBeUndefined(); expect(r.result.plots.length + r.result.drawings.length, t.label).toBeGreaterThan(0); } });
  it('stops and targets close trades', () => {
    const r = run(toPine({ ...PRESETS[0], stop: 2, target: 3, trail: 4 }));
    expect(r.result.strategy.trades.length).toBeGreaterThan(1); expect(r.result.strategy.trades.some((t) => /Stop|profit/.test(t.reason))).toBe(true);
  });
});
