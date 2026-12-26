import { useEffect, useRef, useState } from "react";
import { GoalSaver } from "../components/Goal";
import { LimitSliders } from "../components/LimitSliders";
import { Account, api, Order, Brain as BrainChoice, BrainTest, cap, cleanErr, errCode, Limits, McpFound, McpList, McpRow, Provider, User, useData } from "../api";
import { brainName, BrainPicker } from "../components/BrainPicker";
import { ModelSelect, Select } from "../components/Select";
import { Ic, IconName } from "../components/icons";
import { ThemeSwitch, Toggle } from "../components/ui";
import { PrefKey, usePrefs } from "../prefs";
import { Go } from "../tabs";
import { BrokerRows, Connect, useBrokers } from "./Brokers";
import { novaVoice, say, setVoiceOn, voiceOn, voices, VoiceStatus, voiceStatus } from "../voice";

type Page = { id: string; icon: IconName; label: string; note: string; words: string };
const SETS: [string, Page[]][] = [
  ["You", [{ id: "account", icon: "user", label: "Account", note: "Name, sign-in and version", words: "email password sign out profile" }, { id: "look", icon: "sun", label: "Look", note: "Theme, size and language", words: "dark light zoom bigger smaller shortcuts keys" }, { id: "alerts", icon: "bell", label: "Alerts", note: "What Nova tells you about", words: "notifications orders briefing speak price" }]],
  ["Nova", [{ id: "brain", icon: "brain", label: "Brain", note: "The AI Nova thinks with", words: "ai model claude codex api key provider test" }, { id: "voice", icon: "mic", label: "Voice", note: "How Nova talks and listens", words: "speech read aloud microphone speed download" }, { id: "you", icon: "edit", label: "About you", note: "What Nova should remember", words: "instructions style goal memory" }]],
  ["Money", [{ id: "brokers", icon: "accounts", label: "Brokers", note: "Accounts and where ideas go", words: "ibkr interactive zerodha dhan indmoney connect paper" }, { id: "limits", icon: "shield", label: "Safety limits", note: "Your limits and your goal", words: "risk stop loss drawdown sector stock goal" }, { id: "strategies", icon: "strategies", label: "Strategies", note: "Which ones send you ideas", words: "signals drift breakout pullback rotation top-up" }]],
  ["Chart and data", [{ id: "chart", icon: "chart", label: "Chart", note: "Candles, colours, time and marks", words: "candle color time zone earnings dividends splits logos range bars" }, { id: "tools", icon: "grid", label: "Connectors", note: "MCP tools Nova can use", words: "mcp server search claude code codex" }, { id: "data", icon: "lock", label: "Data and privacy", note: "Sources, backup and your keys", words: "research sources history download export import keychain log" }]],
];
const ALL = SETS.flatMap(([, m]) => m);
const ic = (d: string) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>;

/** One Flow-style group: a quiet label and a card of rows. */
function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return <section className="sgroup"><div className="lab">{title}</div><div className="card">{children}</div></section>;
}
function Row({ t, d, children }: { t: string; d?: React.ReactNode; children?: React.ReactNode }) {
  return <div className="srow"><div className="tx"><b>{t}</b>{d && <span>{d}</span>}</div>{children}</div>;
}

/** The four first steps, until all are done. The gear shows a dot as long as this list is not empty. */
export function useSetup(tick?: unknown) {
  const [left, setLeft] = useState<[string, string][] | null>(null);
  useEffect(() => { let live = true; Promise.all([api.get<{ value: unknown }>("/v1/settings/brain"), api.get<Order[]>("/v1/orders"), api.get<{ value: string[] | null }>("/v1/settings/mcp_use"), api.get<Account[]>("/v1/accounts")]).then(([b, o, m, a]) => { if (!live) return;
    const todo: [string, string, boolean][] = [["Connect your AI", "brain", !!b.value], ["Place a paper trade", "ideas", o.some((x) => x.state === "filled")], ["Connect a real broker", "brokers", !!m.value?.length || a.some((x) => x.kind !== "paper" && x.tradable)]];
    setLeft(todo.filter((x) => !x[2]).map(([t, k]) => [t, k])); }).catch(() => {}); return () => { live = false; }; }, [tick]);
  return left;
}

