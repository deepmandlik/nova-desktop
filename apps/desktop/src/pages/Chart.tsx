import { useEffect, useRef, useState } from "react";
import { Account, api, errCode, Position, Summary } from "../api";
import { savedModel } from "../components/Select";
import { listen, stopListening } from "../ears";
import { chartBase, yahoo } from "../market";
import { gotPrefs, linkPrefs, Prefs } from "../prefs";
import { Go, Tab } from "../tabs";
import { hush, prepare, say, voiceStatus } from "../voice";

type FromChart = { nova: 1; prefs?: Prefs; type: "ready" | "ask" | "say" | "prep" | "voice-get" | "hush" | "listen" | "listen-stop" | "full" | "tab" | "panel" | "company" | "chart" | "newtab" | "settings" | "accounts" | "prefs" | "go" | "watched"; symbols?: string[]; on?: boolean; hold?: boolean; cancel?: boolean; id?: string; prompt?: string; text?: string; symbol?: string; name?: string; count?: number; layout?: string };
/** A stock to open, or to analyse, the next time the tab shows. */
export type Job = { tab: string; query?: string; analyse?: boolean; layout?: string; act?: ChartAct; n: number };
export type ChartAct = "alert" | "trade" | "settings";

/** The accounts for the list beside the chart: what each one holds. Cash is known for the whole book only. */
async function accountRows() {
  const [accounts, held, sum] = await Promise.all([api.get<Account[]>("/v1/accounts"), api.get<Position[]>("/v1/positions"), api.get<Summary>("/v1/summary")]);
  return accounts.map((a) => { const one = accounts.length === 1, mine = held.filter((p) => p.account_id === a.id).reduce((n, p) => n + p.value, 0);
    return { name: a.label, note: a.kind === "paper" ? "Practice money" : "Connected broker", on: !!a.tradable, currency: a.base_ccy, value: one ? sum.total : mine, cash: one ? sum.cash : undefined }; });
}

/**
 * The chart desk (apps/desktop/chart) runs on this Mac and is shown in one frame that stays alive while other tabs are open.
 * It draws the chart tabs and the market pages. Messages between it, the tabs and Nova's AI and voice go through here.
 */
export function ChartFrame({ tab, theme, nova, job, watch, onWatched, setNova, setFull, onTab, go, openLayout, openSettings }: {
  tab: Tab | null; theme: string; nova: boolean; job: Job | null; watch: { symbol: string; n: number } | null; onWatched: (s: string[]) => void; setNova: (on: boolean) => void; setFull: (on: boolean) => void; onTab: (id: string, x: { symbol: string; count: number }) => void; go: Go; openLayout: (layout: string, symbol?: string) => void; openSettings: (t: string) => void;
}) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [src, setSrc] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const did = useRef(0);
  const now = useRef({ onWatched, setNova, setFull, onTab, go, openLayout, openSettings, theme }); now.current = { onWatched, setNova, setFull, onTab, go, openLayout, openSettings, theme };
  const load = () => { setErr(null); setReady(false); chartBase().then((u) => { setUrl(u); setSrc(`${u}/?mode=${theme}&tab=1`); }).catch((e) => setErr(errCode(e).message)); };
  useEffect(load, []); // eslint-disable-line react-hooks/exhaustive-deps
  const send = (m: object) => { if (url) frame.current?.contentWindow?.postMessage({ nova: 1, ...m }, url); };

  useEffect(() => {
    if (!url) return;
    const tellVoice = async () => { const s = await voiceStatus(true); if (s) send({ type: "voice", status: s }); return s; };
    let poll: ReturnType<typeof setInterval> | undefined;
    const watch = () => { clearInterval(poll); poll = setInterval(async () => { const s = await tellVoice(); if (!s?.busy) clearInterval(poll); }, 1000); };
    const hear = async (e: MessageEvent<FromChart>) => {
      if (e.origin !== url || e.source !== frame.current?.contentWindow || e.data?.nova !== 1) return;
      const m = e.data, to = now.current;
      if (m.type === "ready") { send({ type: "theme", mode: to.theme }); setReady(false); setTimeout(() => setReady(true)); tellVoice().then((s) => { if (s?.busy) watch(); }); }
      if (m.type === "tab" && m.id && m.symbol) to.onTab(m.id, { symbol: m.symbol, count: m.count ?? 1 });
      if (m.type === "panel") to.setNova(!!m.on);
      if (m.type === "company" && m.symbol) to.go("company", { symbol: m.symbol, name: m.name });
      if (m.type === "chart" && m.symbol) to.go("chart", { symbol: m.symbol });
      if (m.type === "watched" && Array.isArray(m.symbols)) to.onWatched(m.symbols.map(yahoo));
      if (m.type === "newtab" && m.layout) to.openLayout(m.layout, m.symbol);
      if (m.type === "go" && (m.id === "brokers" || m.id === "orders")) to.go(m.id);
      if (m.type === "accounts") accountRows().then((rows) => send({ type: "accounts", rows })).catch(() => send({ type: "accounts", rows: [] }));
      if (m.type === "settings") to.openSettings(m.id ?? "all");
      if (m.type === "prefs" && m.prefs) gotPrefs(m.prefs);
      if (m.type === "say" && m.text) { const ok = await say(m.text); if (m.id) send({ type: "done", id: m.id, value: ok ? "said" : "cut" }); }
      if (m.type === "prep" && m.text) prepare(m.text);
      if (m.type === "voice-get") { await api.post("/v1/voice/download").catch(() => {}); await tellVoice(); watch(); }
      if (m.type === "hush") hush();
      if (m.type === "full") to.setFull(!!m.on);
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
  }, [url]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { if (ready) send({ type: "theme", mode: theme }); }, [ready, theme]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!ready) return; linkPrefs(send); return () => linkPrefs(null); }, [ready]); // eslint-disable-line react-hooks/exhaustive-deps
  // Which tab the frame shows. Leaving for another page ends full view, talking and listening.
  const id = tab?.id, page = tab?.page;
  useEffect(() => {
    if (!ready) return;
    if (!id) { send({ type: "away" }); hush(); stopListening(true); now.current.setFull(false); return; }
    if (page !== "chart") { send({ type: "page", id: page }); return; }
    const todo = job && job.tab === id && job.n > did.current ? job : null;
    if (todo) did.current = todo.n;
    send({ type: "tab", id, symbol: tab?.symbol, query: todo?.query, analyse: todo?.analyse, layout: todo?.layout, do: todo?.act });
  }, [ready, id, page, job]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (ready && watch) send({ type: "watch", symbol: watch.symbol }); }, [ready, watch]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (ready) send({ type: "panel", on: nova && page === "chart" }); }, [ready, nova, page]); // eslint-disable-line react-hooks/exhaustive-deps

  return <div className={"framebox" + (tab ? "" : " away")} aria-hidden={!tab}>
    {err ? <div className="page"><section className="v2card" role="alert"><h2>The chart did not open</h2><p>{err}</p><button className="btn primary" onClick={load}>Try again</button></section></div>
      : <>{!ready && <p className="mut framewait">Opening the chart…</p>}{src && <iframe ref={frame} className="chartframe" src={src} title="Chart" allow="clipboard-write; fullscreen" tabIndex={tab ? 0 : -1} />}</>}
  </div>;
}
