import { KeyboardEvent, useEffect, useMemo, useRef, useState } from "react";
import { api, cleanErr, usd } from "../api";

const STEPS = [0, ...range(10_000, 200_000, 10_000), ...range(200_000, 1_000_000, 50_000), ...range(1_000_000, 5_000_001, 500_000)];
function range(a: number, b: number, s: number) { const o = []; for (let x = a; x < b; x += s) o.push(x); return o; }
/** Highest first, 0 means no goal. A goal typed in an older Nova keeps its exact amount. */
export const goalSteps = (own?: number | null) => [...new Set(own ? [...STEPS, own] : STEPS)].sort((a, b) => b - a);

/** The user's own goal. Nova never assumes one. */
export function useGoal() {
  const [goal, setGoal] = useState<number | null | undefined>(undefined);
  useEffect(() => { api.get<{ value: number | null }>("/v1/settings/goal").then((r) => setGoal(r.value ?? null)).catch(() => setGoal(null)); }, []);
  return [goal, setGoal] as const;
}

const ROW = 42;
/** Scroll, press the arrows, or use the arrow keys. There is nothing to type. */
export function GoalPicker({ value, onChange }: { value: number | null; onChange: (n: number | null) => void }) {
  const [own] = useState(value);
  const vals = useMemo(() => goalSteps(own), [own]);
  const box = useRef<HTMLDivElement>(null);
  const [i, setI] = useState(() => Math.max(0, vals.indexOf(value ?? 0)));
  useEffect(() => { if (box.current) box.current.scrollTop = i * ROW; }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const go = (n: number) => box.current?.scrollTo({ top: Math.max(0, Math.min(vals.length - 1, n)) * ROW, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  const keys = (e: KeyboardEvent) => { const d = ({ ArrowDown: 1, ArrowUp: -1, PageDown: 5, PageUp: -5 } as Record<string, number>)[e.key]; if (d) { e.preventDefault(); go(i + d); } };
  const scrolled = () => { const n = Math.max(0, Math.min(vals.length - 1, Math.round(box.current!.scrollTop / ROW))); if (n !== i) { setI(n); onChange(vals[n] || null); } };
  return (
    <div className="goalpick">
      <div className="wheel" ref={box} onScroll={scrolled} onKeyDown={keys} tabIndex={0} role="spinbutton" aria-label="Long-term goal, scroll to choose" aria-valuenow={vals[i]} aria-valuetext={vals[i] ? usd(vals[i]) : "No goal yet"}>
        {vals.map((v) => <div key={v}>{v ? usd(v) : "No goal yet"}</div>)}
      </div>
      <div className="arrows">
        <button type="button" tabIndex={-1} aria-label="Higher goal" onClick={() => go(i - 1)}><svg width="12" height="8" viewBox="0 0 12 8" aria-hidden="true"><path d="M2 6l4-4 4 4" /></svg></button>
        <button type="button" tabIndex={-1} aria-label="Lower goal" onClick={() => go(i + 1)}><svg width="12" height="8" viewBox="0 0 12 8" aria-hidden="true"><path d="M2 2l4 4 4-4" /></svg></button>
      </div>
    </div>);
}

/** The picker for a goal that is already saved: it saves by itself shortly after the user stops scrolling. */
export function GoalSaver({ onSaved }: { onSaved?: (n: number | null) => void }) {
  const [goal] = useGoal();
  const [msg, setMsg] = useState("");
  const t = useRef(0);
  const last = useRef<{ n: number | null } | null>(null);
  const save = async () => {
    const x = last.current; last.current = null; clearTimeout(t.current);
    if (!x) return;
    try { await api.put("/v1/settings/goal", { value: x.n }); setMsg("Saved"); onSaved?.(x.n); } catch (e) { setMsg(cleanErr(e)); }
  };
  const run = useRef(save); run.current = save;
  useEffect(() => () => { run.current(); }, []); // closing right after a scroll must not lose the choice
  if (goal === undefined) return null;
  return <span className="row"><span className="mut" role="status" style={{ fontSize: 13 }}>{msg}</span>
    <GoalPicker value={goal} onChange={(n) => { last.current = { n }; setMsg(""); clearTimeout(t.current); t.current = window.setTimeout(() => run.current(), 600); }} /></span>;
}
