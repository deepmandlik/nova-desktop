import { useEffect, useRef, useState } from "react";
import { GoalSaver } from "../components/Goal";
import { LimitSliders } from "../components/LimitSliders";
import { Account, api, Brain as BrainChoice, BrainTest, cap, cleanErr, errCode, Limits, McpFound, McpList, McpRow, Provider, User, useData } from "../api";
import { brainName, BrainPicker } from "../components/BrainPicker";
import { ModelSelect, Select } from "../components/Select";
import { ThemeSwitch, Toggle } from "../components/ui";
import { novaVoice, say, setVoiceOn, voiceOn, voices, VoiceStatus, voiceStatus } from "../voice";

const NAV: [string, string, string][] = [
  ["general", "General", "M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M14 4v4M8 10v4M16 16v4"],
  ["brain", "AI and voice", "M12 3a4 4 0 0 1 4 4v1a3 3 0 0 1 2 5 3 3 0 0 1-3 5h-1v2h-4v-2H9a3 3 0 0 1-3-5 3 3 0 0 1 2-5V7a4 4 0 0 1 4-4z"],
  ["tools", "MCP", "M14 7l3-3 3 3-3 3zM4 20l9-9M7 4l2 5-5-2z"],
  ["brokers", "Brokers and limits", "M3 10h18M5 10v8M10 10v8M14 10v8M19 10v8M3 20h18M12 3l9 5H3z"],
  ["research", "Research sources", "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM21 21l-5-5"],
  ["skills", "Your instructions", "M4 4h16v12H8l-4 4z"],
];
const NAV2: [string, string, string][] = [
  ["account", "Account", "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0"],
  ["notifications", "Notifications", "M6 8a6 6 0 1 1 12 0c0 7 3 8 3 8H3s3-1 3-8M10 21h4"],
  ["privacy", "Privacy", "M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"],
];
const ic = (d: string) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>;

/** One Flow-style group: a quiet label and a card of rows. */
function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return <section className="sgroup"><div className="lab">{title}</div><div className="card">{children}</div></section>;
}
function Row({ t, d, children }: { t: string; d?: React.ReactNode; children?: React.ReactNode }) {
  return <div className="srow"><div className="tx"><b>{t}</b>{d && <span>{d}</span>}</div>{children}</div>;
}

export function Settings({ tab, setTab, onClose, user, theme, setTheme, onSignOut }: {
  tab: string; setTab: (t: string) => void; onClose: () => void; user: User; theme: string; setTheme: (t: string) => void; onSignOut: () => void;
}) {
  const [ver, setVer] = useState("");
  useEffect(() => { window.nova.version().then(setVer).catch(() => {}); }, []);
  const title = [...NAV, ...NAV2].find(([k]) => k === tab)?.[1] ?? "Settings";
  return (
    <div className="modal-back" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-modal="true" aria-label="Settings">
        <nav className="mnav">
          <h5>SETTINGS</h5>
          {NAV.map(([k, l, d]) => <button key={k} className={tab === k ? "on" : ""} onClick={() => setTab(k)}>{ic(d)}{l}</button>)}
          <h5>ACCOUNT</h5>
          {NAV2.map(([k, l, d]) => <button key={k} className={tab === k ? "on" : ""} onClick={() => setTab(k)}>{ic(d)}{l}</button>)}
          <div className="foot"><span>Nova v{ver}</span><span className="pill acc">Paper</span></div>
        </nav>
        <div className="mbody">
          <button className="ib close" onClick={onClose} aria-label="Close settings">{ic("M6 6l12 12M18 6L6 18")}</button>
          <h2 className="t">{title}</h2>
          {tab === "general" && <General theme={theme} setTheme={setTheme} />}
          {tab === "brain" && <Brain />}
          {tab === "research" && <Research />}
          {tab === "brokers" && <Brokers openMcp={() => setTab("tools")} />}
          {tab === "tools" && <Mcp />}
          {tab === "skills" && <Skills />}
          {tab === "notifications" && <Notifications />}
          {tab === "account" && <AccountTab user={user} onSignOut={onSignOut} ver={ver} />}
          {tab === "privacy" && <Privacy />}
        </div>
      </div>
    </div>
  );
}