export function Settings({ tab, setTab, onClose, user, theme, setTheme, onSignOut, go, needChart }: {
  tab: string; setTab: (t: string) => void; onClose: () => void; user: User; theme: string; setTheme: (t: string) => void; onSignOut: () => void; go: Go; needChart: () => void;
}) {
  const [ver, setVer] = useState(""), [q, setQ] = useState(""), page = ALL.find((x) => x.id === tab), todo = useSetup(tab), box = useRef<HTMLInputElement>(null);
  useEffect(() => { window.nova.version().then(setVer).catch(() => {}); needChart(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const s = q.trim().toLowerCase(), open = (id: string) => { setQ(""); setTab(id); }, hit = (x: Page) => !s || `${x.label} ${x.note} ${x.words}`.toLowerCase().includes(s), found = ALL.filter(hit);
  const head = <div className="shead"><label className="find2"><Ic n="research" s={17} w={2} /><input ref={box} autoFocus={!page} value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && s && found[0]) open(found[0].id); }} placeholder="Search settings" aria-label="Search settings" /></label><button className="ib" onClick={onClose} aria-label="Close settings"><Ic n="x" /></button></div>;
  return (
    <div className="modal-back" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      {!page || s ? <div className="sall" role="dialog" aria-modal="true" aria-label="Settings">{head}
        {!s && !!todo?.length && <section className="setup"><h3>Finish setting up</h3><div>{todo.map(([t, k]) => <button key={t} onClick={() => (k === "ideas" ? go("orders") : open(k))}><i />{t}<Ic n="arrow" s={14} w={2} /></button>)}</div></section>}
        {SETS.map(([t, m]) => { const k = m.filter(hit); return k.length ? <section key={t}><h3>{t}</h3><div className="sgrid">{k.map((x) => <button key={x.id} onClick={() => open(x.id)}><span className="bx"><Ic n={x.icon} /></span><span><b>{x.label}</b><small>{x.note}</small></span></button>)}</div></section> : null; })}
        {!found.length && <p className="mut" style={{ padding: "18px 12px" }}>Nothing found for "{q}".</p>}</div>
      : <div className="sone" role="dialog" aria-modal="true" aria-label={`Settings, ${page.label}`}>{head}<div className="sbody">
        <nav aria-label="Settings">{SETS.map(([t, m]) => <div key={t}><h3>{t}</h3>{m.map((x) => <button key={x.id} className={x.id === tab ? "on" : ""} aria-current={x.id === tab || undefined} onClick={() => open(x.id)}><Ic n={x.icon} s={17} />{x.label}</button>)}</div>)}</nav>
        <div className="mbody" key={tab}><h2 className="t">{page.label}</h2><p className="mut lead">{page.note}</p>
          {tab === "account" && <AccountTab user={user} onSignOut={onSignOut} ver={ver} />}
          {tab === "look" && <General theme={theme} setTheme={setTheme} />}
          {tab === "alerts" && <Notifications />}
          {tab === "brain" && <Brain />}
          {tab === "voice" && <Voice />}
          {tab === "you" && <Skills />}
          {tab === "brokers" && <Accounts />}
          {tab === "limits" && <SafetyLimits />}
          {tab === "strategies" && <Strategies />}
          {tab === "chart" && <ChartSettings />}
          {tab === "tools" && <><Mcp /><NovaMcp /></>}
          {tab === "data" && <><Research /><ChartData go={go} /><Privacy /></>}
        </div></div></div>}
    </div>
  );
}

function General({ theme, setTheme }: { theme: string; setTheme: (t: string) => void }) {
  const [zoom, setZoom] = useState(() => localStorage.getItem("zoom") ?? "100");
  useEffect(() => { (document.body.style as CSSStyleDeclaration & { zoom: string }).zoom = `${Number(zoom) / 100}`; localStorage.setItem("zoom", zoom); }, [zoom]);
  return (
    <>
      <Group title="Appearance">
        <Row t="Theme" ><ThemeSwitch theme={theme} setTheme={setTheme} /></Row>
        <Row t="Size" d="Make text and buttons bigger or smaller"><Select label="Size" value={zoom} onChange={setZoom} options={["90", "100", "110", "125"].map((z) => ({ value: z, label: `${z}%` }))} /></Row>
        <Row t="Language" d="More languages later."><Select label="Language" value="en" onChange={() => {}} disabled options={[{ value: "en", label: "English" }]} /></Row>
      </Group>
      <Group title="Shortcuts">
        <Row t="Hide or show Nova"><span className="pill">⌘ \</span></Row>
        <Row t="Open settings"><span className="pill">⌘ ,</span></Row>
        <Row t="Close this window"><span className="pill">Esc</span></Row>
      </Group>
    </>
  );
}

function Privacy() {
  return (
    <Group title="Where your data lives">
      <Row t="Portfolio and orders" d="In a database on this Mac. Never uploaded."><span className="pill up">On this Mac</span></Row>
      <Row t="AI and broker keys" d="Locked with the macOS Keychain."><span className="pill up">Keychain</span></Row>
      <Row t="Questions you ask Nova" d="Sent to the AI you picked, with the parts of your portfolio it needs to answer."><span className="pill">Your AI</span></Row>
      <Row t="Name and email" d="In the sign-in service, nothing else."><span className="pill">Cloud</span></Row>
      <Row t="Activity log" d="Every idea, check and order. Can't be edited."><span className="pill">Append only</span></Row>
    </Group>
  );
}

const ACCENT: Record<string, string> = { "en-US": "American", "en-GB": "British", "en-AU": "Australian", "en-IN": "Indian", "en-IE": "Irish", "en-ZA": "South African" };
const SPEEDS = [{ value: "0.85", label: "Slow" }, { value: "1", label: "Normal" }, { value: "1.2", label: "Fast" }];

