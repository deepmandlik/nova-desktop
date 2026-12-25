import { FormEvent, useEffect, useRef, useState } from "react";
import { api, errCode, Plans, Position, usd, useData } from "../api";
import { chartStock, coName } from "../companies";
import { Nova } from "../components/Nova";
import { Rich } from "../components/Rich";
import { MicButton, Speaker, useMic, VoiceOffer } from "../components/Mic";
import { ModelSelect, savedModel } from "../components/Select";
import { Page } from "../components/Sidebar";
import { hush, say, voiceOn } from "../voice";
import { openOnChart } from "./Chart";

type Talked = { q: string; answer: string; looked: string[]; at: number };
type Finding = { t: string; src: string };
const QS = ["Review my portfolio", "What is my biggest risk?", "How did I do against the market?"];
const I = ({ d, s = 19 }: { d: string; s?: number }) => <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>;
/** Which look-ups belong to which helper. News has none: Nova has no news source yet. */
const HELPERS: { n: string; d: string; busy: string; keys: string[] }[] = [
  { n: "Market", d: "M3 17l6-6 4 4 8-8M15 7h6v6", busy: "Comparing you with the market", keys: ["nav", "performance"] },
  { n: "News and reports", d: "M5 4h14v16H5zM9 9h6M9 13h6M9 17h3", busy: "", keys: [] },
  { n: "Your portfolio", d: "M4 20h16M6 20V10M10 20V5M14 20v-8M18 20v-5", busy: "Looking at what you own", keys: ["summary", "positions", "calls", "accounts"] },
  { n: "Your limits", d: "M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z", busy: "Checking your limits", keys: ["limits"] },
];
const used = (h: (typeof HELPERS)[number], looked: string[]) => h.keys.some((k) => looked.includes(k));
const past = (): Talked[] => { try { return JSON.parse(localStorage.getItem("talk.past") ?? "[]"); } catch { return []; } };

