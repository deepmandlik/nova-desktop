import { KeyboardEvent, useEffect, useId, useRef, useState } from "react";
import { useData } from "../api";

export type Option = { value: string; label: string; note?: string; group?: string };

/** Nova's own dropdown: same look in light and dark, full keyboard use, opens upwards when there is no room below. */
export function Select({ value, options, onChange, label, disabled, small }: { value: string; options: Option[]; onChange: (v: string) => void; label: string; disabled?: boolean; small?: boolean }) {
  const [open, setOpen] = useState(false);
  const [up, setUp] = useState(false);
  const [at, setAt] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const typed = useRef({ s: "", t: 0 });
  const id = useId();
  const cur = options.find((o) => o.value === value);
  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", away);
    return () => document.removeEventListener("mousedown", away);
  }, [open]);
  useEffect(() => { if (open) list.current?.querySelector(`[data-i="${at}"]`)?.scrollIntoView({ block: "nearest" }); }, [open, at]);
  function show() {
    const r = box.current!.getBoundingClientRect(), floor = box.current!.closest(".mbody")?.getBoundingClientRect().bottom ?? innerHeight;
    setUp(floor - r.bottom < Math.min(320, options.length * 40 + 24) && r.top > floor - r.bottom);
    setAt(Math.max(0, options.findIndex((o) => o.value === value))); setOpen(true);
  }
  const pick = (i: number) => { const o = options[i]; if (o) onChange(o.value); setOpen(false); };
  function keys(e: KeyboardEvent) {
    if (!open) { if (["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key)) { e.preventDefault(); show(); } return; }
    if (e.key === "Escape") { e.preventDefault(); e.nativeEvent.stopImmediatePropagation(); e.stopPropagation(); setOpen(false); }
    else if (e.key === "Tab") setOpen(false);
    else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(at); }
    else if (e.key === "ArrowDown") { e.preventDefault(); setAt((i) => Math.min(options.length - 1, i + 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setAt((i) => Math.max(0, i - 1)); }
    else if (e.key === "Home") { e.preventDefault(); setAt(0); }
    else if (e.key === "End") { e.preventDefault(); setAt(options.length - 1); }
    else if (e.key.length === 1) {
      const t = typed.current, now = Date.now(); t.s = now - t.t > 700 ? e.key : t.s + e.key; t.t = now;
      const i = options.findIndex((o) => o.label.toLowerCase().startsWith(t.s.toLowerCase())); if (i >= 0) setAt(i);
    }
  }
  return (
    <div className={"sel" + (small ? " small" : "")} ref={box}>
      <button type="button" className="sel-btn" role="combobox" aria-haspopup="listbox" aria-expanded={open} aria-controls={id} aria-label={`${label}: ${cur?.label ?? "none"}`}
        aria-activedescendant={open ? `${id}-${at}` : undefined} disabled={disabled} onClick={() => (open ? setOpen(false) : show())} onKeyDown={keys}>
        <span>{cur?.label ?? "Choose"}</span>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M7 10l5 5 5-5" /></svg>
      </button>
      {open && <div className={"sel-pop" + (up ? " above" : "")} role="listbox" id={id} aria-label={label} ref={list}>
        {options.map((o, i) => (
          <div key={o.value}>
            {o.group && o.group !== options[i - 1]?.group && <div className="sel-group">{o.group}</div>}
            <div id={`${id}-${i}`} data-i={i} role="option" aria-selected={o.value === value} className={"sel-opt" + (i === at ? " at" : "")} onMouseMove={() => setAt(i)} onClick={() => pick(i)}>
              <span>{o.label}{o.note && <small>{o.note}</small>}</span>
              {o.value === value && <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>}
            </div>
          </div>))}
      </div>}
    </div>
  );
}

type Model = { id: string; label: string; note: string; group: string };
const OLD: Record<string, string> = { default: "claude-opus-5-6", opus: "claude-opus-5-6", sonnet: "claude-sonnet-5-6", haiku: "claude-haiku-5-5" };
/** The model picked in Settings or Talk. Older Nova versions saved a short name. */
export const savedModel = () => { const m = localStorage.getItem("talk.model") ?? "default"; return OLD[m] ?? m; };

/** The models of the AI in use. A saved name that belongs to another AI falls back to that AI's first model. */
export function ModelSelect({ value, onChange, small }: { value?: string; onChange?: (m: string) => void; small?: boolean }) {
  const models = useData<Model[]>("/v1/brain/models");
  const [own, setOwn] = useState(savedModel);
  const list = models.data ?? [], want = value ?? own;
  return <Select label="Model" small={small} value={list.some((m) => m.id === want) ? want : list[0]?.id ?? ""} disabled={list.length < 2} options={list.length ? list.map((m) => ({ value: m.id, label: m.label, note: m.note, group: m.group })) : [{ value: "", label: models.error ? "Not available" : "Loading…" }]}
    onChange={(m) => { localStorage.setItem("talk.model", m); setOwn(m); onChange?.(m); }} />;
}
