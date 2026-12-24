import { describe, expect, it } from "vitest";
import { periods, scale } from "../pages/Trades";

const rows = [{ to: "2026-02-10", v: -30 }, { to: "2025-11-20", v: 100 }, { to: "2025-11-02", v: 20 }];
describe("trades charts", () => {
  it("keeps months without a sale and adds up a running total", () => {
    const m = periods(rows, "month");
    expect(m.map((x) => x.label)).toEqual(["Nov ’25", "Dec ’25", "Jan ’26", "Feb ’26"]);
    expect(m.map((x) => x.v)).toEqual([120, 0, 0, -30]); expect(m.map((x) => x.sum)).toEqual([120, 120, 120, 90]);
  });
  it("groups by quarter and year", () => {
    expect(periods(rows, "quarter").map((x) => [x.label, x.v])).toEqual([["Q4 ’25", 120], ["Q1 ’26", -30]]);
    expect(periods(rows, "year").map((x) => x.label)).toEqual(["2025", "2026"]); expect(periods([], "month")).toEqual([]);
  });
  it("covers every value with round steps, also with only losses", () => {
    expect(scale([860, -105])).toEqual({ step: 250, up: 4, down: 1 });
    const s = scale([-40, -10]); expect(s.down * s.step).toBeGreaterThanOrEqual(40);
  });
});