/** Splits an answer into its headline, the sentence under it, and the rest. */
export function shape(text: string): { h: string; p: string; rest: string } {
  const lines = text.trim().split("\n"), clean = (s: string) => s.replace(/^\s*#+\s*/, "").replace(/\*\*/g, "").trim();
  const first = clean(lines[0] ?? ""), head = /^\s*#/.test(lines[0] ?? "") || first.length <= 70;
  if (!head) return { h: "", p: "", rest: text };
  let i = 1; while (i < lines.length && !lines[i].trim()) i++;
  const plain = i < lines.length && !/^\s*([-*•#|]|\d+[.)]|```)/.test(lines[i]);
  return { h: first.replace(/\.$/, ""), p: plain ? clean(lines[i]) : "", rest: lines.slice(plain ? i + 1 : i).join("\n").trim() };
}

export function Talk({ go }: { go: (p: Page) => void }) {
  const [text, setText] = useState(() => { const q = sessionStorage.getItem("talk.ask") ?? ""; sessionStorage.removeItem("talk.ask"); return q; });
  const [q, setQ] = useState("");
  const [looked, setLooked] = useState<string[]>([]);
  const [done, setDone] = useState<Talked | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [list, setList] = useState<Talked[] | null>(null);
  const [model, setModel] = useState(savedModel);
  const input = useRef<HTMLInputElement>(null), run = useRef(0);
  const working = !!q && !done && !err;
  const plans = useData<Plans>("/v1/plans"), pos = useData<Position[]>("/v1/positions"), sum = useData<{ value: number }>("/v1/summary");
  useEffect(() => () => { run.current++; hush(); }, []); // stop reading aloud when the user leaves
  useEffect(() => { if (text) input.current?.focus(); }, []);

  async function ask(question: string) {
    question = question.trim();
    if (!question || working) return;
    // "Do the technical analysis of Nvidia" is work on a chart, so Nova goes there and does it.
    const chart = /\b(technical|charts?|support|resistance|order blocks?)\b/i.test(question) && chartStock(question);
    if (chart) { hush(); openOnChart(chart, true); go("chart"); return; }
    hush();
    const me = ++run.current, id = crypto.randomUUID(), before = done;
    setQ(question); setText(""); setDone(null); setErr(null); setLooked([]); setOpen(false); setList(null);
    const timer = setInterval(() => { api.get<{ looked: string[] }>(`/v1/brain/ask/${id}`).then((r) => { if (run.current === me) setLooked((l) => (r.looked.length > l.length ? r.looked : l)); }).catch(() => {}); }, 900);
    const prompt = before ? `Earlier I asked: ${before.q}\nYou answered: ${before.answer.slice(0, 1500)}\n\nNow I ask: ${question}` : question;
    try {
      const r = await api.post<{ answer: string; looked: string[] }>("/v1/brain/ask", { prompt, model, id });
      if (run.current !== me) return;
      const t: Talked = { q: question, answer: r.answer, looked: r.looked, at: Date.now() };
      setLooked(r.looked); setDone(t);
      localStorage.setItem("talk.past", JSON.stringify([t, ...past()].slice(0, 20)));
      if (voiceOn()) say(r.answer);
    } catch (e) { if (run.current === me) setErr(errCode(e).message); } finally { clearInterval(timer); }
  }
  const reset = () => { run.current++; hush(); setQ(""); setDone(null); setErr(null); setLooked([]); setOpen(false); setList(null); setTimeout(() => input.current?.focus()); };
  const show = (t: Talked) => { run.current++; setQ(t.q); setDone(t); setErr(null); setLooked(t.looked); setOpen(false); setList(null); };
  const mic = useMic({ said: ask, off: working });
  const submit = (e: FormEvent) => { e.preventDefault(); ask(text); };

  const big = [...(pos.data ?? [])].sort((a, b) => b.value - a.value)[0], over = plans.data?.over_limit ?? [], lim = plans.data?.position_limit;
  const found: Finding[] = [
    { t: "Your return next to the market", src: "From: your performance. Sample prices for now." },
    { t: "No news source yet", src: "This helper starts when a news source is connected." },
    { t: sum.data ? `Your portfolio is worth ${usd(sum.data.value)}` : "Your holdings and cash", src: `From: your portfolio.${big ? ` ${coName(big.symbol)} is the biggest.` : ""}` },
    { t: lim == null ? "Your safety limits" : over.length ? `${over.length} stock${over.length > 1 ? "s are" : " is"} over your ${lim}% limit` : `Every stock is under your ${lim}% limit`, src: "From: your safety limits" },
  ];
  const now = working ? HELPERS.findIndex((h) => h.keys.length > 0 && !used(h, looked)) : -1;
  const state = HELPERS.map((h, i) => (used(h, looked) ? "done" : i === now ? "now" : ""));
  const a = done && shape(done.answer), stock = done && chartStock(done.q);

  return (
    <div className="page talk">
      <div className="ihead"><h1>Talk to Nova</h1><span className="pill warn">Sample data</span>
        {q && <button className="btn" onClick={reset}>New question</button>}<Speaker /><button className="btn" aria-expanded={!!list} onClick={() => setList(list ? null : past())}>Past talks</button></div>
      <section className="tnova" aria-label="Nova and the helpers"><Nova key={working ? "w" : done ? "d" : "i"} act={working ? "think" : done ? "point" : "look"} size={164} />
        <div>{HELPERS.map((h, i) => <button key={h.n} className={state[i]} title={h.n} aria-label={h.n} disabled={!done} onClick={() => setOpen(true)}><I d={h.d} /></button>)}</div></section>

      {list ? <section className="v2card tans"><h2>Past talks</h2>{list.length ? <div className="tpast">{list.map((t) => <button key={t.at} onClick={() => show(t)}><b>{t.q}</b><small>{new Date(t.at).toLocaleDateString("en-US", { month: "short", day: "numeric" })}</small></button>)}</div> : <p className="mut">Questions you ask show up here.</p>}
          <div className="tact"><span className="mut">Kept on this Mac only.</span>{list.length > 0 && <button className="btn" onClick={() => { localStorage.removeItem("talk.past"); setList([]); }}>Clear all</button>}</div></section>
        : !q ? <section className="tidle"><h2>What do you want to know?</h2><p>My helpers check the market, your portfolio and your limits. You get one clear answer.</p>
          <div>{QS.map((x, i) => <button key={x} className={i ? "" : "gl"} onClick={() => ask(x)}><b>{x}</b>{!i && <small>A full check-up in one tap</small>}</button>)}</div></section>
        : working ? <section className="tidle" aria-live="polite"><p>You asked</p><h2>{q}</h2>
          <div className="v2card tsteps">{HELPERS.map((h, i) => <div key={h.n} className={state[i]}><i><I d={h.d} s={16} /></i><span>{h.n}</span><b>{state[i] === "done" ? "Checked" : state[i] === "now" ? h.busy + "…" : h.keys.length ? "Next" : "Not connected yet"}</b></div>)}</div></section>
        : err ? <section className="v2card tans" role="alert"><small>You asked: {q}</small><h2>I could not answer that</h2><p>{err}</p><div className="tact"><button className="btn primary" onClick={() => ask(q)}>Try again</button><span className="mut">Your AI is set up in Settings, under AI and voice.</span></div></section>
        : a && <section className="v2card tans gl-rises" aria-live="polite"><small>You asked: {q}</small>{a.h && <h2>{a.h}</h2>}{a.p && <p>{a.p}</p>}
          {open ? <div className="tfound">{HELPERS.map((h, i) => <div key={h.n} className={state[i]}><i><I d={h.d} s={17} /></i><span><b>{state[i] || !h.keys.length ? found[i].t : "Not needed for this answer"}</b><small>{state[i] || !h.keys.length ? found[i].src : h.n}</small></span></div>)}</div> : a.rest && <Rich text={a.rest} />}
          <div className="tact">{stock && <button className="btn" onClick={() => { openOnChart(stock, true); go("chart"); }}>Draw it on the chart</button>}<button className="btn primary gl" onClick={() => go("orders")}>See my ideas</button><button className="btn" onClick={() => go("portfolio")}>Show my portfolio</button><span className="mut">Nova only suggests. You place every order.</span><button className="btn soft" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? "Back to the answer" : "What my helpers found"}</button></div></section>}

      <div className="tfoot"><VoiceOffer />{mic.note && <p role="alert">{mic.note}</p>}
        {mic.bar ?? <form className="tbar" onSubmit={submit}><input ref={input} value={text} onChange={(e) => setText(e.target.value)} placeholder={q ? "Ask a follow-up" : "Ask me anything about your money"} aria-label="Ask Nova" />
          <ModelSelect small value={model} onChange={setModel} />
          {text.trim() ? <button className="gl" disabled={working}>Ask</button> : <MicButton onClick={() => mic.start()} disabled={working} />}</form>}</div>
    </div>);
}
