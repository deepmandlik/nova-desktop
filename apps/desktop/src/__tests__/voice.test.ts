import { describe, expect, it } from "vitest";
import { spoken } from "../voice";

describe("spoken", () => {
  it("drops markdown marks", () => expect(spoken("**NVDA** is [17%](http://x)\n- trim it")).toBe("NVDA is 17% trim it"));
  it("cuts long answers at a sentence", () => { const s = spoken("This is a sentence. ".repeat(60)); expect(s.length).toBeLessThan(440); expect(s).toMatch(/sentence\. The rest is on screen\.$/); });
});
