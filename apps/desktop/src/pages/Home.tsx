import { useEffect, useRef, useState } from "react";
import { Chat } from "../chat";
import { chartJob, Ask, Past, Turns } from "../components/NovaChat";
import { Comet } from "../components/Comet";
import { Ic } from "../components/icons";
import { Speaker, VoiceOffer } from "../components/Mic";
import { Go, PAGES } from "../tabs";

const CHIPS: [string, string][] = [["Analyse a chart", ""], ["Find me a trade", "Find me a trade. Which of my waiting ideas is the best one, and why?"], ["Review my portfolio", "Review my portfolio"], ["What changed today?", "What changed today in my portfolio and in the market?"]];

/** Nova, one box to ask, and a way into every page. Nothing about your money here. */
export function Home({ go, name, waiting, chat, focus }: { go: Go; name?: string; waiting: number; chat: Chat; focus: number }) {
  const [past, setPast] = useState(false);
  const end = useRef<HTMLDivElement>(null), hour = new Date().getHours();
  const greet = (hour < 5 ? "Good evening" : hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening") + (name ? `, ${name.split(" ")[0]}` : "");
  const last = chat.turns[chat.turns.length - 1], talking = chat.turns.length > 0 || past;
  useEffect(() => { if (talking) end.current?.scrollIntoView({ block: "end" }); }, [chat.turns.length, last?.answer, last?.err, talking]);
  const tap = (q: string) => { const s = chartJob(q); if (!q) go("chart"); else if (s) go("chart", { symbol: s, analyse: true }); else chat.ask(q); };
  const more = <><button type="button" className="ib" aria-label="Past chats" title="Past chats" aria-expanded={past} onClick={() => setPast(!past)}><Ic n="clock" /></button><Speaker /></>;
  const box = <Ask chat={chat} go={go} big hint={chat.turns.length ? "Ask a follow-up" : "Ask Nova anything, or type a stock"} focus={focus > 0} key={focus} plus={more} />;
  if (talking) return <div className="home talking"><div className="hscroll"><div className="hchat">
    <div className="row"><Comet size={44} mood={chat.working ? "think" : ""} /><b style={{ flex: 1 }}>{chat.working ? "Nova is thinking" : "Nova"}</b><button className="btn" onClick={() => { chat.reset(); setPast(false); }}><Ic n="edit" s={15} />New chat</button></div>
    {past ? <Past chat={chat} close={() => setPast(false)} /> : <Turns chat={chat} go={go} />}<div ref={end} /></div></div>
    <div className="hbottom"><VoiceOffer />{box}<p className="mut">Nova can be wrong. You decide every trade.</p></div></div>;
  return <div className="home"><div className="hmid">
    <Comet size={148} /><h1>{greet}</h1>
    <div className="hbox"><VoiceOffer />{box}</div>
    <div className="chips">{CHIPS.map(([l, q]) => <button key={l} className="chip" onClick={() => tap(q)}>{l}</button>)}</div>
    <nav className="tiles" aria-label="Open a page">{PAGES.map((p) => <button key={p.page} onClick={() => go(p.page)}><span className="bx"><Ic n={p.icon} /></span><span><b>{p.label}</b><small>{p.page === "orders" && waiting ? `${waiting} ${waiting === 1 ? "is" : "are"} waiting` : p.short}</small></span></button>)}</nav>
  </div></div>;
}
