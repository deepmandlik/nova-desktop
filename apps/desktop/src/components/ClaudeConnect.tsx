import { useCallback, useEffect, useRef, useState } from "react";
import { api, ClaudeStatus, errCode, McpRow } from "../api";
import { Buddy } from "./Buddy";

const INSTALL = "curl -fsSL https://claude.ai/install.sh | bash";
const SCOPES: [string, string, string, boolean][] = [
  ["read_portfolio", "Read your portfolio", "Holdings, cash, returns, limits and Nova's plans.", true],
  ["propose_plans", "Propose trade plans", "Plans land in Plans. You approve each one in Nova.", false],
];
const NEVER = ["Place, change or cancel orders", "Change your limits", "See your Claude login or password"];
const STATE: Record<string, [string, string]> = {
  connected: ["Connected", "up"], needs_auth: ["Needs sign-in", "warn"], failed: ["Failed", "down"], pending: ["Waiting for approval", "warn"],
  not_checked: ["Not checked", ""], disabled: ["Off", ""], unknown: ["Unknown", ""],
};

/** The whole Claude Code setup: find it, sign in with Claude's own OAuth, approve what Nova may do, and add Nova's MCP. */
export function ClaudeConnect({ onReady, compact }: { onReady?: (ready: boolean) => void; compact?: boolean }) {
  const [st, setSt] = useState<ClaudeStatus | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [waiting, setWaiting] = useState(false);
  const [scopes, setScopes] = useState<string[]>(["read_portfolio", "propose_plans"]);
  const [mcp, setMcp] = useState<McpRow[] | null>(null);
  const [mcpErr, setMcpErr] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const poll = useRef<number | null>(null);

  const load = useCallback(async () => {
    setErr(null);
    try { const s = await api.get<ClaudeStatus>("/v1/claude/status"); setSt(s); return s; }
    catch (e) { setErr(errCode(e).message); return null; }
  }, []);
  const loadMcp = useCallback(async () => {
    setMcpErr(null); setMcp(null);
    try { setMcp(await api.get<McpRow[]>("/v1/claude/mcp")); } catch (e) { setMcpErr(errCode(e).message); }
  }, []);

  useEffect(() => { load(); return () => { if (poll.current) clearInterval(poll.current); }; }, [load]);
  const ready = st?.state === "ready" && !!st.consent?.scopes?.length;
  useEffect(() => { onReady?.(ready); if (ready && !mcp && !mcpErr) loadMcp(); }, [ready]); // eslint-disable-line react-hooks/exhaustive-deps

  async function signIn() {
    setBusy("signin"); setErr(null);
    try {
      await api.post("/v1/claude/login");
      setWaiting(true);
      const started = Date.now();
      poll.current = window.setInterval(async () => {
        const s = await load();
        if (s?.signed_in || Date.now() - started > 180_000) {
          clearInterval(poll.current!); poll.current = null; setWaiting(false);
          if (!s?.signed_in) setErr("Sign-in didn't finish within 3 minutes. Start it again when you're ready.");
        }
      }, 2000);
    } catch (e) { setErr(errCode(e).message); } finally { setBusy(null); }
  }
  async function act(key: string, fn: () => Promise<unknown>) {
    setBusy(key); setErr(null);
    try { await fn(); } catch (e) { setErr(errCode(e).message); } finally { setBusy(null); }
  }

  if (!st && !err) return <div className="cc-card cc-center"><span className="spinner" aria-hidden="true" /><span className="mut">Looking for Claude Code on this Mac…</span></div>;

  if (!st) return <Problem title="Nova couldn't check for Claude Code" body={err!} retry={load} />;

  if (st.state === "not_installed") return (
    <div className="cc-card">
      <div className="cc-row-top"><Buddy mood="think" size={compact ? 64 : 84} /><div>
        <h3>Claude Code isn't on this Mac yet</h3>
        <p className="mut">Nova uses your own Claude Code as its brain, so your Claude plan pays for the AI and Nova never holds a key. Install it in Terminal, then come back.</p>
      </div></div>
      <div className="cc-code"><code>{INSTALL}</code><button className="btn" onClick={async () => { await navigator.clipboard.writeText(INSTALL); setCopied(true); }}>{copied ? "Copied" : "Copy"}</button></div>
      <div className="row" style={{ gap: 10 }}>
        <button className="btn primary" onClick={load}>I've installed it</button>
        <button className="btn" onClick={() => window.open("https://docs.claude.com/en/docs/claude-code/setup")}>Installation guide</button>
      </div>
    </div>);

  if (st.state === "error" || st.state === "timeout") return <Problem title="Claude Code didn't answer" body={st.error ?? "Something went wrong talking to Claude Code."} retry={load} />;

  if (st.state === "not_signed_in") return (
    <div className="cc-card">
      <div className="cc-row-top"><Buddy mood={waiting ? "think" : "happy"} size={compact ? 64 : 84} /><div>
        <h3>Sign in to Claude Code</h3>
        <p className="mut">Found Claude Code {st.version}. Sign in with your Claude account. It opens in your browser, and the login stays with Claude Code, not Nova.</p>
      </div></div>
      {waiting
        ? <div className="cc-wait"><span className="spinner" aria-hidden="true" />Finish signing in in your browser. Nova will notice by itself.</div>
        : <button className="btn primary" style={{ alignSelf: "flex-start" }} disabled={!!busy} onClick={signIn}>{busy ? "Opening browser…" : "Sign in with Claude"}</button>}
      {err && <div className="err" role="alert">{err}</div>}
    </div>);

  if (!st.consent?.scopes?.length) return (
    <div className="cc-card">
      <div className="cc-row-top"><Buddy mood="wave" size={compact ? 64 : 84} /><div>
        <h3>Allow Nova to use Claude Code?</h3>
        <p className="mut">Signed in as <b style={{ color: "var(--ink)" }}>{st.email ?? "your Claude account"}</b>{st.plan ? ` · ${cap(st.plan)} plan` : ""}. Choose what Claude may do with Nova.</p>
      </div></div>
      <div className="cc-list">
        {SCOPES.map(([k, t, d, locked]) => (
          <label key={k} className="cc-scope">
            <input type="checkbox" checked={scopes.includes(k)} disabled={locked} onChange={(e) => setScopes(e.target.checked ? [...scopes, k] : scopes.filter((x) => x !== k))} />
            <span><b>{t}</b>{locked && <span className="mut"> · required</span>}<small>{d}</small></span>
          </label>))}
      </div>
      <div className="cc-never"><b>Claude can never</b>{NEVER.map((n) => <span key={n}>✕ {n}</span>)}</div>
      <div className="row" style={{ gap: 10 }}>
        <button className="btn primary" disabled={!!busy} onClick={() => act("allow", async () => { await api.post("/v1/claude/consent", { scopes }); await load(); })}>{busy === "allow" ? "Saving…" : "Allow"}</button>
        <span className="mut" style={{ fontSize: 12.5 }}>You can take this back any time in Settings → AI.</span>
      </div>
      {err && <div className="err" role="alert">{err}</div>}
    </div>);

  const nova = mcp?.find((m) => m.is_nova);
  const others = (mcp ?? []).filter((m) => !m.is_nova);
  return (
    <div className="cc-card">
      <div className="cc-row-top"><Buddy mood="happy" size={compact ? 56 : 72} /><div style={{ flex: 1 }}>
        <h3>Claude Code is connected</h3>
        <p className="mut">{st.email ?? "Claude account"}{st.plan ? ` · ${cap(st.plan)}` : ""} · Claude Code {st.version} · allowed: {st.consent.scopes.map((s) => SCOPES.find((x) => x[0] === s)?.[1].toLowerCase()).join(", ")}</p>
      </div>
      {!compact && <button className="btn" disabled={!!busy} onClick={() => act("revoke", async () => { await api.post("/v1/claude/revoke"); await api.post("/v1/claude/mcp/remove").catch(() => {}); await load(); setMcp(null); })}>{busy === "revoke" ? "Removing…" : "Disconnect"}</button>}
      </div>

      <div className="cc-nova">
        <div style={{ flex: 1 }}><b>Nova inside Claude Code</b><small className="mut">Adds Nova's MCP server, so you can ask Claude Code about your portfolio from any terminal. Works while Nova is open.</small></div>
        {mcp === null && !mcpErr ? <span className="mut" style={{ fontSize: 13 }}>Checking…</span>
          : nova ? <><span className={"pill " + (STATE[nova.state]?.[1] ?? "")}>{STATE[nova.state]?.[0] ?? nova.status}</span>
            <button className="btn" disabled={!!busy} onClick={() => act("remove", async () => { await api.post("/v1/claude/mcp/remove"); await loadMcp(); })}>{busy === "remove" ? "Removing…" : "Remove"}</button></>
          : <button className="btn primary" disabled={!!busy || !!mcpErr} onClick={() => act("install", async () => { await api.post("/v1/claude/mcp/install"); await loadMcp(); })}>{busy === "install" ? "Adding…" : "Add Nova to Claude Code"}</button>}
      </div>

      <div className="cc-mcp-head"><b>Your Claude Code MCP servers</b>{mcp && <span className="mut">{others.filter((m) => m.state === "connected").length} of {others.length} connected</span>}
        <button className="linkbtn" style={{ marginLeft: "auto" }} disabled={mcp === null && !mcpErr} onClick={loadMcp}>Refresh</button></div>
      {mcpErr ? <div className="err" role="alert">Couldn't list MCP servers: {mcpErr} <button className="linkbtn" onClick={loadMcp}>Try again</button></div>
        : mcp === null ? <div className="cc-wait"><span className="spinner" aria-hidden="true" />Asking Claude Code. This checks each server and can take up to a minute.</div>
        : others.length === 0 ? <p className="mut" style={{ margin: 0 }}>No other MCP servers yet. Nova works fine without them.</p>
        : <div className={"cc-mcp" + (compact ? " compact" : "")}>{others.map((m) => (
          <div key={m.source + m.name} className="cc-mcp-row">
            <span className="cc-dot" data-s={STATE[m.state]?.[1] ?? ""} />
            <span style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{m.name}</span>
            <span className="mut" style={{ fontSize: 12 }}>{m.source === "claude.ai" ? "claude.ai" : m.source === "plugin" ? "plugin" : m.transport}</span>
            <span className={"pill " + (STATE[m.state]?.[1] ?? "")}>{STATE[m.state]?.[0] ?? m.status}</span>
          </div>))}</div>}
      {others.some((m) => m.state === "needs_auth" || m.state === "failed") && <p className="mut" style={{ fontSize: 12.5, margin: 0 }}>Servers that need sign-in or failed are fixed in Claude Code itself: run <code>claude</code> then <code>/mcp</code>. Nova only reads this list.</p>}
      {err && <div className="err" role="alert">{err}</div>}
    </div>);
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function Problem({ title, body, retry }: { title: string; body: string; retry: () => void }) {
  return (
    <div className="cc-card">
      <div className="cc-row-top"><Buddy mood="worried" size={72} /><div><h3>{title}</h3><p className="mut">{body}</p></div></div>
      <div className="row" style={{ gap: 10 }}><button className="btn primary" onClick={retry}>Try again</button>
        <button className="btn" onClick={() => window.open("https://docs.claude.com/en/docs/claude-code/troubleshooting")}>Troubleshooting guide</button></div>
    </div>);
}
