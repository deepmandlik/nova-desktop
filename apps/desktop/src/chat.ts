import { useRef, useState } from "react";
import { api, errCode } from "./api";
import { savedModel } from "./components/Select";
import { hush, say, voiceOn } from "./voice";

export type Talked = { q: string; answer: string; looked: string[]; at: number };
export type Turn = { id: string; q: string; answer?: string; looked: string[]; err?: string };
const read = (): Talked[] => { try { return JSON.parse(localStorage.getItem("talk.past") ?? "[]"); } catch { return []; } };
export const pastTalks = read;
export const clearTalks = () => localStorage.removeItem("talk.past");

/** One conversation with Nova, the same on Home and in Nova's panel. */
export function useChat() {
  const [turns, setTurns] = useState<Turn[]>([]);
  const now = useRef<Turn[]>([]), run = useRef(0);
  const put = (t: Turn[]) => { now.current = t; setTurns(t); };
  const working = turns.length > 0 && !turns[turns.length - 1].answer && !turns[turns.length - 1].err;

  /** `about` tells Nova which page is open. It is not shown. */
  async function ask(question: string, about = "") {
    question = question.trim();
    const last = now.current[now.current.length - 1];
    if (!question || (last && !last.answer && !last.err)) return;
    hush();
    const me = ++run.current, id = crypto.randomUUID(), before = [...now.current].reverse().find((t) => t.answer);
    const change = (x: Partial<Turn>) => { if (run.current === me) put(now.current.map((t) => (t.id === id ? { ...t, ...x } : t))); };
    put([...now.current, { id, q: question, looked: [] }]);
    const timer = setInterval(() => { api.get<{ looked: string[] }>(`/v1/brain/ask/${id}`).then((r) => { const t = now.current.find((x) => x.id === id); if (t && !t.answer && r.looked.length > t.looked.length) change({ looked: r.looked }); }).catch(() => {}); }, 900);
    const prompt = `${about ? `${about}\n\n` : ""}${before ? `Earlier I asked: ${before.q}\nYou answered: ${before.answer!.slice(0, 1500)}\n\nNow I ask: ` : ""}${question}`;
    try {
      const r = await api.post<{ answer: string; looked: string[] }>("/v1/brain/ask", { prompt, model: savedModel(), id });
      if (run.current !== me) return;
      change({ answer: r.answer, looked: r.looked });
      localStorage.setItem("talk.past", JSON.stringify([{ q: question, answer: r.answer, looked: r.looked, at: Date.now() }, ...read()].slice(0, 20)));
      if (voiceOn()) say(r.answer);
    } catch (e) { change({ err: errCode(e).message }); } finally { clearInterval(timer); }
  }
  const reset = () => { run.current++; hush(); put([]); };
  const show = (t: Talked) => { run.current++; hush(); put([{ id: String(t.at), q: t.q, answer: t.answer, looked: t.looked }]); };
  const again = () => { const t = now.current[now.current.length - 1]; if (!t?.err) return; put(now.current.slice(0, -1)); ask(t.q); };
  return { turns, working, ask, reset, show, again };
}
export type Chat = ReturnType<typeof useChat>;
