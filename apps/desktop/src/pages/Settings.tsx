import { useEffect, useState } from "react";
import { Account, api, cleanErr, Limits, Note, User, useData } from "../api";
import { Toggle } from "../components/ui";

const NAV: [string, string, string][] = [
  ["general", "General", "M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M14 4v4M8 10v4M16 16v4"],
  ["brain", "AI & voice", "M12 3a4 4 0 0 1 4 4v1a3 3 0 0 1 2 5 3 3 0 0 1-3 5h-1v2h-4v-2H9a3 3 0 0 1-3-5 3 3 0 0 1 2-5V7a4 4 0 0 1 4-4z"],
  ["brokers", "Brokers & limits", "M3 10h18M5 10v8M10 10v8M14 10v8M19 10v8M3 20h18M12 3l9 5H3z"],
  ["research", "Research sources", "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM21 21l-5-5"],
  ["skills", "Prompt & skills", "M4 4h16v12H8l-4 4z"],
];
const NAV2: [string, string, string][] = [
  ["account", "Account", "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0"],
  ["notifications", "Notifications", "M6 8a6 6 0 1 1 12 0c0 7 3 8 3 8H3s3-1 3-8M10 21h4"],
  ["privacy", "Data & privacy", "M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"],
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
        <Row t="Theme" d="Light is bright and calm. Dark is warm charcoal."><select value={theme} onChange={(e) => setTheme(e.target.value)} aria-label="Theme"><option value="light">Light</option><option value="dark">Dark</option></select></Row>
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
      <Row t="Audit log" d="Every proposal, check and order. Can't be edited."><span className="pill acc">Append-only</span></Row>
    </Group>
  );
}

function Brain() {
  const det = useData<{ kind: string; installed: boolean; path: string | null }[]>("/v1/brain/detect");
  const cur = useData<{ value: { kind: string } | null }>("/v1/settings/brain");
  const [kind, setKind] = useState<string>();
  useEffect(() => { if (cur.data?.value) setKind(cur.data.value.kind); }, [cur.data]);
  const names: Record<string, [string, string]> = { "claude-code": ["Claude Code", "Your Claude login on this Mac · no API key"], codex: ["Codex", "Sign in with ChatGPT through Codex"], hermes: ["Hermes Agent", "Self-learning · needs an API key or local model"], local: ["Local model", "Ollama or LM Studio on this Mac"] };
  const pick = async (k: string) => { setKind(k); await api.put("/v1/settings/brain", { value: { kind: k } }); };
  return (
    <Group title="Choose Nova’s brain">
      {(det.data ?? []).map((d) => (
        <label key={d.kind} className="srow" style={{ cursor: "pointer", minHeight: 58 }}>
          <input type="radio" name="brain" checked={kind === d.kind} onChange={() => pick(d.kind)} style={{ accentColor: "var(--accent)" }} />
          <span><b style={{ fontWeight: 600 }}>{names[d.kind]?.[0] ?? d.kind}</b><div className="mut" style={{ fontSize: 12.5 }}>{names[d.kind]?.[1]}</div></span>
          <span className={d.installed ? "up" : "mut"} style={{ fontSize: 12.5 }}>{d.installed ? "Found" : "Not installed"}</span>
        </label>))}
    </Group>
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

function Brokers() {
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
  const rows: [keyof Limits, string][] = [["position_pct", "Largest position"], ["risk_pct", "Risk per trade"], ["open_risk_pct", "Open risk"], ["daily_loss_pct", "Daily loss halt"], ["dd_halt_pct", "Drawdown halt"]];
  return (
    <>
      <Group title="Accounts">
        {(accts.data ?? []).map((a) => (
          <div key={a.id} className="srow" style={{ minHeight: 56 }}><span><b style={{ fontWeight: 600 }}>{a.label}</b><div className="mut" style={{ fontSize: 12.5 }}>{a.broker} · {a.base_ccy}</div></span>
            <span className={"pill " + (a.kind === "paper" ? "acc" : "warn")}>{a.kind}</span>{!a.tradable && <span className="pill down">Nova never trades</span>}</div>))}
        <div className="srow"><span className="mut">Interactive Brokers (Client Portal) and Alpaca connect here in 0.1. Keys go to the macOS Keychain.</span></div>
      </Group>
      {l && <Group title="Hard limits · checked in code before every order">
        {rows.map(([k, a]) => (
          <div key={k} className="srow"><span>{a}</span><input type="number" step="0.25" min="0" value={l[k]} onChange={(e) => setL({ ...l, [k]: Number(e.target.value) })} aria-label={a} style={{ width: 80, height: 30, borderRadius: 6, border: "1px solid var(--line)", background: "var(--bg)", padding: "0 8px", textAlign: "right" }} /><span className="mut">%</span></div>))}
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
    <Group title="System prompt · added to every conversation">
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
        {([["calls", "New calls from Nova"], ["fills", "Fills and rejects"], ["alerts", "Price alerts and near-stop"], ["brief", "Briefing ready"], ["speak", "Speak while Nova is open"]] as const).map(([k, a]) => (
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
      <input type="password" value={pw} onChange={(e) => setPw(e.target.value)} placeholder="New password (8+ characters)" aria-label="New password" style={{ height: 30, borderRadius: 6, border: "1px solid var(--line)", background: "var(--bg)", padding: "0 8px", width: 220 }} />
      <button className="btn" disabled={pw.length < 8} onClick={async () => { try { await window.nova.updatePassword(pw); setPw(""); setMsg("Changed"); } catch (e) { setMsg(cleanErr(e)); } }}>Change</button>
      {msg && <span className="mut" style={{ fontSize: 12 }}>{msg}</span>}
    </div>
  );
}
