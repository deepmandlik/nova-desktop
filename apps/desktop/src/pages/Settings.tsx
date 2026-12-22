import { useEffect, useRef, useState } from "react";
import { Account, api, cleanErr, errCode, Limits, McpRow, Note, User, useData } from "../api";
import { ClaudeConnect } from "../components/ClaudeConnect";
import { ThemeSwitch, Toggle } from "../components/ui";

const NAV: [string, string, string][] = [
  ["general", "General", "M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M14 4v4M8 10v4M16 16v4"],
  ["brain", "AI and voice", "M12 3a4 4 0 0 1 4 4v1a3 3 0 0 1 2 5 3 3 0 0 1-3 5h-1v2h-4v-2H9a3 3 0 0 1-3-5 3 3 0 0 1 2-5V7a4 4 0 0 1 4-4z"],
  ["tools", "Tools (MCP)", "M14 7l3-3 3 3-3 3zM4 20l9-9M7 4l2 5-5-2z"],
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
          {tab === "brokers" && <Brokers />}
          {tab === "tools" && <Tools />}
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
        <Row t="Zoom" d="Make text and controls bigger or smaller."><select value={zoom} onChange={(e) => setZoom(e.target.value)} aria-label="Zoom">{["90", "100", "110", "125"].map((z) => <option key={z} value={z}>{z}%</option>)}</select></Row>
        <Row t="Language" d="More languages later."><select disabled aria-label="Language"><option>English</option></select></Row>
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
      <Row t="Portfolio, orders and keys" d="In a SQLite database on this Mac. Never uploaded."><span className="pill up">On this Mac</span></Row>
      <Row t="Account" d="Name and email only, in Nova's sign-in service."><span className="pill">Cloud</span></Row>
      <Row t="Broker keys" d="Stored in the macOS Keychain."><span className="pill up">Keychain</span></Row>
      <Row t="Activity log" d="Every plan, check and order. Can't be edited."><span className="pill acc">Append-only</span></Row>
    </Group>
  );
}

