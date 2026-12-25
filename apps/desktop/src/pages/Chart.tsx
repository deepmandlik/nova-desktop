import { useEffect, useRef, useState } from "react";
import { api, errCode } from "../api";
import { savedModel } from "../components/Select";
import { listen, stopListening } from "../ears";
import { hush, prepare, say, voiceStatus } from "../voice";

type FromChart = { nova: 1; type: "ready" | "ask" | "say" | "prep" | "voice-get" | "hush" | "listen" | "listen-stop" | "full"; on?: boolean; hold?: boolean; cancel?: boolean; id?: string; prompt?: string; text?: string };

/** Asks the Chart page to open a stock the next time it shows, and to analyse it when wanted. */
export const openOnChart = (query: string, analyse = false) => sessionStorage.setItem("chart.open", JSON.stringify({ query, analyse }));

/** The chart desk (apps/desktop/chart) runs on this Mac and is shown in a frame. This page carries messages between it and Nova's AI and voice. */
export function ChartPage({ theme, setFull }: { theme: string; setFull: (on: boolean) => void }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [src, setSrc] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const load = () => { setErr(null); window.nova.chart().then((u) => { setUrl(u); setSrc(`${u}/?mode=${theme}${/Electron/.test(navigator.userAgent) && !window.nova.dev ? "&window=mac" : ""}`); }).catch((e) => setErr(errCode(e).message)); };
  useEffect(load, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!url) return;
    const send = (m: object) => frame.current?.contentWindow?.postMessage({ nova: 1, ...m }, url);
    send({ type: "theme", mode: theme });
    const tellVoice = async () => { const s = await voiceStatus(true); if (s) send({ type: "voice", status: s }); return s; };
    let poll: ReturnType<typeof setInterval> | undefined;
    const watch = () => { clearInterval(poll); poll = setInterval(async () => { const s = await tellVoice(); if (!s?.busy) clearInterval(poll); }, 1000); };
    const hear = async (e: MessageEvent<FromChart>) => {
      if (e.origin !== url || e.source !== frame.current?.contentWindow || e.data?.nova !== 1) return;
      const m = e.data;
      if (m.type === "ready") {
        send({ type: "theme", mode: theme });
        tellVoice().then((s) => { if (s?.busy) watch(); });
        const want = sessionStorage.getItem("chart.open");
        if (want) { sessionStorage.removeItem("chart.open"); send({ type: "open", ...JSON.parse(want) }); }
      }
      if (m.type === "say" && m.text) { const ok = await say(m.text); if (m.id) send({ type: "done", id: m.id, value: ok ? "said" : "cut" }); }
      if (m.type === "prep" && m.text) prepare(m.text);
      if (m.type === "voice-get") { await api.post("/v1/voice/download").catch(() => {}); await tellVoice(); watch(); }
      if (m.type === "hush") hush();
      if (m.type === "full") setFull(!!m.on);
      if (m.type === "listen") listen((h) => send({ type: "heard", ...h }), !!m.hold).catch((x) => send({ type: "heard", done: true, error: errCode(x).message }));
      if (m.type === "listen-stop") stopListening(!!m.cancel);
      if (m.type === "ask" && m.id && m.prompt) {
        try {
          const r = await api.post<{ answer: string }>("/v1/brain/ask", { prompt: m.prompt.slice(0, 12000), model: savedModel(), id: m.id });
          send({ type: "answer", id: m.id, text: r.answer });
        } catch (x) { send({ type: "answer", id: m.id, error: errCode(x).message }); }
      }
    };
    addEventListener("message", hear);
    const off = window.nova.onHeard((h) => send({ type: "heard", ...h }));
    return () => { removeEventListener("message", hear); off(); clearInterval(poll); };
  }, [url, theme, setFull]);
  // Leaving the page ends full view, talking and listening.
  useEffect(() => () => { hush(); stopListening(true); setFull(false); }, [setFull]);

  if (err) return <div className="page"><h1>Chart</h1><section className="v2card" role="alert"><h2>The chart did not open</h2><p>{err}</p><button className="btn primary" onClick={load}>Try again</button></section></div>;
  return src ? <iframe ref={frame} className="chartframe" src={src} title="Chart" allow="clipboard-write; fullscreen" /> : <p className="mut" style={{ padding: 24 }}>Opening the chart…</p>;
}
