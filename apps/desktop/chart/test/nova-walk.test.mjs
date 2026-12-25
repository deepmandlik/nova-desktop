import { describe, expect, it } from 'vitest';
import { read } from '../public/js/nova/analysis.js';
import { createWalk, decide, heavy, reach, steps, wantsAnalysis } from '../public/js/nova/walk.js';

const path = (dir, lift = 0) => { let c = 100 + lift; return Array.from({ length: 320 }, (_, i) => { const o = c; c = Math.max(5, c + dir * 0.35 + 2.4 * Math.cos(i / 6)); return { time: 1700006400 + i * 86400, open: o, high: Math.max(o, c) + 0.6, low: Math.min(o, c) - 0.6, close: c, volume: i === 300 ? 5000 : 1000 }; }); };
const money = (v) => v.toFixed(2), colors = { up: '#0a0', down: '#a00', accent: '#00a', muted: '#888' };
const all = (b, o = {}) => { const f = read(b); return { f, list: steps({ f, name: 'Nvidia', money, tf: 'day', colors, ahead: (k) => b.at(-1).time + k * 86400, day: () => '3 May', ...o }) }; };

describe('asking for an analysis', () => {
  it('finds the stock in the way people say it', () => {
    for (const [q, name] of [['Hey Nova, do me the technical analysis of this NVIDIA', 'NVIDIA'], ['analyse Titan', 'Titan'], ['Analyze Apple for me please', 'Apple'], ['Give me the technical analysis on Reliance.', 'Reliance'], ['Noah, NVIDIA technical analysis', 'NVIDIA'],
      ['where can I buy Tesla?', 'Tesla'], ['support and resistance for AAPL', 'AAPL'], ['do the technical analysis', ''], ['analyse this chart', ''], ['analyse this stock', ''], ['mark the support and resistance', ''], ['where can I buy and sell this', ''], ['do technical analysis of TITAN.NS', 'TITAN.NS'], ['analyse the chart of Tata Steel', 'Tata Steel']]) expect(wantsAnalysis(q)?.name, q).toBe(name);
  });
  it('leaves other questions alone', () => { for (const q of ['open Titan', 'show me the news', 'analyse my portfolio', 'build a strategy that buys at support', 'what is RSI?', 'find a trade here']) expect(wantsAnalysis(q), q).toBeNull(); });
});

describe('the steps', () => {
  it('marks the candle that traded five times the usual', () => { expect(heavy(path(1)).map((x) => [x.i, x.k])).toEqual([[300, 5]]); expect(heavy(path(1).map((x) => ({ ...x, volume: 0 })))).toEqual([]); });
  it('puts the stop under the buy and the sell above it, in every kind of market', () => {
    for (const b of [path(1), path(0), path(-1, 200), path(0.4), path(-0.3, 80)]) for (const cut of [320, 300, 280, 251, 230]) {
      const f = read(b.slice(0, cut)), p = decide(f);
      if (!p) continue;
      expect(p.stop).toBeLessThan(p.entry); expect(p.target).toBeGreaterThan(p.entry); expect(p.stop).toBeGreaterThan(0);
      if (p.kind !== 'skip') expect(p.rr).toBeGreaterThanOrEqual(1.2);
      if (f.trend < 0) { expect(p.wait).toBe('breakout'); expect(p.entry).toBeGreaterThan(f.price); } else expect(p.entry).toBeLessThanOrEqual(f.price);
    }
  });
  it('draws and says the same prices, with real numbers everywhere', () => {
    const { f, list } = all(path(1), { added: [50, 200], range: reach(path(1).map((x) => x.close), 20) });
    expect(list.map((s) => s.id)).toEqual(['average', 'trend', 'levels', 'volume', 'blocks', 'path', 'plan']);
    for (const s of list) { expect(`${s.title}${s.found}${s.say}`).not.toMatch(/NaN|undefined|null|Infinity/); for (const d of s.items) for (const k of Object.keys(d).filter((x) => /^p\d+$/.test(x))) { expect(Number.isFinite(d[k].time)).toBe(true); expect(Number.isFinite(d[k].price)).toBe(true); } }
    expect(list[0].say).toMatch(/adding the 50 and 200 day averages/); expect(list[2].say).toContain(money(f.support.price)); expect(list[5].say).toMatch(/outside about one time in three/); expect(list[6].say).toMatch(/You decide\.$/);
  });
  it('leaves the range out when there is too little history, and says so when volume is missing', () => { const { list } = all(path(0).map((x) => ({ ...x, volume: 0 }))); expect(list.map((s) => s.id)).not.toContain('path'); expect(list.find((s) => s.id === 'volume').say).toMatch(/no volume/); });
});

describe('how far it could go', () => {
  it('widens with time around the price, and needs enough history', () => {
    let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, c = [100]; for (let i = 0; i < 500; i++) c.push(c.at(-1) * Math.exp((rnd() + rnd() + rnd() - 1.5) * 0.03));
    const r = reach(c, 20), px = c.at(-1); expect(r.low).toHaveLength(20);
    r.low.forEach((v, i) => { expect(v).toBeLessThan(px); expect(r.high[i]).toBeGreaterThan(px); }); expect(r.high[19] - r.low[19]).toBeGreaterThan(2 * (r.high[0] - r.low[0]));
    expect(reach(c.slice(0, 100), 20)).toBeNull(); expect(reach(Array(300).fill(5), 20)).toBeNull();
  });
});

describe('going through the steps', () => {
  const make = () => {
    const el = { scrollTop: 0, html: '', querySelector: () => null }, said = [], drawn = []; let end = null;
    const walk = createWalk({ el, show: (h) => { el.html = h; }, hush: () => { end?.(false); end = null; }, put: (x) => drawn.push(...x), act: () => {}, speak: (t) => new Promise((ok) => { said.push(t); end = ok; }) });
    const list = ['trend', 'levels', 'plan'].map((id, i) => ({ id, title: id, found: '', say: `say ${i}`, items: [i], tone: 0, plan: id === 'plan' ? { kind: 'pullback', entry: 5, stop: 4, target: 8, rr: 3 } : undefined }));
    return { el, walk, said, drawn, list, done: async () => { const e = end; end = null; e(true); await new Promise((ok) => setTimeout(ok, 300)); } };
  };
  it('draws and says one step at a time, waits while paused, and ends with the prices', async () => {
    const t = make(), me = t.walk.begin('A', 'b'), over = t.walk.play(me, 'A', t.list, String);
    expect(t.said).toEqual(['say 0']); expect(t.drawn).toEqual([0]);
    await t.done(); expect(t.said).toHaveLength(2);
    t.walk.pause(); expect(t.el.html).toContain('Go on'); await new Promise((ok) => setTimeout(ok, 1300)); expect(t.said).toHaveLength(2);
    t.walk.resume(); await new Promise((ok) => setTimeout(ok, 20)); expect(t.said).toHaveLength(3);
    await t.done(); await over; expect(t.el.html).toContain('Alert me at 5'); expect(t.walk.on).toBe(false);
  });
  it('shows everything at once on request, and stays quiet after it is stopped', async () => {
    const t = make(), over = t.walk.play(t.walk.begin('A', 'b'), 'A', t.list, String);
    t.walk.skip(); await over; expect(t.drawn).toEqual([0, 1, 2]); expect(t.said).toHaveLength(1);
    const u = make(), gone = u.walk.play(u.walk.begin('A', 'b'), 'A', u.list, String); u.walk.stop(); await gone; expect(u.said).toHaveLength(1); expect(u.drawn).toEqual([0]);
  });
});
