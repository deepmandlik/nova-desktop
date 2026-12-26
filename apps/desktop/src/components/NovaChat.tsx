import { FormEvent, ReactNode, useEffect, useRef, useState } from "react";
import { Chat, clearTalks, pastTalks, Talked } from "../chat";
import { chartStock } from "../companies";
import { Go } from "../tabs";
import { hush } from "../voice";
import { Comet } from "./Comet";
import { Ic, IconName } from "./icons";
import { MicButton, Speaker, useMic, VoiceOffer } from "./Mic";
import { Rich } from "./Rich";
import { ModelSelect } from "./Select";

/** What Nova looks at while it works on an answer. */
const HELPERS: { n: string; busy: string; keys: string[] }[] = [
  { n: "Your portfolio", busy: "Looking at what you own", keys: ["summary", "positions", "calls", "accounts"] },
  { n: "The market", busy: "Comparing you with the market", keys: ["nav", "performance"] },
  { n: "Your limits", busy: "Checking your limits", keys: ["limits"] },
];
/** "Do the technical analysis of Nvidia" is work on a chart, so Nova goes there and does it. */
export const chartJob = (q: string) => (/\b(technical|charts?|support|resistance|order blocks?)\b/i.test(q) ? chartStock(q) : null);

/** The conversation itself. */
export function Turns({ chat, go }: { chat: Chat; go: Go }) {
  return <div className="turns" aria-live="polite">{chat.turns.map((t, i) => {
    const stock = t.answer ? chartStock(t.q) : null, last = i === chat.turns.length - 1;
    const next = HELPERS.findIndex((h) => !h.keys.some((k) => t.looked.includes(k)));
    return <div key={t.id} className="turn"><p className="you">{t.q}</p>
      {!t.answer && !t.err && <div className="nsteps">{HELPERS.map((h, k) => { const s = h.keys.some((x) => t.looked.includes(x)) ? "done" : k === next ? "now" : ""; return <div key={h.n} className={s}><i>{s === "done" && <Ic n="check" s={12} w={3} />}</i><span><b>{h.n}</b><small>{s === "done" ? "Checked" : s === "now" ? `${h.busy}…` : "Next"}</small></span></div>; })}</div>}
      {t.err && <div className="err" role="alert"><b>I could not answer that</b><p>{t.err}</p><div className="row"><button className="btn" onClick={chat.again}>Try again</button><span>Your AI is set up in Settings, under Brain.</span></div></div>}
      {t.answer && <><Rich text={t.answer} />{last && <div className="row acts">{stock && <button className="btn primary" onClick={() => go("chart", { symbol: stock, analyse: true })}>Draw it on the chart</button>}{t.looked.includes("calls") && <button className="btn" onClick={() => go("orders")}>See my ideas</button>}{t.looked.includes("positions") && <button className="btn" onClick={() => go("portfolio")}>Show my portfolio</button>}</div>}</>}
    </div>; })}</div>;
}

export function Past({ chat, close }: { chat: Chat; close: () => void }) {
  const [list, setList] = useState<Talked[]>(pastTalks);
  return <div className="npast"><div className="row"><h3>Past chats</h3>{list.length > 0 && <button className="linkbtn" onClick={() => { clearTalks(); setList([]); }}>Clear all</button>}<button className="linkbtn" onClick={close}>Close</button></div>
    {list.length ? list.map((t) => <button key={t.at} onClick={() => { chat.show(t); close(); }}><b>{t.q}</b><small>{new Date(t.at).toLocaleDateString("en-US", { month: "short", day: "numeric" })}</small></button>) : <p className="mut">Questions you ask show up here.</p>}<small className="mut">Kept on this Mac only.</small></div>;
}

/** The text box with the microphone. `big` is the one on Home. */
export function Ask({ chat, go, big, hint, about, focus, plus }: { chat: Chat; go: Go; big?: boolean; hint: string; about?: string; focus?: boolean; plus?: ReactNode }) {
  const [text, setText] = useState("");
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => { if (focus) input.current?.focus({ preventScroll: true }); }, [focus]);
  const send = (q: string) => {
    q = q.trim(); if (!q || chat.working) return;
    setText("");
    const stock = chartJob(q);
    if (stock) { hush(); go("chart", { symbol: stock, analyse: true }); return; }
    chat.ask(q, about);
  };
  const mic = useMic({ said: send, off: chat.working });
  const submit = (e: FormEvent) => { e.preventDefault(); send(text); };
  const box = <input ref={input} value={text} onChange={(e) => setText(e.target.value)} placeholder={hint} aria-label="Ask Nova" />;
  return <div className={big ? "ask big" : "ask"}>
    {mic.note && <p className="asknote" role="alert">{mic.note}</p>}
    {mic.bar ?? <form onSubmit={submit}>{box}{big ? <div className="row">{plus}<ModelSelect small /><span style={{ flex: 1 }} /><MicButton onClick={() => mic.start()} disabled={chat.working} /><button className="send" aria-label="Send" disabled={!text.trim() || chat.working}><Ic n="up" s={19} w={2.2} /></button></div>
      : text.trim() ? <button className="send" aria-label="Send" disabled={chat.working}><Ic n="up" s={18} w={2.2} /></button> : <MicButton onClick={() => mic.start()} disabled={chat.working} />}</form>}
  </div>;
}

export type Tip = [IconName, string];
/** Nova's panel on the left of a page. */
export function NovaPanel({ chat, go, close, tips, about, hint, hello }: { chat: Chat; go: Go; close: () => void; tips: Tip[]; about?: string; hint: string; hello: string }) {
  const [past, setPast] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  const last = chat.turns[chat.turns.length - 1];
  useEffect(() => { end.current?.scrollTo({ top: end.current.scrollHeight }); }, [chat.turns.length, last?.answer, last?.err]);
  return <aside className="npanel" aria-label="Nova">
    <div className="phead"><h2>Nova</h2><Speaker /><button className="ib" aria-label="Past chats" title="Past chats" aria-expanded={past} onClick={() => setPast(!past)}><Ic n="clock" /></button><button className="ib" aria-label="New chat" title="New chat" onClick={() => { chat.reset(); setPast(false); }}><Ic n="edit" s={17} /></button><button className="ib" aria-label="Hide Nova" title="Hide Nova" onClick={close}><Ic n="left" /></button></div>
    <div className="nbody" ref={end}>{past ? <Past chat={chat} close={() => setPast(false)} /> : chat.turns.length ? <Turns chat={chat} go={go} />
      : <div className="nhello"><Comet size={132} /><b>How can I help?</b><p>{hello}</p><div>{tips.map(([i, t]) => <button key={t} onClick={() => { const s = chartJob(t); if (s) go("chart", { symbol: s, analyse: true }); else chat.ask(t, about); }}><Ic n={i} /><span>{t}</span></button>)}</div></div>}</div>
    <div className="nfoot"><VoiceOffer /><Ask chat={chat} go={go} hint={hint} about={about} /><p>Nova can be wrong. You decide every trade.</p></div>
  </aside>;
}
