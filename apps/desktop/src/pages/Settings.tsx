import { useEffect, useState } from "react";
import { Account, api, cleanErr, Limits, Note, User, useData } from "../api";
import { Header, Tabs, Toggle } from "../components/ui";

type T = "brain" | "research" | "brokers" | "skills" | "notifications" | "account";

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return <div style={{ display: "flex", flexDirection: "column", gap: 6 }}><span className="mut" style={{ fontSize: 12, fontWeight: 600, paddingLeft: 4 }}>{title}</span><div className="card">{children}</div></div>;
}

export function Settings({ user, onSignOut }: { user: User; onSignOut: () => void }) {
  const [tab, setTab] = useState<T>("brain");
  return (
    <>
      <Header title="Settings" />
      <Tabs tabs={[["brain", "Brain & voice"], ["research", "Research sources"], ["brokers", "Brokers & limits"], ["skills", "Prompt & skills"], ["notifications", "Notifications"], ["account", "Account"]]} value={tab} onChange={setTab} />
      <div className="page" style={{ maxWidth: 980 }}>
        {tab === "brain" && <Brain />}
        {tab === "research" && <Research />}
        {tab === "brokers" && <Brokers />}
        {tab === "skills" && <Skills />}
        {tab === "notifications" && <Notifications />}
        {tab === "account" && <AccountTab user={user} onSignOut={onSignOut} />}
      </div>
    </>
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
    <Group title="BRAIN">
      {(det.data ?? []).map((d) => (
        <label key={d.kind} className="setrow" style={{ cursor: "pointer", minHeight: 58 }}>
          <input type="radio" name="brain" checked={kind === d.kind} onChange={() => pick(d.kind)} style={{ accentColor: "var(--accent)" }} />
          <span><b style={{ fontWeight: 600 }}>{names[d.kind]?.[0] ?? d.kind}</b><div className="mut" style={{ fontSize: 12.5 }}>{names[d.kind]?.[1]}</div></span>
          <span className={d.installed ? "up" : "mut"} style={{ fontSize: 12.5 }}>{d.installed ? "Found" : "Not installed"}</span>
        </label>))}
    </Group>
  );
}