function General({ theme, setTheme }: { theme: string; setTheme: (t: string) => void }) {
  const [zoom, setZoom] = useState(() => localStorage.getItem("zoom") ?? "100");
  useEffect(() => { (document.body.style as CSSStyleDeclaration & { zoom: string }).zoom = `${Number(zoom) / 100}`; localStorage.setItem("zoom", zoom); }, [zoom]);
  return (
    <>
      <Group title="Appearance">
        <Row t="Theme" d="Light is warm paper. Dark is soft charcoal."><ThemeSwitch theme={theme} setTheme={setTheme} /></Row>
        <Row t="Zoom" d="Make text and controls bigger or smaller."><Select label="Zoom" value={zoom} onChange={setZoom} options={["90", "100", "110", "125"].map((z) => ({ value: z, label: `${z}%` }))} /></Row>
        <Row t="Language" d="More languages later."><Select label="Language" value="en" onChange={() => {}} disabled options={[{ value: "en", label: "English" }]} /></Row>
      </Group>
      <Group title="Shortcuts">
        <Row t="Hide or show the sidebar"><span className="pill">⌘ \</span></Row>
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
    <Group title="Voice">
      <Row t="Voice mode" d="Nova reads its answers aloud in Talk. Long answers are cut short."><Toggle on={on} onChange={(v) => { setOn(v); setVoiceOn(v); }} label="Voice mode" /></Row>
      {st && !have && <Row t="Nova's own voice" d={st.busy ? `Downloading. ${size(st.got)} of ${size(all)}.` : st.error ?? `Sounds natural and hears you in Talk and on the chart. ${size(st.left)}, downloaded once. It runs on this Mac, so your voice never leaves it.`}>
        <button className="btn primary" onClick={async () => { await api.post(st.busy ? "/v1/voice/stop" : "/v1/voice/download").catch(() => {}); look(); }}>{st.busy ? "Stop" : st.error ? "Try again" : "Download"}</button></Row>}
      {st?.voice && <Row t="Nova's voice" d="Made on this Mac. Works offline. Voice by Supertone (OpenRAIL-M: not for deceiving people or breaking the law). Listening by NVIDIA Parakeet (CC BY 4.0).">
        <button className="btn" onClick={() => say("Hey, I'm Nova. Let's look at the chart together, and I'll show you what I see.")}>Play</button>
        <Select label="Nova's voice" value={mine} onChange={(v) => { setMine(v); localStorage.setItem("voice.nova", v); }} options={[...st.voices.map((v) => ({ value: v.id, label: v.name, note: v.note })), { value: "mac", label: "Mac voice", note: "Comes with macOS" }]} /></Row>}
      {mac && <Row t={st?.voice ? "Mac voice" : "Nova's voice"} d="These voices come with your Mac and work offline.">
        <button className="btn" disabled={!list.length} onClick={() => say("Hi, I'm Nova. Your portfolio is on track today.")}>Play</button>
        <Select label={st?.voice ? "Mac voice" : "Nova's voice"} value={cur} disabled={!list.length} onChange={(v) => { setName(v); localStorage.setItem("voice.name", v); }} options={list.length ? list.map((v) => ({ value: v.voiceURI, label: v.name.replace(/ \(English.*\)$/, ""), note: ACCENT[v.lang] ?? v.lang })) : [{ value: "", label: "No voices found" }]} /></Row>}
      <Row t="Speed"><Select label="Speed" value={rate} onChange={(v) => { setRate(v); localStorage.setItem("voice.rate", v); }} options={SPEEDS} /></Row>
      <Row t="Talk to Nova by voice" d="Press the red microphone in Talk or on the chart, or hold Space while you speak."><span className="pill">On this Mac</span></Row>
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
        {b && <Row t="Model" d="Used when you talk to Nova. You can also switch it in Talk."><ModelSelect key={`${b.kind}${b.provider}`} /></Row>}
        {b?.kind === "key" && <Row t="Your key" d="Locked with the macOS Keychain. Only Nova on this Mac can read it."><button className="btn" onClick={async () => { try { await window.nova.dropKey(b.provider!); cur.reload(); provs.reload(); } catch (e) { setErr(errCode(e).message); } }}>Remove key</button></Row>}
        <Row t="Orders always need your click" d="Nova can only suggest. This is set in code, not in prompts."><span className="pill up">Always on</span></Row>
      </Group>
      <Voice />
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
      <p className="mut lead">Nova cannot read any of these yet. Until one is connected, Research and the ideas run on sample data.</p>
      <Group title="Sources">
        {[["Nova Research", "Filings and news, built in"], ["Alpha Vantage", "Prices and news, needs an API key"], ["Financial Modeling Prep", "Price targets and ratings, needs an API key"]].map(([a, b]) => <Row key={a} t={a} d={b}><span className="pill">Not ready yet</span></Row>)}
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

function Brokers({ openMcp }: { openMcp: () => void }) {
  const [main, setMain] = useState<string | null>(null);
  useEffect(() => { api.get<{ value: string | null }>("/v1/settings/main_broker").then((r) => setMain(r.value)).catch(() => {}); }, []);
  const pickMain = (id: string) => { setMain(id); api.put("/v1/settings/main_broker", { value: id }).catch(() => {}); };
  const accts = useData<Account[]>("/v1/accounts");
  const open = (accts.data ?? []).filter((a) => a.tradable);
  const current = open.find((a) => a.id === main)?.id ?? open[0]?.id;
  const lim = useData<Limits>("/v1/limits");
  const [l, setL] = useState<Limits | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => { if (lim.data) setL(lim.data); }, [lim.data]);
  const [ask, setAsk] = useState(false);
  const keys = Object.keys(l ?? {}) as (keyof Limits)[];
  const changed = !!l && !!lim.data && keys.some((k) => l[k] !== lim.data![k]), loosens = !!l && !!lim.data && keys.some((k) => l[k] > lim.data![k]);
  async function save() {
    if (loosens && !ask) { setAsk(true); return; }
    try { await api.put("/v1/limits", { ...l, confirmed: loosens }); setAsk(false); setMsg("Saved"); lim.reload(); } catch (e) { setMsg(cleanErr(e)); }
  }
  return (
    <>
      <Group title="Accounts">
        {open.map((a) => (
          <Row key={a.id} t={a.label} d={`${a.kind === "paper" ? "Practice money" : a.broker} · ${a.base_ccy}`}>
            {a.id === current ? <span className="pill up">Ideas go here</span> : <button className="btn" onClick={() => pickMain(a.id)}>Use for ideas</button>}
          </Row>))}
        <Row t="Your real broker" d="Let Nova look at IBKR, INDmoney, Zerodha or Dhan. Trading stays on paper for now."><button className="btn" onClick={openMcp}>Connect</button></Row>
      </Group>
      <Group title="Your goal"><Row t="Long-term goal" d="Scroll to pick what you want to reach. Home shows how far you are."><GoalSaver /></Row></Group>
      {l && <Group title="Safety limits">
        <LimitSliders value={l} onChange={(x) => { setL(x); setAsk(false); setMsg(null); }} />
        <div className={"srow" + (ask ? " ask" : "")}><span className={ask ? "" : "mut"} role="status">{ask ? "This lets Nova take more risk than before. Save it anyway?" : msg ?? "Checked in code before every order. Nova cannot change them."}</span>
          {changed && <button className="btn" onClick={() => { setL(lim.data); setAsk(false); }}>Undo</button>}
          {changed && <button className="btn primary" onClick={save}>{ask ? "Yes, save" : "Save"}</button>}</div>
      </Group>}
    </>
  );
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
      <p className="mut lead">Tell Nova about you once, and it remembers in every chat.</p>
      <Group title="About you">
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
