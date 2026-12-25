// Keeps the chart steady while you zoom or scroll. The price scale fits what is on screen, so it changes
// at almost every zoom step. Here it glides to its new range instead of jumping, and candles, averages and
// bands always share that one range. Indicators that live between two fixed numbers (RSI) keep a fixed scale.

const EASE_MS = 70;
const AFTER_MOVE_MS = 250;
const calm = () => globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export class Glide {
  /** redraw(): makes the chart ask for its range again on the next frame. */
  constructor(redraw, now = () => performance.now(), frame = (f) => requestAnimationFrame(f), still = calm) {
    Object.assign(this, { redraw, clock: now, frame, still, at: null, movedAt: -Infinity, gliding: false, queued: false });
  }
  /** The user zoomed or scrolled: range changes from now on glide. */
  moved() { this.movedAt = this.clock(); }
  /** Another symbol or timeframe: the next range applies at once. */
  reset() { this.at = null; this.gliding = false; }
  /** The range to show now, on its way to min..max. */
  to(min, max) {
    const t = this.clock(), a = this.at;
    const near = a && Math.abs(a.min - min) + Math.abs(a.max - max) < Math.max(max - min, 1e-12) * 0.002;
    if (!a || near || this.still() || (!this.gliding && t - this.movedAt > AFTER_MOVE_MS)) { this.at = { min, max, t }; this.gliding = false; }
    else {
      const k = 1 - Math.exp(-Math.min(t - a.t, 60) / EASE_MS);
      this.at = { min: a.min + (min - a.min) * k, max: a.max + (max - a.max) * k, t };
      this.gliding = true;
      if (!this.queued) { this.queued = true; this.frame(() => { this.queued = false; this.redraw(); }); }
    }
    return { minValue: this.at.min, maxValue: this.at.max };
  }
}

/** Lowest and highest value of these arrays between two bars. shift: bars added in front since they were worked out. */
export function spanOf(arrays, from, to, shift = 0) {
  let min = Infinity, max = -Infinity;
  for (const a of arrays) {
    if (!a) continue;
    for (let i = Math.max(0, Math.floor(from) - shift), end = Math.min(a.length - 1, Math.ceil(to) - shift); i <= end; i++) {
      const v = a[i];
      if (Number.isFinite(v)) { if (v < min) min = v; if (v > max) max = v; }
    }
  }
  return min <= max ? { min, max } : null;
}

const BOUNDS = [[0, 1], [0, 100], [-100, 0]];
/** The fixed scale of an indicator that always stays between two numbers, or null. Its guide lines tell which kind it is. */
export function fixedRange(levels, arrays) {
  if (!levels || levels.length < 2) return null;
  const all = spanOf(arrays, 0, Infinity);
  if (!all) return null;
  return BOUNDS.find(([lo, hi]) => levels.every((l) => l > lo && l < hi) && all.min >= lo - 1e-9 && all.max <= hi + 1e-9) ?? null;
}