function Voice() {
  const [on, setOn] = useState(voiceOn);
  const [list, setList] = useState(voices);
  const [name, setName] = useState(() => localStorage.getItem("voice.name") ?? "");
  const [rate, setRate] = useState(() => localStorage.getItem("voice.rate") ?? "1");
  useEffect(() => { const f = () => setList(voices()); window.speechSynthesis?.addEventListener("voiceschanged", f); return () => window.speechSynthesis?.removeEventListener("voiceschanged", f); }, []);
  const [st, setSt] = useState<VoiceStatus | null>(null);
  const [mine, setMine] = useState(novaVoice);
  const look = () => voiceStatus(true).then((s) => setSt(s && { ...s }));
  useEffect(() => { look(); }, []);
  useEffect(() => { if (!st?.busy) return; const t = setInterval(look, 1000); return () => clearInterval(t); }, [st?.busy]);
  const have = !!st?.voice && st.ears, all = st ? st.got + st.left : 0, mac = !st?.voice || mine === "mac";
  const size = (n: number) => (n >= 1e9 ? `${(n / 1e9).toFixed(1)} GB` : `${Math.round(n / 1e6)} MB`);
  const cur = list.some((v) => v.voiceURI === name) ? name : list[0]?.voiceURI ?? "";
  return (
    <Group title="Talking and listening">
      <Row t="Voice mode" d="Nova reads its answers aloud. Long answers are cut short."><Toggle on={on} onChange={(v) => { setOn(v); setVoiceOn(v); }} label="Voice mode" /></Row>
      {st && !have && <Row t="Nova's own voice" d={st.busy ? `Downloading. ${size(st.got)} of ${size(all)}.` : st.error ?? `Sounds natural and hears you. ${size(st.left)}, downloaded once. It runs on this Mac, so your voice never leaves it.`}>
        <button className="btn primary" onClick={async () => { await api.post(st.busy ? "/v1/voice/stop" : "/v1/voice/download").catch(() => {}); look(); }}>{st.busy ? "Stop" : st.error ? "Try again" : "Download"}</button></Row>}
      {st?.voice && <Row t="Nova's voice" d="Made on this Mac. Works offline. Voice by Supertone (OpenRAIL-M: not for deceiving people or breaking the law). Listening by NVIDIA Parakeet (CC BY 4.0).">
        <button className="btn" onClick={() => say("Hey, I'm Nova. Let's look at the chart together, and I'll show you what I see.")}>Play</button>
        <Select label="Nova's voice" value={mine} onChange={(v) => { setMine(v); localStorage.setItem("voice.nova", v); }} options={[...st.voices.map((v) => ({ value: v.id, label: v.name, note: v.note })), { value: "mac", label: "Mac voice", note: "Comes with macOS" }]} /></Row>}
      {mac && <Row t={st?.voice ? "Mac voice" : "Nova's voice"} d="These voices come with your Mac and work offline.">
        <button className="btn" disabled={!list.length} onClick={() => say("Hi, I'm Nova. Your portfolio is on track today.")}>Play</button>
        <Select label={st?.voice ? "Mac voice" : "Nova's voice"} value={cur} disabled={!list.length} onChange={(v) => { setName(v); localStorage.setItem("voice.name", v); }} options={list.length ? list.map((v) => ({ value: v.voiceURI, label: v.name.replace(/ \(English.*\)$/, ""), note: ACCENT[v.lang] ?? v.lang })) : [{ value: "", label: "No voices found" }]} /></Row>}
      <Row t="Speed"><Select label="Speed" value={rate} onChange={(v) => { setRate(v); localStorage.setItem("voice.rate", v); }} options={SPEEDS} /></Row>
      <Row t="Talk to Nova by voice" d="Press the red microphone, or hold Space while you speak."><span className="pill">On this Mac</span></Row>
    </Group>
  );
}

