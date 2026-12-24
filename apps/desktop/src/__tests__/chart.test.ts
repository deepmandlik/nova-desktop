import { describe, expect, it } from "vitest";
import { group, rsi } from "../pages/Chart";

const day = (d: string, o: number, h: number, l: number, c: number) => ({ time: Date.parse(d) / 1000, open: o, high: h, low: l, close: c, vol: 1 }) as never;
describe("chart data", () => {
  it("builds weekly candles from daily ones, Monday to Friday", () => {
    const w = group([day("2026-12-10", 1, 5, 1, 2), day("2026-12-11", 2, 3, 0, 3), day("2026-12-14", 3, 9, 3, 8)] as never, "1W");
    expect(w).toHaveLength(2); expect(w[0]).toMatchObject({ open: 1, high: 5, low: 0, close: 3, vol: 2 });
  });
  it("RSI is 100 when it only rises and near 0 when it only falls", () => {
    const up = Array.from({ length: 20 }, (_, i) => 100 + i);
    expect(rsi(up)[13]).toBeNull(); expect(rsi(up)[19]).toBe(100); expect(rsi([...up].reverse())[19]).toBe(0);
  });
});
