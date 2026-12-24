import { CSSProperties } from "react";
import { Limits } from "../api";

export const DEFAULT_LIMITS: Limits = { position_pct: 5, sector_pct: 25, stop_pct: 10, dd_halt_pct: 25 };
const ROWS: [keyof Limits, string, string, number, number, number][] = [
  ["position_pct", "Maximum allocation per stock", "The most you put in one company", 1, 50, 1],
  ["sector_pct", "Maximum allocation per sector", "The most you put in one area, like tech", 5, 100, 5],
  ["stop_pct", "Maximum stop loss per trade", "Nova plans your exit before you lose more", 5, 30, 1],
  ["dd_halt_pct", "Maximum drawdown", "Nova pauses if you fall this far from your peak", 5, 50, 1],
];

/** The four safety limits, the same in onboarding and Settings. */
export function LimitSliders({ value, onChange }: { value: Limits; onChange: (l: Limits) => void }) {
  return <div className="limits">{ROWS.map(([k, t, s, min, max, step]) => {
    const v = value[k], w = (Math.min(max, Math.max(min, v)) - min) / (max - min);
    return (
      <label key={k} className="limit"><span><b>{t}</b><small>{s}</small></span>
        <input type="range" min={min} max={max} step={step} value={v} aria-label={t} aria-valuetext={`${v}%`} style={{ "--w": `calc(9px + (100% - 18px) * ${w})` } as CSSProperties}
          onChange={(e) => onChange({ ...value, [k]: Number(e.target.value) })} />
        <strong>{v}%</strong></label>);
  })}</div>;
}