function Brain() {
  const cur = useData<{ value: BrainChoice | null }>("/v1/settings/brain");
  const provs = useData<Provider[]>("/v1/brain/providers");
  const [change, setChange] = useState(false);
  const [next, setNext] = useState<BrainChoice | null>(null);
  const [test, setTest] = useState<BrainTest | "busy" | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const b = cur.data?.value ?? null, name = brainName(b, provs.data), open = change || (!!cur.data && !b);
  async function run() {
    setTest("busy"); setErr(null);
    try { setTest(await api.post<BrainTest>("/v1/brain/test", b)); } catch (e) { setTest(null); setErr(errCode(e).message); }
  }
  async function use() {
    setErr(null);
    try { await api.post("/v1/brain/choose", next); setChange(false); setTest(null); cur.reload(); provs.reload(); } catch (e) { setErr(errCode(e).message); }
  }
  const t = test === "busy" ? null : test;
  return (
    <>
      {b && <section className="hero brainhero"><span className="mk"><svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 17.5l5-5.5 4 3.2L19.5 8" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /><circle cx="19.5" cy="8" r="2.4" fill="currentColor" /></svg></span>
        <div role="status"><b>{t && !t.reply ? `${name} did not answer` : `${name} is connected`}</b><small>{test === "busy" ? "Asking it one small question…" : t ? (t.reply ? `Nova tools ${t.tools ? "reachable" : "not reachable"} · replied in ${t.seconds} s` : t.error) : "Run a test to see that it answers"}</small></div>
        <button className="btn" disabled={test === "busy"} onClick={run}>{test === "busy" ? "Testing…" : "Run test"}</button></section>}
      {err && <p className="err" role="alert">{err}</p>}
      <Group title="Brain">
        <Row t="AI" d={b ? `Nova thinks with ${name}.` : "Pick the AI Nova thinks with."}>{b && <button className="btn" onClick={() => { setChange(!change); setNext(null); }}>{change ? "Close" : "Change"}</button>}</Row>
        {open && cur.data && <div className="bp-wrap"><BrainPicker start={b?.kind} onPick={setNext} /><div className="row" style={{ justifyContent: "flex-end", marginTop: 14 }}><button className="btn primary" disabled={!next} onClick={use}>Use this AI</button></div></div>}
        {b && <Row t="Model" d="Used every time you ask Nova something"><ModelSelect key={`${b.kind}${b.provider}`} /></Row>}
        {b?.kind === "key" && <Row t="Your key" d="Locked with the macOS Keychain. Only Nova on this Mac can read it."><button className="btn" onClick={async () => { try { await window.nova.dropKey(b.provider!); cur.reload(); provs.reload(); } catch (e) { setErr(errCode(e).message); } }}>Remove key</button></Row>}
        <Row t="Orders always need your click" d="Nova can only suggest. This is set in code, not in prompts."><span className="pill up">Always on</span></Row>
      </Group>
      {b?.kind === "claude-code" && <ClaudeExtras gone={() => { cur.reload(); setTest(null); }} />}
    </>
  );
}

/** Asking about your portfolio from Claude Code itself, and taking Claude's access away again. */
function ClaudeExtras({ gone }: { gone: () => void }) {
  const [mcp, setMcp] = useState<McpList | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const load = () => api.get<McpList>("/v1/claude/mcp").then(setMcp).catch((e) => setErr(errCode(e).message));
  useEffect(() => { load(); }, []);
  const act = async (f: () => Promise<unknown>) => { setBusy(true); setErr(null); try { await f(); } catch (e) { setErr(errCode(e).message); } finally { setBusy(false); } };
  return (
    <Group title="Claude Code">
      <Row t="Ask about your portfolio in Claude Code" d="Adds Nova to Claude Code, for any terminal. Works while Nova is open.">
        {!mcp && !err ? <span className="mut">Checking…</span> : mcp?.nova ? <button className="btn" disabled={busy} onClick={() => act(async () => { await api.post("/v1/claude/mcp/remove"); await load(); })}>Remove</button>
          : <button className="btn" disabled={busy || !mcp} onClick={() => act(async () => { await api.post("/v1/claude/mcp/install"); await load(); })}>Add</button>}</Row>
      <Row t="Stop Claude reading your portfolio" d="Nova has no AI after this, until you pick one again."><button className="btn" disabled={busy} onClick={() => act(async () => { await api.post("/v1/claude/revoke"); await api.post("/v1/claude/mcp/remove").catch(() => {}); gone(); })}>Disconnect</button></Row>
      {err && <div className="srow err" role="alert">{err}</div>}
    </Group>);
}

function Research() {
  return (
    <>
      <Group title="Research sources">
        <Row t="Prices, news and company facts" d="Live from Yahoo, Nasdaq and others. No key needed. Your holdings and ideas are still samples."><span className="pill up">Working</span></Row>
        {[["Alpha Vantage", "Prices and news, needs an API key"], ["Financial Modeling Prep", "Price targets and ratings, needs an API key"]].map(([a, b]) => <Row key={a} t={a} d={b}><span className="pill">Not ready yet</span></Row>)}
      </Group>
    </>
  );
}

const MCP_STATE: Record<string, [string, string]> = {
  connected: ["Connected", "up"], needs_auth: ["Needs sign-in", "warn"], pending: ["Needs approval", "warn"],
  failed: ["Not working", "down"], disabled: ["Turned off", ""], not_checked: ["Not checked", ""],
};