function Brain() {
  const [model, setModel] = useState(() => localStorage.getItem("talk.model") ?? "default");
  const [speak, setSpeak] = useState(() => localStorage.getItem("voice.speak") === "1");
  const pick = (m: string) => { setModel(m); localStorage.setItem("talk.model", m); };
  return (
    <>
      <Group title="Claude Code">
        <ClaudeConnect />
      </Group>
      <Group title="Brain">
        <Row t="Model" d="Used for briefings, plans and chat. You can also switch it in Talk.">
          <select value={model} onChange={(e) => pick(e.target.value)} aria-label="Model">
            {[["default", "Claude Code default"], ["opus", "Opus · deepest"], ["sonnet", "Sonnet · balanced"], ["haiku", "Haiku · fastest"]].map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select></Row>
        <Row t="If Claude Code is unavailable" d="Fall back to an Anthropic API key in the Keychain"><span className="mut">Coming later</span></Row>
        <Row t="Orders always need your click" d="Nova can only propose. Set in code, not in prompts"><span className="pill up">Always on</span></Row>
      </Group>
      <Group title="Voice">
        <Row t="Push to talk" d="Hold to speak to Nova from anywhere in the app"><kbd style={{ border: "1px solid var(--line)", borderRadius: 6, padding: "2px 10px", fontSize: 12.5 }}>Space</kbd></Row>
        <Row t="Speak answers aloud" d="Short replies only; long answers stay on screen"><Toggle on={speak} onChange={(v) => { setSpeak(v); localStorage.setItem("voice.speak", v ? "1" : "0"); }} label="Speak answers aloud" /></Row>
      </Group>
      <Group title="Other brains">
        {[["Codex", "Sign in with ChatGPT through Codex"], ["Local model", "Ollama or LM Studio on this Mac"], ["API key", "Anthropic, OpenAI, Gemini or OpenRouter"]].map(([a, b]) => (
          <div key={a} className="srow" style={{ minHeight: 56 }}><span><b style={{ fontWeight: 600 }}>{a}</b><div className="mut" style={{ fontSize: 12.5 }}>{b}</div></span><span className="mut">Coming later</span></div>))}
      </Group>
    </>
  );
}

function Research() {
  return (
    <Group title="Sources">
      {[["Nova Research", "Filings and news · built in", "Coming in 0.1"], ["Financial Modeling Prep", "Targets, ratings · API key", "Not set"], ["Alpha Vantage", "Prices and news · API key", "Not set"]].map(([a, b, c]) => (
        <div key={a} className="srow" style={{ minHeight: 56 }}><span><b style={{ fontWeight: 600 }}>{a}</b><div className="mut" style={{ fontSize: 12.5 }}>{b}</div></span><span className="mut">{c}</span></div>))}
    </Group>
  );
}

const MCP_STATE: Record<string, [string, string, string]> = {
  connected: ["Connected", "up", ""], needs_auth: ["Needs sign-in", "warn", "Sign in again in Claude Code."], pending: ["Needs approval", "warn", "Approve it in Claude Code."],
  failed: ["Failed", "down", "It could not start."], disabled: ["Turned off", "", "Turned off in Claude Code."], not_checked: ["Not checked", "", ""],
};
// Plugin servers are called "plugin:<plugin>:<server>".
const nice = (m: McpRow) => (m.source === "plugin" ? m.name.split(":").pop()! : m.name);
const place = (m: McpRow) => (m.source === "plugin" ? `From the ${m.name.split(":")[1] ?? ""} plugin` : m.source === "local" ? "Added for one folder only" : "From your Claude account");

/** Every MCP server on this Mac with its live status. Names appear at once; the health check fills in after. */
function Tools() {
  const [rows, setRows] = useState<McpRow[]>([]);
  const [checking, setChecking] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [use, setUse] = useState<string[]>([]);
  const run = useRef(0);
  async function load() {
    const id = ++run.current; let full = false;
    setChecking(true); setErr(null);
    api.get<McpRow[]>("/v1/claude/mcp?check=false").then((r) => { if (id === run.current && !full) setRows(r); }).catch(() => {});
    try { const r = await api.get<McpRow[]>("/v1/claude/mcp"); full = true; if (id === run.current) setRows(r); }
    catch (e) { if (id === run.current) setErr(errCode(e).message); }
    finally { if (id === run.current) setChecking(false); }
  }
  useEffect(() => {
    load();
    api.get<{ value: string[] | null }>("/v1/settings/mcp_use").then((r) => setUse(r.value ?? [])).catch(() => {});
    return () => { run.current = -1; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  async function flip(name: string) {
    const was = use, next = use.includes(name) ? use.filter((x) => x !== name) : [...use, name];
    setUse(next); setErr(null);
    try { await api.put("/v1/settings/mcp_use", { value: next }); } catch (e) { setUse(was); setErr(cleanErr(e)); }
  }
  const others = rows.filter((m) => !m.is_nova), mine = others.filter((m) => m.usable), rest = others.filter((m) => !m.usable);
  const status = (m: McpRow) => { const [t, c] = checking && m.state === "not_checked" ? ["Checking…", ""] : MCP_STATE[m.state] ?? [m.status, ""]; return <span className={"pill " + c}>{t}</span>; };
  const where = (m: McpRow) => (m.transport === "http" ? "Remote" : "On this Mac");
  return (
    <>
      <Group title="Built in">
        <Row t="Nova" d="Your portfolio, plans and limits. It can read and suggest, never trade."><span className="pill up">Always on</span></Row>
      </Group>
      <Group title={mine.length ? `Your MCP servers, ${mine.filter((m) => use.includes(m.name)).length} of ${mine.length} on` : "Your MCP servers"}>
        {mine.map((m) => <Row key={m.name} t={m.name} d={[where(m), MCP_STATE[m.state]?.[2]].filter(Boolean).join(". ")}>{status(m)}<Toggle on={use.includes(m.name)} onChange={() => flip(m.name)} label={`Let Nova use ${m.name}`} /></Row>)}
        {!mine.length && <Row t={checking ? "Looking for your servers…" : "No servers yet"} d={checking ? undefined : "Add one in Claude Code with: claude mcp add --scope user"} />}
        {err && <div className="srow"><span className="err" role="alert">Couldn't check them: {err}</span></div>}
        <div className="srow"><span className="mut" style={{ fontSize: 13 }} role="status">{checking ? <span className="row" style={{ gap: 8 }}><i className="spinner" aria-hidden="true" />Checking each server. This can take a minute.</span> : "Turn on only what you need. Chats stay faster."}</span><button className="btn" onClick={load} disabled={checking}>Check again</button></div>
      </Group>
      {rest.length > 0 && <Group title="In Claude, but not usable by Nova">
        {rest.map((m) => <Row key={m.source + m.name} t={nice(m)} d={`${place(m)}. ${where(m)}`}>{status(m)}</Row>)}
      </Group>}
      <p className="mut" style={{ fontSize: 12.5 }}>No tool can place a trade through Nova. You always approve it yourself.</p>
    </>
  );
}

function Brokers() {
  const [main, setMain] = useState<string | null>(null);
  useEffect(() => { api.get<{ value: string | null }>("/v1/settings/main_broker").then((r) => setMain(r.value)).catch(() => {}); }, []);
  const pickMain = (id: string) => { setMain(id); api.put("/v1/settings/main_broker", { value: id }).catch(() => {}); };
  const accts = useData<Account[]>("/v1/accounts");
  const lim = useData<Limits>("/v1/limits");
  const [l, setL] = useState<Limits | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => { if (lim.data) setL(lim.data); }, [lim.data]);
  async function save() {
    if (!l || !lim.data) return;
    const loosens = (Object.keys(l) as (keyof Limits)[]).some((k) => l[k] > lim.data![k]);
    if (loosens && !window.confirm("You are loosening a safety limit. Continue?")) return;
    try { await api.put("/v1/limits", { ...l, confirmed: loosens }); setMsg("Saved"); lim.reload(); } catch (e) { setMsg((e as Error).message); }
  }
  const rows: [keyof Limits, string][] = [["position_pct", "Most in one stock"], ["risk_pct", "Risk per trade"], ["open_risk_pct", "Risk across all trades"], ["daily_loss_pct", "Daily loss stop"], ["dd_halt_pct", "Pause on drawdown"]];
  return (
    <>
      <Group title="Main broker">
        <div className="srow"><span>Trade plans go to<div className="mut" style={{ fontSize: 12.5 }}>Nova drafts every plan for this account. </div></span>
          <select value={main ?? (accts.data ?? []).find((a) => a.tradable)?.id ?? ""} onChange={(e) => pickMain(e.target.value)} aria-label="Main broker">
            {(accts.data ?? []).filter((a) => a.tradable).map((a) => <option key={a.id} value={a.id}>{a.label} · {a.broker}</option>)}
          </select></div>
      </Group>
      <Group title="Accounts">
        {(accts.data ?? []).map((a) => (
          <div key={a.id} className="srow" style={{ minHeight: 56 }}><span><b style={{ fontWeight: 600 }}>{a.label}</b><div className="mut" style={{ fontSize: 12.5 }}>{a.broker} · {a.base_ccy}</div></span>
            <span className={"pill " + (a.kind === "paper" ? "acc" : "warn")}>{a.kind}</span>{!a.tradable && <span className="pill down">Nova never trades</span>}</div>))}
        <div className="srow"><span className="mut">Interactive Brokers (Client Portal) and Alpaca connect here in 0.1. Keys go to the macOS Keychain.</span></div>
      </Group>
      {l && <Group title="Safety limits, checked in code before every order">
        {rows.map(([k, a]) => (
          <div key={k} className="srow"><span>{a}</span><input type="number" step="0.25" min="0" value={l[k]} onChange={(e) => setL({ ...l, [k]: Number(e.target.value) })} aria-label={a} style={{ width: 80, height: 30, borderRadius: 6, border: "1px solid var(--line)", background: "var(--card)", padding: "0 8px", textAlign: "right" }} /><span className="mut">%</span></div>))}
        <div className="srow"><span className="mut">{msg}</span><button className="btn primary" onClick={save}>Save limits</button></div>
      </Group>}
    </>
  );
}

function Skills() {
  const s = useData<{ value: string | null }>("/v1/settings/system_prompt");
  const [v, setV] = useState("");
  const [saved, setSaved] = useState(false);
  useEffect(() => { setV(s.data?.value ?? ""); }, [s.data]);
  return (
    <Group title="Added to every chat">
      <textarea value={v} onChange={(e) => { setV(e.target.value); setSaved(false); }} placeholder="e.g. I prefer swing trades of 2–6 weeks. Never suggest options." rows={10} style={{ width: "100%", border: 0, padding: 16, background: "transparent", resize: "vertical", outline: "none" }} />
      <div className="srow"><span className="mut">Prompts can't change limits or which accounts Nova may trade.</span><button className="btn primary" onClick={async () => { await api.put("/v1/settings/system_prompt", { value: v }); setSaved(true); }}>{saved ? "Saved" : "Save"}</button></div>
    </Group>
  );
}

function Notifications() {
  const n = useData<Note[]>("/v1/notifications");
  const p = useData<{ value: Record<string, boolean> | null }>("/v1/settings/notify_prefs");
  const prefs = { calls: true, fills: true, alerts: true, brief: true, speak: false, ...(p.data?.value ?? {}) };
  const set = async (k: string, v: boolean) => { await api.put("/v1/settings/notify_prefs", { value: { ...prefs, [k]: v } }); p.reload(); };
  return (
    <div>
      <Group title="Recent">
        {(n.data ?? []).map((x) => <div key={x.id} className="srow" style={{ minHeight: 56, background: x.read ? "transparent" : "var(--accent-soft)" }}><span><b style={{ fontWeight: 600 }}>{x.title}</b><div className="mut" style={{ fontSize: 12.5 }}>{x.body}</div></span><span className="mut" style={{ fontSize: 12 }}>{new Date(x.ts).toLocaleDateString()}</span></div>)}
        <div className="srow"><span /><button className="btn" onClick={async () => { await api.post("/v1/notifications/read"); n.reload(); }}>Mark all read</button></div>
      </Group>
      <Group title="Tell me about">
        {([["calls", "New plans from Nova"], ["fills", "Fills and rejects"], ["alerts", "Price alerts and near-stop"], ["brief", "Briefing ready"], ["speak", "Speak while Nova is open"]] as const).map(([k, a]) => (
          <div key={k} className="srow"><span>{a}</span><Toggle label={a} on={!!prefs[k]} onChange={(v) => set(k, v)} /></div>))}
      </Group>
    </div>
  );
}

function AccountTab({ user, onSignOut, ver }: { user: User; onSignOut: () => void; ver: string }) {
  return (
    <Group title="Profile">
      <div className="srow"><span className="mut">Name</span><span>{user.name ?? "—"}</span></div>
      <div className="srow"><span className="mut">Email</span><span>{user.email ?? "—"}</span></div>
      <div className="srow"><span className="mut">Signed in with</span><span style={{ textTransform: "capitalize" }}>{user.provider}</span></div>
      {user.provider === "email" && <ChangePassword />}
      <div className="srow"><span className="mut">Data</span><span>Stored on this Mac (SQLite)</span></div>
      <div className="srow"><span className="mut">Version</span><span>Nova {ver}</span></div>
      <div className="srow"><span /><button className="btn" onClick={onSignOut}>Sign out</button></div>
    </Group>
  );
}

function ChangePassword() {
  const [pw, setPw] = useState("");
  const [msg, setMsg] = useState("");
  return (
    <div className="srow"><span className="mut">Password</span>
      <input type="password" value={pw} onChange={(e) => setPw(e.target.value)} placeholder="New password (8+ characters)" aria-label="New password" style={{ height: 30, borderRadius: 6, border: "1px solid var(--line)", background: "var(--card)", padding: "0 8px", width: 220 }} />
      <button className="btn" disabled={pw.length < 8} onClick={async () => { try { await window.nova.updatePassword(pw); setPw(""); setMsg("Changed"); } catch (e) { setMsg(cleanErr(e)); } }}>Change</button>
      {msg && <span className="mut" style={{ fontSize: 12 }}>{msg}</span>}
    </div>
  );
}