function Research() {
  return (
    <Group title="SOURCES">
      {[["Nova Research", "Filings and news · built in", "Coming in 0.1"], ["Financial Modeling Prep", "Targets, ratings · API key", "Not set"], ["Alpha Vantage", "Prices and news · API key", "Not set"]].map(([a, b, c]) => (
        <div key={a} className="setrow" style={{ minHeight: 56 }}><span><b style={{ fontWeight: 600 }}>{a}</b><div className="mut" style={{ fontSize: 12.5 }}>{b}</div></span><span className="mut">{c}</span></div>))}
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
      <Group title="ACCOUNTS">
        {(accts.data ?? []).map((a) => (
          <div key={a.id} className="setrow" style={{ minHeight: 56 }}><span><b style={{ fontWeight: 600 }}>{a.label}</b><div className="mut" style={{ fontSize: 12.5 }}>{a.broker} · {a.base_ccy}</div></span>
            <span className={"pill " + (a.kind === "paper" ? "acc" : "warn")}>{a.kind}</span>{!a.tradable && <span className="pill down">Nova never trades</span>}</div>))}
        <div className="setrow"><span className="mut">Interactive Brokers (Client Portal) and Alpaca connect here in 0.1. Keys go to the macOS Keychain.</span></div>
      </Group>
      {l && <Group title="HARD LIMITS · enforced in code before every order">
        {rows.map(([k, a]) => (
          <div key={k} className="setrow"><span>{a}</span><input type="number" step="0.25" min="0" value={l[k]} onChange={(e) => setL({ ...l, [k]: Number(e.target.value) })} aria-label={a} style={{ width: 80, height: 30, borderRadius: 6, border: "1px solid var(--line)", background: "var(--bg)", padding: "0 8px", textAlign: "right" }} /><span className="mut">%</span></div>))}
        <div className="setrow"><span className="mut">{msg}</span><button className="btn primary" onClick={save}>Save limits</button></div>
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
    <Group title="SYSTEM PROMPT · added to every conversation">
      <textarea value={v} onChange={(e) => { setV(e.target.value); setSaved(false); }} placeholder="e.g. I prefer swing trades of 2–6 weeks. Never suggest options." rows={10} style={{ width: "100%", border: 0, padding: 16, background: "transparent", resize: "vertical", outline: "none" }} />
      <div className="setrow"><span className="mut">Prompts can't change limits or which accounts Nova may trade.</span><button className="btn primary" onClick={async () => { await api.put("/v1/settings/system_prompt", { value: v }); setSaved(true); }}>{saved ? "Saved" : "Save"}</button></div>
    </Group>
  );
}

function Notifications() {
  const n = useData<Note[]>("/v1/notifications");
  const p = useData<{ value: Record<string, boolean> | null }>("/v1/settings/notify_prefs");
  const prefs = { calls: true, fills: true, alerts: true, brief: true, speak: false, ...(p.data?.value ?? {}) };
  const set = async (k: string, v: boolean) => { await api.put("/v1/settings/notify_prefs", { value: { ...prefs, [k]: v } }); p.reload(); };
  return (
    <div className="grid" style={{ gridTemplateColumns: "minmax(0,1.2fr) minmax(0,1fr)", alignItems: "start" }}>
      <Group title="RECENT">
        {(n.data ?? []).map((x) => <div key={x.id} className="setrow" style={{ minHeight: 56, background: x.read ? "transparent" : "var(--accent-soft)" }}><span><b style={{ fontWeight: 600 }}>{x.title}</b><div className="mut" style={{ fontSize: 12.5 }}>{x.body}</div></span><span className="mut" style={{ fontSize: 12 }}>{new Date(x.ts).toLocaleDateString()}</span></div>)}
        <div className="setrow"><span /><button className="btn" onClick={async () => { await api.post("/v1/notifications/read"); n.reload(); }}>Mark all read</button></div>
      </Group>
      <Group title="TELL ME ABOUT">
        {([["calls", "New calls from Nova"], ["fills", "Fills and rejects"], ["alerts", "Price alerts and near-stop"], ["brief", "Briefing ready"], ["speak", "Speak while Nova is open"]] as const).map(([k, a]) => (
          <div key={k} className="setrow"><span>{a}</span><Toggle label={a} on={!!prefs[k]} onChange={(v) => set(k, v)} /></div>))}
      </Group>
    </div>
  );
}

function AccountTab({ user, onSignOut }: { user: User; onSignOut: () => void }) {
  const [ver, setVer] = useState("");
  useEffect(() => { window.nova.version().then(setVer); }, []);
  return (
    <Group title="PROFILE">
      <div className="setrow"><span className="mut">Name</span><span>{user.name ?? "—"}</span></div>
      <div className="setrow"><span className="mut">Email</span><span>{user.email ?? "—"}</span></div>
      <div className="setrow"><span className="mut">Signed in with</span><span style={{ textTransform: "capitalize" }}>{user.provider}</span></div>
      {user.provider === "email" && <ChangePassword />}
      <div className="setrow"><span className="mut">Data</span><span>Stored on this Mac (SQLite)</span></div>
      <div className="setrow"><span className="mut">Version</span><span>Nova {ver}</span></div>
      <div className="setrow"><span /><button className="btn" onClick={onSignOut}>Sign out</button></div>
    </Group>
  );
}

function ChangePassword() {
  const [pw, setPw] = useState("");
  const [msg, setMsg] = useState("");
  return (
    <div className="setrow"><span className="mut">Password</span>
      <input type="password" value={pw} onChange={(e) => setPw(e.target.value)} placeholder="New password (8+ characters)" aria-label="New password" style={{ height: 30, borderRadius: 6, border: "1px solid var(--line)", background: "var(--bg)", padding: "0 8px", width: 220 }} />
      <button className="btn" disabled={pw.length < 8} onClick={async () => { try { await window.nova.updatePassword(pw); setPw(""); setMsg("Changed"); } catch (e) { setMsg(cleanErr(e)); } }}>Change</button>
      {msg && <span className="mut" style={{ fontSize: 12 }}>{msg}</span>}
    </div>
  );
}
