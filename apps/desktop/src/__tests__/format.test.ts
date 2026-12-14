import { describe, expect, it } from "vitest";
import { num, pct, usd } from "../api";

describe("formatters", () => {
  it("formats dollars with sign", () => { expect(usd(1234.5)).toBe("$1,235"); expect(usd(-12.345, 2)).toBe("−$12.35"); });
  it("formats percent", () => { expect(pct(0.0512)).toBe("+5.1%"); expect(pct(-0.02, 2)).toBe("−2.00%"); expect(pct(0.1, 0, false)).toBe("10%"); });
  it("formats numbers", () => { expect(num(1234.5)).toBe("1,234.50"); });
});