/** Brokers and research tools only. Everything else on the Mac stays out of the way until the user searches for it. */
function Mcp() {
  const [data, setData] = useState<McpList | null>(null);
  const [checking, setChecking] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [use, setUse] = useState<string[]>([]);
  const [q, setQ] = useState("");
  const [found, setFound] = useState<{ q: string; rows: McpFound[] } | null>(null);
  const [searching, setSearching] = useState(false);
  const [ask, setAsk] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const run = useRef(0);
  async function load() {
    const id = ++run.current; let full = false;
    setChecking(true); setErr(null);
    api.get<McpList>("/v1/claude/mcp?check=false").then((r) => { if (id === run.current && !full) setData(r); }).catch(() => {});
    try { const r = await api.get<McpList>("/v1/claude/mcp"); full = true; if (id === run.current) setData(r); }
    catch (e) { if (id === run.current) setErr(`Couldn't check them: ${errCode(e).message}`); }
    finally { if (id === run.current) setChecking(false); }
  }
  useEffect(() => {
    load();
    api.get<{ value: string[] | null }>("/v1/settings/mcp_use").then((r) => setUse(r.value ?? [])).catch(() => {});
    return () => { run.current = -1; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  async function flip(key: string) {
    const was = use, next = use.includes(key) ? use.filter((x) => x !== key) : [...use, key];
    setUse(next); setErr(null);
    try { await api.put("/v1/settings/mcp_use", { value: next }); } catch (e) { setUse(was); setErr(cleanErr(e)); }
  }
  const act = async (id: string, f: () => Promise<void>) => { setBusy(id); setErr(null); setNote(null); try { await f(); } catch (e) { setErr(errCode(e).message); } finally { setBusy(null); } };
  const signIn = (key: string) => act(key, async () => { await api.post("/v1/claude/mcp/login", { id: key }); setNote("Finish signing in from the Terminal window, then press Check again."); });
  const add = (id: string) => act(id, async () => {
    const r = await api.post<{ key: string }>("/v1/claude/mcp/add", { id });
    setAsk(null); setQ(""); setFound(null);
    setNote("Added. If it says Needs sign-in, press Sign in, then switch it on."); void r; load();
  });
  const drop = (key: string) => act(key, async () => { await api.post("/v1/claude/mcp/drop", { id: key }); setUse((u) => u.filter((x) => x !== key)); load(); });
  const find = async () => { const t = q.trim(); if (t.length < 2) return; setSearching(true); setErr(null); try { setFound({ q: t, rows: await api.post<McpFound[]>("/v1/claude/mcp/search", { q: t }) }); } catch (e) { setErr(errCode(e).message); } finally { setSearching(false); } };

  const all = data?.servers ?? [], text = q.trim().toLowerCase();
  const brokers = all.filter((m) => m.kind === "broker"), research = all.filter((m) => m.kind === "research");
  const extra = all.filter((m) => m.kind === "other" && (use.includes(m.key) || m.added));
  const mine = text.length > 1 ? all.filter((m) => `${m.label} ${m.name}`.toLowerCase().includes(text)) : [];
  const server = (m: McpRow) => {
    const [t, c] = checking && m.state === "not_checked" ? ["Checking…", ""] : MCP_STATE[m.state] ?? [m.status, ""];
    const on = use.includes(m.key), from = m.source === "claude.ai" ? "From your Claude account" : "On this Mac";
    return <Row key={m.key} t={m.label} d={[m.note, from].filter(Boolean).join(" · ")}>
      <span className={"pill " + c}>{t}</span>
      {m.added && <button className="linkbtn" disabled={!!busy} onClick={() => drop(m.key)}>Remove</button>}
      {m.state === "needs_auth" ? <button className="btn" disabled={!!busy} onClick={() => signIn(m.key)}>Sign in</button>
        : <Toggle on={on} onChange={() => flip(m.key)} label={`Let Nova use ${m.label}`} />}
    </Row>;
  };
  const offer = (x: { id: string; label: string; note: string; maker?: string | null; host?: string | null }) => ask === x.id
    ? <div key={x.id} className="srow ask"><div className="tx"><b>Add {x.label}?</b><span>{x.maker ? `Made by ${x.maker}, at ${x.host}. Nova has not checked it. Add it only if you trust the maker.` : "This is the broker's own server."} It is saved in Claude Code on this Mac, and Nova can only look things up with it.</span></div>
        <button className="btn" onClick={() => setAsk(null)}>Cancel</button><button className="btn primary" disabled={!!busy} onClick={() => add(x.id)}>{busy === x.id ? "Adding…" : "Add"}</button></div>
    : <Row key={x.id} t={x.label} d={[x.note, x.maker && `by ${x.maker}`].filter(Boolean).join(" · ")}><button className="btn" onClick={() => setAsk(x.id)}>{x.maker ? "Add" : "Connect"}</button></Row>;
  return (
    <>
      <p className="mut lead">Nova finds your brokers by itself. Need something else? Search for it.</p>
      <form className="findbar" onSubmit={(e) => { e.preventDefault(); find(); }}>
        {ic("M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM21 21l-5-5")}
        <input value={q} onChange={(e) => { setQ(e.target.value); setFound(null); }} placeholder="Search a broker or research tool" aria-label="Search MCP servers" />
        {q && <button type="button" className="linkbtn" onClick={() => { setQ(""); setFound(null); }}>Clear</button>}
        <button className="btn primary" disabled={q.trim().length < 2 || searching}>{searching ? "Searching…" : "Search"}</button>
      </form>
      {err && <p className="err" role="alert">{err}</p>}
      {note && <p className="okmsg" role="status">{note}</p>}
      {text ? <>
        {mine.length > 0 && <Group title="You already have">{mine.map(server)}</Group>}
        {found ? <Group title="From the public MCP directory">{found.rows.length ? found.rows.map(offer) : <Row t={`Nothing found for "${found.q}"`} d="Try a shorter name." />}</Group>
          : !mine.length && <p className="mut">Press Search to look in the public MCP directory.</p>}
      </> : <>
        <Group title="Brokers">
          {brokers.map(server)}
          {!(checking && !brokers.length) && (data?.suggested ?? []).filter((x) => x.kind === "broker").map(offer)}
          {(!data || (checking && !brokers.length)) && <Row t={checking ? "Looking for your brokers…" : "Nova couldn't look for your brokers"} />}
        </Group>
        {research.length > 0 && <Group title="Research">{research.map(server)}</Group>}
        {extra.length > 0 && <Group title="Added by you">{extra.map(server)}</Group>}
        <div className="row" style={{ justifyContent: "space-between", gap: 16 }}><span className="mut" style={{ fontSize: 13 }} role="status">{checking ? <span className="row" style={{ gap: 8 }}><i className="spinner" aria-hidden="true" />Checking your connections</span> : "Nova can only look things up here. It can never place a trade."}</span><button className="btn" onClick={load} disabled={checking}>Check again</button></div>
      </>}
    </>
  );
}

function Accounts() {
  const [main, setMain] = useState<string | null>(null), links = useBrokers(), [connect, setConnect] = useState<string | null>(null);
  useEffect(() => { api.get<{ value: string | null }>("/v1/settings/main_broker").then((r) => setMain(r.value)).catch(() => {}); }, []);
  const pickMain = (id: string) => { setMain(id); api.put("/v1/settings/main_broker", { value: id }).catch(() => {}); };
  const accts = useData<Account[]>("/v1/accounts"), all = accts.data ?? [], open = all.filter((a) => a.tradable), current = open.find((a) => a.id === main)?.id ?? open[0]?.id;
  return <><Group title="Accounts">{all.map((a) => <Row key={a.id} t={a.label} d={`${a.kind === "paper" ? "Practice money" : a.broker} · ${a.base_ccy}`}>{!a.tradable ? <span className="pill">Never traded</span> : a.id === current ? <span className="pill acc">Ideas go here</span> : <button className="btn" onClick={() => pickMain(a.id)}>Use for ideas</button>}</Row>)}</Group>
    <section className="sgroup"><div className="lab">Real brokers</div><div className="card slist"><BrokerRows links={links} connect={setConnect} /></div></section><p className="mut">Nova only reads real accounts. Trading stays on paper for now.</p>
    {connect && <Connect id={connect} links={links} close={() => setConnect(null)} />}</>;
}

function SafetyLimits() {
  const lim = useData<Limits>("/v1/limits"), [l, setL] = useState<Limits | null>(null), [msg, setMsg] = useState<string | null>(null), [ask, setAsk] = useState(false);
  useEffect(() => { if (lim.data) setL(lim.data); }, [lim.data]);
  const keys = Object.keys(l ?? {}) as (keyof Limits)[], changed = !!l && !!lim.data && keys.some((k) => l[k] !== lim.data![k]), loosens = !!l && !!lim.data && keys.some((k) => l[k] > lim.data![k]);
  async function save() {
    if (loosens && !ask) { setAsk(true); return; }
    try { await api.put("/v1/limits", { ...l, confirmed: loosens }); setAsk(false); setMsg("Saved"); lim.reload(); } catch (e) { setMsg(cleanErr(e)); }
  }
  return <>{lim.error && <p className="err" role="alert">{lim.error}</p>}{l && <Group title="Limits"><LimitSliders value={l} onChange={(x) => { setL(x); setAsk(false); setMsg(null); }} />
      <div className={"srow" + (ask ? " ask" : "")}><span className={ask ? "" : "mut"} role="status">{ask ? "This lets Nova take more risk than before. Save it anyway?" : msg ?? "Checked in code before every order. Nova cannot change them."}</span>
        {changed && <button className="btn" onClick={() => { setL(lim.data); setAsk(false); }}>Undo</button>}{changed && <button className="btn primary" onClick={save}>{ask ? "Yes, save" : "Save"}</button>}</div></Group>}
    <Group title="Goal"><Row t="Long-term goal" d="Scroll to pick what you want to reach. Portfolio shows how far you are."><GoalSaver /></Row></Group></>;
}

type Strat = { id: string; name: string; kind: string; rule: string; trust: number };
function Strategies() {
  const list = useData<Strat[]>("/v1/strategies"), [off, setOff] = useState<string[]>([]), [err, setErr] = useState<string | null>(null);
  useEffect(() => { api.get<{ value: string[] | null }>("/v1/settings/ideas_off").then((r) => setOff(r.value ?? [])).catch(() => {}); }, []);
  const flip = async (id: string, on: boolean) => { const was = off, next = on ? off.filter((x) => x !== id) : [...off, id]; setOff(next); setErr(null); try { await api.put("/v1/settings/ideas_off", { value: next }); } catch (e) { setOff(was); setErr(cleanErr(e)); } };
  return <>{(err ?? list.error) && <p className="err" role="alert">{err ?? list.error}</p>}
    <Group title="Send me ideas from">{(list.data ?? []).filter((x) => x.kind === "signal").map((x) => <Row key={x.id} t={x.name} d={`${x.rule}${x.trust < 2 ? " Still being tested." : ""}`}><Toggle label={x.name} on={!off.includes(x.id)} onChange={(v) => flip(x.id, v)} /></Row>)}</Group>
    <Group title="Safety">{(list.data ?? []).filter((x) => x.kind === "rule").map((x) => <Row key={x.id} t={x.name} d={x.rule}><span className="pill up">Always on</span></Row>)}</Group>
    <p className="mut">Switching one off hides its waiting ideas. What you already approved stays.</p></>;
}

const Wait = () => <p className="mut" role="status">Opening the chart…</p>;
function ChartSettings() {
  const { p, set } = usePrefs(); if (!p) return <Wait />;
  const T = (t: string, k: PrefKey, on: boolean, d?: string) => <Row t={t} d={d}><Toggle label={t} on={on} onChange={(v) => set(k, v)} /></Row>;
  return <><Group title="Candles"><Row t="Chart type" d="For the chart you had open last"><Select label="Chart type" value={p.type} onChange={(v) => set("type", v)} options={p.types} /></Row>
      <Row t="Colours" d="Up and down">{p.custom && <button className="btn" onClick={() => set("colours")}>Reset</button>}<input type="color" className="swatch" aria-label="Colour for up" value={p.up.toLowerCase()} onChange={(e) => set("up", e.target.value)} /><input type="color" className="swatch" aria-label="Colour for down" value={p.down.toLowerCase()} onChange={(e) => set("down", e.target.value)} /></Row></Group>
    <Group title="Time and space"><Row t="Chart time"><Select label="Chart time" value={p.zones.some((z) => z.value === p.tz) ? p.tz : "exchange"} onChange={(v) => set("tz", v)} options={p.zones} /></Row>
      <Row t="Empty space on the right" d="Room to draw ahead"><Select label="Empty space on the right" value={String(p.future)} onChange={(v) => set("future", Number(v))} options={[...new Set([0, 10, 20, 50, 100, 200, p.future])].sort((a, b) => a - b).map((n) => ({ value: String(n), label: n ? `${n} bars` : "None" }))} /></Row>{T("Range buttons", "ranges", p.ranges, "1D to All, under the chart")}</Group>
    <Group title="Marks on the chart">{T("Earnings", "earnings", p.earnings)}{T("Dividends", "dividends", p.dividends)}{T("Stock splits", "splits", p.splits)}</Group>
    <Group title="Lists">{T("Company logos", "logos", p.logos, "From Financial Modeling Prep, which sees only the ticker")}</Group></>;
}

function NovaMcp() {
  const { p, set } = usePrefs(), [done, setDone] = useState(false); if (!p || p.mcp == null) return null;
  return <Group title="Other apps can use Nova"><Row t="Nova MCP" d="Lets Claude Code or Codex look at your open charts. It cannot trade or see your portfolio."><Toggle label="Nova MCP" on={p.mcp} onChange={(v) => set("mcp", v)} /></Row>
    {p.mcpText && <Row t="Setup text" d="Paste it into the MCP settings of your AI app"><button className="btn" onClick={() => navigator.clipboard.writeText(p.mcpText!).then(() => { setDone(true); setTimeout(() => setDone(false), 1800); }, () => {})}>{done ? "Copied" : "Copy"}</button></Row>}</Group>;
}

function ChartData({ go }: { go: Go }) {
  const { p, set } = usePrefs(), [sure, setSure] = useState(false); if (!p) return <Wait />;
  return <>{p.history && <Group title="Chart history"><Row t="Download older prices by itself" d="Big downloads ask first"><Toggle label="Download older prices by itself" on={p.history.auto} onChange={(v) => set("historyAuto", v)} /></Row>
      <Row t="Space on this Mac" d={sure ? "Delete all older prices? They can be downloaded again." : `${p.history.used} used`}>{sure ? <><button className="btn" onClick={() => setSure(false)}>Keep</button><button className="btn" onClick={() => { set("historyDelete"); setSure(false); }}>Yes, delete</button></> : <><button className="btn" onClick={() => setSure(true)}>Delete all</button><Select label="Space on this Mac" value={String(p.history.cap)} onChange={(v) => set("historyCap", Number(v))} options={[...new Set([...p.history.caps, p.history.cap])].sort((a, b) => a - b).map((n) => ({ value: String(n), label: `${n} GB` }))} /></>}</Row></Group>}
    <Group title="Backup"><Row t="Your setups" d="Layouts, watchlists, drawings and scripts in one file"><button className="btn" onClick={() => go("chart", { act: "settings" })}>Import</button><button className="btn" onClick={() => set("export")}>Export</button></Row></Group></>;
}

const EXAMPLES: [string, string][] = [
  ["My style", "I hold stocks for 2 to 6 weeks. I don't day trade and I never use options."],
  ["My goal", "I want to grow $40,000 to $60,000 in 3 years. A 15% drop is the most I can live with."],
  ["What I avoid", "Don't suggest tobacco, gambling or companies that lose money."],
  ["How to explain", "Explain it like I'm new to investing. Use short answers and say what could go wrong."],
  ["Before you suggest a buy", "First tell me if I already own something similar, and what I could sell instead."],
];

function Skills() {
  const s = useData<{ value: string | null }>("/v1/settings/system_prompt");
  const [v, setV] = useState("");
  const [msg, setMsg] = useState("");
  useEffect(() => { setV(s.data?.value ?? ""); }, [s.data]);
  const edit = (t: string) => { setV(t); setMsg(""); };
  const save = async () => { try { await api.put("/v1/settings/system_prompt", { value: v }); setMsg("Saved"); } catch (e) { setMsg(cleanErr(e)); } };
  return (
    <>
      <Group title="Tell Nova once. It remembers in every chat.">
        <textarea className="instr" value={v} onChange={(e) => edit(e.target.value)} placeholder="Write in your own words, or add an example below." aria-label="Your instructions" rows={7} />
        <div className="srow"><span className="mut" role="status">{msg || "These can't change your safety limits."}</span><button className="btn primary" onClick={save}>Save</button></div>
      </Group>
      <Group title="Examples you can use">
        {EXAMPLES.map(([t, x]) => { const has = v.includes(x); return <Row key={t} t={t} d={x}><button className="btn" disabled={has} onClick={() => edit(v.trim() ? `${v.trim()}\n${x}` : x)}>{has ? "Added" : "Add"}</button></Row>; })}
      </Group>
    </>
  );
}

function Notifications() {
  const p = useData<{ value: Record<string, boolean> | null }>("/v1/settings/notify_prefs");
  const prefs = { calls: true, fills: true, alerts: true, brief: true, speak: false, ...(p.data?.value ?? {}) };
  const set = async (k: string, v: boolean) => { await api.put("/v1/settings/notify_prefs", { value: { ...prefs, [k]: v } }); p.reload(); };
  return (
    <div>
      <Group title="Tell me about">
        {([["calls", "New ideas from Nova", "When a signal is worth acting on"], ["fills", "Orders", "When one fills or is rejected"], ["alerts", "Price alerts", "When a stock nears your exit"], ["brief", "Evening briefing", "When it is ready to read"], ["speak", "Speak while Nova is open", "Read alerts out loud"]] as const).map(([k, a, d]) => (
          <Row key={k} t={a} d={d}><Toggle label={a} on={!!prefs[k]} onChange={(v) => set(k, v)} /></Row>))}
      </Group>
    </div>
  );
}

function AccountTab({ user, onSignOut, ver }: { user: User; onSignOut: () => void; ver: string }) {
  return (
    <>
      <Group title="Profile">
        <Row t="Name"><b className="val">{user.name ?? "Not set"}</b></Row>
        <Row t="Email" d="Used only to sign in"><b className="val">{user.email ?? "Not set"}</b></Row>
        <Row t="Signed in with"><b className="val">{user.provider === "local" ? "No account" : cap(user.provider)}</b></Row>
        {user.provider === "email" && <ChangePassword />}
      </Group>
      <Group title="This Mac">
        <Row t="Data"><b className="val">Stored on this Mac</b></Row>
        <Row t="Version"><b className="val">{ver}</b></Row>
        <Row t="Sign out" d="Your portfolio stays on this Mac"><button className="btn" onClick={onSignOut}>Sign out</button></Row>
      </Group>
    </>
  );
}

function ChangePassword() {
  const [pw, setPw] = useState("");
  const [msg, setMsg] = useState("");
  return (
    <div className="srow"><div className="tx"><b>Password</b></div>
      <input type="password" value={pw} onChange={(e) => setPw(e.target.value)} placeholder="New password (8+ characters)" aria-label="New password" style={{ width: 230 }} />
      <button className="btn" disabled={pw.length < 8} onClick={async () => { try { await window.nova.updatePassword(pw); setPw(""); setMsg("Changed"); } catch (e) { setMsg(cleanErr(e)); } }}>Change</button>
      {msg && <span className="mut" style={{ fontSize: 12 }}>{msg}</span>}
    </div>
  );
}
