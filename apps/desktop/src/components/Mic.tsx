import { useEffect, useRef, useState } from "react";
import { api } from "../api";
import { Heard, listen, stopListening } from "../ears";
import { hush, setVoiceOn, VoiceStatus, voiceOn, voiceStatus } from "../voice";

/** Talking to Nova, looking the same as in Nova's panel on the chart: a red microphone, and while it listens your voice as moving bars and your words. */
const Icon = () => <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5.5 11a6.5 6.5 0 0 0 13 0M12 17.500V21" /></svg>;
const BARS = 40;

export const MicButton = ({ onClick, disabled }: { onClick: () => void; disabled?: boolean }) => <button type="button" className="mic" onClick={onClick} disabled={disabled} aria-label="Talk to Nova" title="Talk to Nova, or hold Space"><Icon /></button>;

/** Nova speaks its answers, or is muted. */
export function Speaker() {
  const [on, setOn] = useState(voiceOn);
  return <button type="button" className="ib" aria-pressed={on} aria-label="Nova speaks its answers" title={on ? "Nova speaks its answers. Press to mute" : "Nova is muted. Press to hear answers"} onClick={() => { setVoiceOn(!on); setOn(!on); }}>
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={`M4 9.500v5h3.500L12 18V6L7.500 9.500z${on ? "M15 9.500a3.500 3.500 0 0 1 0 5M17.500 7a7 7 0 0 1 0 10" : "M15.500 9.500l5 5M20.500 9.500l-5 5"}`} /></svg></button>;
}

/** Offers the one download that gives Nova its voice and its hearing. Nothing once it is here. */
export function VoiceOffer() {
  const [st, setSt] = useState<VoiceStatus | null>(null), look = () => voiceStatus(true).then((s) => setSt(s && { ...s }));
  useEffect(() => { look(); }, []);
  useEffect(() => { if (!st?.busy) return; const t = setInterval(look, 1000); return () => clearInterval(t); }, [st?.busy]);
  if (!st || (st.voice && st.ears)) return null;
  const size = (n: number) => (n >= 1e9 ? `${(n / 1e9).toFixed(1)} GB` : `${Math.max(1, Math.round(n / 1e6))} MB`);
  return <div className="voffer"><span><b>{st.busy ? "Getting Nova's voice" : "Let Nova hear you and talk"}</b><small>{st.busy ? `${size(st.got)} so far` : st.error ?? `Free. ${size(st.left)}, once. It all stays on this Mac.`}</small></span>
    {!st.busy && <button type="button" className="btn primary" onClick={async () => { await api.post("/v1/voice/download").catch(() => {}); look(); }}>{st.error ? "Try again" : "Download"}</button>}</div>;
}

function Bar({ hold, end }: { hold: boolean; end: (h: Heard) => void }) {
  const [levels, setLevels] = useState<number[]>([]), [text, setText] = useState(""), [at, setAt] = useState(0), [, tick] = useState(0);
  const stop = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    let live = true;
    const tell = (h: Heard) => {
      if (!live) return;
      if (h.done) { live = false; end(h); return; }
      if (h.ready) setAt((x) => x || Date.now());
      if (h.level != null) { const v = h.level; setAt((x) => x || Date.now()); setLevels((l) => [...l.slice(1 - BARS), v]); }
      if (h.text) setText(h.text);
    };
    const off = window.nova.onHeard(tell), t = setInterval(() => tick((n) => n + 1), 500);
    stop.current?.focus({ preventScroll: true });
    listen(tell, hold).catch((e) => tell({ done: true, error: (e as Error).message }));
    return () => { off(); clearInterval(t); if (live) { live = false; stopListening(true); } };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const sec = at ? Math.floor((Date.now() - at) / 1000) : 0;
  return <div className="micbar">
    <button type="button" ref={stop} className="mic big" aria-label="Stop and send" title="Stop and send" onClick={() => stopListening(false)}><Icon /></button>
    <div className="micmid"><div className="wave" aria-hidden="true">{Array.from({ length: BARS }, (_, i) => <i key={i} className={i < levels.length ? "on" : ""} style={{ transform: `scaleY(${Math.max(0.12, Math.min(1, levels[i] ?? 0))})` }} />)}</div>
      <p className={text ? "said" : ""}>{text ? `“${text.length > 160 ? `…${text.slice(-160)}` : text}` : at ? "Say something" : "Getting the microphone ready"}</p></div>
    <div className="micside"><b>{at ? `Listening · ${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}` : "One moment"}</b><span>{hold ? "Release Space to send · Esc to cancel" : "Click the mic to send · Esc to cancel"}</span><span>Heard only on this Mac</span></div></div>;
}

/** The microphone of a page. `bar` takes the place of the text box while it listens. Hold Space to talk when not typing. */
export function useMic({ said, off }: { said: (text: string) => void; off: boolean }) {
  const [on, setOn] = useState<{ hold: boolean; since: number } | null>(null), [note, setNote] = useState("");
  const now = useRef({ on, off, said }); now.current = { on, off, said };
  const start = (hold = false) => { if (now.current.on || now.current.off) return; hush(); setNote(""); setOn({ hold, since: Date.now() }); };
  useEffect(() => {
    const busy = (e: KeyboardEvent) => (e.target as HTMLElement).closest?.("input, textarea, select, button, a, summary, [contenteditable], [role=dialog], [role=listbox]");
    const down = (e: KeyboardEvent) => {
      const me = now.current.on;
      if (me && e.key === "Escape") { e.preventDefault(); e.stopImmediatePropagation(); stopListening(true); return; }
      if (e.code !== "Space" || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
      if (me?.hold) { e.preventDefault(); return; }
      if (me || e.repeat || busy(e) || now.current.off || document.querySelector("[role=dialog]")) return;
      e.preventDefault(); start(true);
    };
    const up = (e: KeyboardEvent) => {
      const me = now.current.on;
      if (e.code !== "Space" || !me?.hold) return;
      e.preventDefault();
      const quick = Date.now() - me.since < 350;
      if (quick) setNote("Hold Space while you talk, then let go.");
      stopListening(quick);
    };
    const blur = () => { if (now.current.on?.hold) stopListening(true); };
    addEventListener("keydown", down, true); addEventListener("keyup", up, true); addEventListener("blur", blur);
    return () => { removeEventListener("keydown", down, true); removeEventListener("keyup", up, true); removeEventListener("blur", blur); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const end = (h: Heard) => { setOn(null); if (h.error) setNote(h.error); else if (!h.cancelled && h.text?.trim()) now.current.said(h.text.trim()); };
  return { start, note, bar: on && <Bar hold={on.hold} end={end} /> };
}
