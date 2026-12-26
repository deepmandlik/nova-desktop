import { describe, expect, it } from "vitest";
import { above200, calmer, facts, holdBest, ifFalls, months, together } from "../quant";
import { Bar, Bars } from "../stats";
import { steps } from "../components/ValueChart";

const D0 = Date.UTC(2020, 0, 1) / 1000;
const make = (symbol: string, f: (i: number) => number, n = 1600): Bars => ({ meta: { symbol, name: symbol }, bars: Array.from({ length: n }, (_, i): Bar => { const c = f(i); return { time: D0 + i * 86400, open: c, high: c, low: c, close: c, volume: 1 }; }) });
const wave = (i: number, k: number) => 1 + 0.02 * Math.sin(i * k);
const up = make("UP", (i) => 100 * 1.001 ** i * wave(i, 1.3)), down = make("DN", (i) => 100 * 0.999 ** i * wave(i, 2.1)), flat = make("FL", (i) => 100 * wave(i, 0.7)), a = make("A", (i) => 50 * 1.0005 ** i * wave(i, 1.7)), b = make("B", (i) => 80 * 0.9998 ** i * wave(i, 2.9));

describe("quant", () => {
  it("scores the steady riser best and the faller worst", () => {
    const f = facts([up, down, flat, a, b], up.bars), by = (s: string) => f.find((x) => x.symbol === s)!;
    expect(by("UP").score).toBeGreaterThan(by("DN").score);
    expect(by("UP").trend).toBe("Uptrend");
    expect(by("UP").beta).toBeCloseTo(1, 6);
    f.forEach((x) => { expect(x.score).toBeGreaterThanOrEqual(0); expect(x.score).toBeLessThanOrEqual(100); });
  });
  it("sees that a stock moves with itself and not with an unrelated one", () => {
    expect(together(up.bars, up.bars, 126)).toBeCloseTo(1, 6);
    expect(Math.abs(together(up.bars, flat.bars, 126)!)).toBeLessThan(0.3);
  });
  it("gives twelve months", () => { const m = months(up.bars); expect(m).toHaveLength(12); expect(m[11].m > m[0].m).toBe(true); });
  it("beats holding everything when trends last, and stays out of a falling stock", () => {
    const r = holdBest([up, down, flat, a, b])!; expect(r.rule).toBeGreaterThan(r.hold);
    const t = above200([down])!; expect(t.rule).toBeGreaterThan(t.hold); expect(t.ruleDrop).toBeGreaterThan(t.holdDrop);
  });
  it("never uses the future: changing later prices leaves earlier picks alone", () => {
    const cut = (x: Bars, n: number): Bars => ({ ...x, bars: x.bars.slice(0, n) }), all = [up, down, flat, a, b], n = 900;
    const crash = all.map((x) => ({ ...x, bars: x.bars.map((k, i) => (i < n ? k : { ...k, close: k.close * 0.5 })) }));
    expect(holdBest(crash.map((x) => cut(x, n)))).toEqual(holdBest(all.map((x) => cut(x, n))));
    const jump = all.map((x) => cut(x, n)); jump[1] = { ...jump[1], bars: jump[1].bars.map((k, i) => (i === n - 1 ? { ...k, close: k.close * 3 } : k)) };
    expect(holdBest(jump)!.rule).toBeCloseTo(holdBest(all.map((x) => cut(x, n)))!.rule, 6);
  });
  it("loses 10% when tech falls 10% and you own only tech", () => expect(ifFalls([{ bars: up.bars, value: 1000 }], up.bars)).toBeCloseTo(-100, 4));
  it("finds a calmer stock", () => { const c = calmer([{ bars: up.bars, value: 1 }], [up, make("CALM", (i) => 100 + i * 0.001)]); expect(c?.symbol).toBe("CALM"); expect(c!.to).toBeLessThan(c!.from); });
  it("makes round axis steps", () => { expect(steps(-0.196, 0, 3)).toEqual([-0.1, 0]); expect(steps(12000, 44000).every((x) => x % 10000 === 0)).toBe(true); });
});
