import { useState } from "react";
import { api } from "../api";
import { Header } from "../components/ui";

const MODELS: [string, string][] = [["default", "Claude Code default"], ["opus", "Opus · deepest"], ["sonnet", "Sonnet · balanced"], ["haiku", "Haiku · fastest"]];

type Msg = { who: "you" | "nova"; text: string };
const SUGGEST = ["How is my book doing?", "What's my biggest risk right now?", "Explain the AVGO plan", "Which positions are over 5%?"];

export function Talk() {
  const [msgs, setMsgs] = useState<Msg[]>([{ who: "nova", text: "Hi. Ask me about your portfolio, a stock, or tonight's calls. I can suggest trades, but you place them." }]);
  const [text, setText] = useState(() => { const q = sessionStorage.getItem("talk.ask") ?? ""; sessionStorage.removeItem("talk.ask"); return q; });
  const [busy, setBusy] = useState(false);
  const [model, setModel] = useState(() => localStorage.getItem("talk.model") ?? "default");
  const pick = (m: string) => { setModel(m); localStorage.setItem("talk.model", m); };
  async function send(q: string) {
    if (!q.trim() || busy) return;
    setMsgs((m) => [...m, { who: "you", text: q }]); setText(""); setBusy(true);
    try { const r = await api.post<{ answer: string }>("/v1/brain/ask", { prompt: q, model }); setMsgs((m) => [...m, { who: "nova", text: r.answer }]); }
    catch (e) { setMsgs((m) => [...m, { who: "nova", text: `I can't reach your AI right now: ${(e as Error).message.replace(/^.*?: /, "")}. Check Settings → AI and voice.` }]); }
    finally { setBusy(false); }
  }
  return (
    <>
      <Header title="Talk to Nova"><span className="mut" style={{ fontSize: 12.5 }}>Read and propose only · you place orders</span></Header>
      <div className="page" style={{ maxWidth: 820, width: "100%", margin: "0 auto" }}>
        {msgs.map((m, i) => (
          <div key={i} style={{ alignSelf: m.who === "you" ? "flex-end" : "flex-start", maxWidth: "78%", background: m.who === "you" ? "var(--accent)" : "var(--card)", color: m.who === "you" ? "var(--accent-ink)" : "var(--ink)", border: m.who === "you" ? 0 : "1px solid var(--line)", borderRadius: 14, padding: "10px 14px", whiteSpace: "pre-wrap", lineHeight: 1.55 }}>{m.text}</div>
        ))}
        {busy && <div className="mut">Nova is thinking…</div>}
      </div>
      <div style={{ padding: "12px 28px 20px", maxWidth: 876, width: "100%", margin: "0 auto" }}>
        <div className="row" style={{ flexWrap: "wrap", gap: 8, marginBottom: 10 }}>{SUGGEST.map((s) => <button key={s} className="btn" style={{ height: 30, fontSize: 12.5 }} onClick={() => send(s)}>{s}</button>)}</div>
        <form className="row card" style={{ padding: 6 }} onSubmit={(e) => { e.preventDefault(); send(text); }}>
          <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Ask Nova…" aria-label="Message" style={{ flex: 1, border: 0, background: "transparent", outline: "none", padding: "8px 10px", fontSize: 15 }} />
          <select value={model} onChange={(e) => pick(e.target.value)} aria-label="Model" title="Model Claude Code uses for this chat"
            style={{ border: "1px solid var(--line)", background: "var(--card2, transparent)", color: "var(--ink)", borderRadius: 10, height: 34, padding: "0 8px", fontSize: 12.5, marginRight: 6 }}>
            {MODELS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
          <button className="btn primary" disabled={busy || !text.trim()}>Send</button>
        </form>
      </div>
    </>
  );
}
