import { describe, expect, it } from "vitest";
import { chartStock } from "../companies";

describe("which stock a chart question is about", () => {
  it("finds tickers, known names and other names", () => {
    expect(chartStock("Analyse TITAN.NS")).toBe("TITAN.NS"); expect(chartStock("support and resistance for apple?")).toBe("AAPL");
    expect(chartStock("analyse titan for me")).toBe("titan"); expect(chartStock("chart of NVDA")).toBe("NVDA");
  });
  it("leaves other questions alone", () => { for (const q of ["Review my portfolio", "analyse my portfolio", "What is my biggest risk?", "How did I do against the market?"]) expect(chartStock(q)).toBeNull(); });
});
