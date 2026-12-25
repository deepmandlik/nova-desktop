import { describe, expect, it } from "vitest";
import { down, endpoint, pcm64 } from "../ears";
import { bytes, parts, spoken } from "../voice";

describe("spoken", () => {
  it("drops markdown marks", () => expect(spoken("**NVDA** is [17%](http://x)\n- trim it")).toBe("NVDA is 17% trim it"));
  it("cuts long answers at a sentence", () => { const s = spoken("This is a sentence. ".repeat(60)); expect(s.length).toBeLessThan(440); expect(s).toMatch(/sentence\. The rest is on screen\.$/); });
});

describe("what is said first", () => {
  it("keeps the first sentence alone so Nova starts soon, and joins the rest", () => {
    expect(parts("Okay. One here. Two here. Three here.")).toEqual(["Okay.", "One here. Two here. Three here."]);
    expect(parts("It is 131.57 now. Wait.")).toEqual(["It is 131.57 now.", "Wait."]);
  });
});

describe("knowing when you stopped talking", () => {
  const run = (levels: [number, number][]) => { const f = endpoint(); let t = 0; for (const [lv, sec] of levels) for (let i = 0; i < sec * 10; i++) { t += 0.1; const r = f(lv, 0.1); if (r !== "go") return [r, Math.round(t * 10) / 10]; } return ["go", 0]; };
  it("ends after a pause, not during a short breath", () => { expect(run([[0.1, 0.5], [0.7, 2], [0.1, 0.8], [0.7, 1], [0.1, 3]])).toEqual(["end", 5.7]); });
  it("works in a noisy room", () => { expect(run([[0.35, 1], [0.8, 2], [0.35, 3]])[0]).toBe("end"); });
  it("gives up when nobody talks", () => { expect(run([[0.05, 20]])[0]).toBe("nothing"); });
});

describe("sound for the engine", () => {
  it("brings 48 kHz down to 16 kHz and packs it", () => {
    const a = down(new Float32Array(4800).fill(0.5), 48000); expect(a.length).toBe(1600); expect(a[10]).toBeCloseTo(0.5);
    const b = bytes(pcm64([a])); expect(b.length).toBe(3200); expect(new Int16Array(b.buffer)[5]).toBe(16383);
  });
});
