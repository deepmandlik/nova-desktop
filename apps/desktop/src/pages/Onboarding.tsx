import { useEffect, useState } from "react";
import { api, cleanErr, Limits, User } from "../api";
import { Buddy, Mood } from "../components/Buddy";
import { ClaudeConnect } from "../components/ClaudeConnect";
import { Logo } from "../components/ui";

type Step = "welcome" | "signin" | "broker" | "brain" | "limits" | "ready";
const STEPS: [Step, string][] = [["welcome", "Welcome"], ["signin", "Account"], ["broker", "Broker"], ["brain", "Claude Code"], ["limits", "Limits"], ["ready", "Ready"]];

const Apple = () => <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M16.4 12.6c0-2.6 2.1-3.8 2.2-3.9-1.2-1.8-3.1-2-3.8-2-1.6-.2-3.1.9-3.9.9-.8 0-2-.9-3.4-.9-1.7 0-3.3 1-4.2 2.6-1.8 3.1-.5 7.7 1.3 10.2.8 1.2 1.8 2.6 3.1 2.5 1.3-.1 1.7-.8 3.2-.8s1.9.8 3.2.8c1.3 0 2.2-1.2 3-2.4.9-1.4 1.3-2.7 1.3-2.8-.1 0-2.6-1-2.6-4.2zM13.9 4.9c.7-.8 1.2-2 1-3.1-1 0-2.2.7-2.9 1.5-.6.7-1.2 1.9-1 3 1.1.1 2.2-.6 2.9-1.4z" /></svg>;
const Google = () => <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" /><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" /><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" /><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" /></svg>;

const big = (bg: string, fg: string, border = "transparent"): React.CSSProperties => ({ height: 50, width: "100%", display: "flex", alignItems: "center", justifyContent: "center", gap: 10, borderRadius: 12, background: bg, color: fg, border: `1px solid ${border}`, fontSize: 15, fontWeight: 600, cursor: "pointer" });

export function Onboarding({ user, onDone }: { user: User | null; onDone: (u: User) => void }) {
  const [step, setStep] = useState<Step>(user ? "broker" : "welcome");
  const [me, setMe] = useState<User | null>(user);
  const [cfg, setCfg] = useState({ google: false, apple: false });
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [aiReady, setAiReady] = useState(false);
  const [lim, setLim] = useState<Limits>({ position_pct: 5, risk_pct: 1, open_risk_pct: 6, daily_loss_pct: 2, dd_halt_pct: 25 });
  const dark = document.documentElement.dataset.theme === "dark";
  const idx = STEPS.findIndex(([k]) => k === step);
  const next = () => setStep(STEPS[Math.min(idx + 1, STEPS.length - 1)][0]);

  useEffect(() => window.nova.onAuthChanged((e) => {
    if (e.user) { setMe(e.user); setStep("broker"); } else if (e.error) setErr(e.error);
  }), []);
  useEffect(() => { window.nova.authConfigured().then(setCfg); }, []);

  async function signIn(p: "google" | "apple" | "local") {
    setBusy(p); setErr(null);
    try { const u = p === "local" ? await window.nova.localSignIn() : await window.nova.signIn(p); setMe(u); next(); }
    catch (e) { setErr(String((e as Error).message).replace(/^Error invoking remote method '[^']+': (Error: )?/, "")); }
    finally { setBusy(null); }
  }
  async function finish() {
    setErr(null);
    try { await api.put("/v1/limits", { ...lim, confirmed: true }); onDone(me!); }
    catch (e) { setErr(cleanErr(e)); }
  }

  const say: Record<Step, [Mood, string]> = {
    welcome: ["wave", "Hi, I'm Nova. I'll look after your portfolio with you."], signin: ["happy", "Sign in so your settings follow you between Macs."],
    broker: ["happy", "We'll start on paper. Nothing real is at risk."], brain: [aiReady ? "happy" : "think", aiReady ? "Connected. I can think with Claude now." : "I think with your own Claude Code. Let's connect it."],
    limits: ["serious", "These limits are checked in code. Not even I can change them."], ready: ["wave", "All set. Let's take a look at your book."],
  };
  const limits: [keyof Limits, string, string, number][] = [["position_pct", "Largest position", "Share of the whole book", 20], ["risk_pct", "Risk per trade", "Loss at the stop", 5], ["open_risk_pct", "Open risk", "All stops together", 20], ["daily_loss_pct", "Daily loss halt", "Nova stops drafting for the day", 10], ["dd_halt_pct", "Drawdown halt", "Everything pauses for review", 50]];

  const back = () => setStep(STEPS[Math.max(idx - 1, me ? 2 : 0)][0]);
  const Nav = ({ label = "Continue", skip }: { label?: string; skip?: boolean }) => (
    <div className="ob-nav">
      <button className="btn" onClick={back}>Back</button>
      <span className="row" style={{ gap: 10 }}>
        {skip && <button className="btn" style={{ border: 0, background: "transparent", color: "var(--mut)" }} onClick={next}>Skip for now</button>}
        <button className="btn primary" style={{ height: 42, padding: "0 26px" }} onClick={next} disabled={skip && !aiReady}>{label}</button>
      </span>
    </div>
  );
  const ico = (d: string) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>;

  return (
    <div className="ob">
      <aside className="ob-buddy">
        <div className="drag" style={{ height: 52 }} />
        <div className="ob-buddy-mid">
          <div className="ob-bubble" aria-live="polite">{say[step][1]}</div>
          <Buddy mood={say[step][0]} size={320} />
        </div>
        <div className="ob-buddy-foot">Nova · your investing buddy</div>
      </aside>
      <div className="ob-main">
      <header className="ob-top drag">
        <span className="row" style={{ gap: 10 }}><Logo size={26} /><b style={{ fontSize: 17, letterSpacing: -.2 }}>Nova</b></span>
        <div className="ob-steps" aria-label={`Step ${idx + 1} of ${STEPS.length}: ${STEPS[idx][1]}`}>
          {STEPS.map(([k], i) => <span key={k} className={i < idx ? "done" : i === idx ? "now" : ""} />)}
        </div>
        <span className="mut" style={{ fontSize: 12.5, minWidth: 120, textAlign: "right" }}>{STEPS[idx][1]} · {idx + 1} of {STEPS.length}</span>
      </header>
      <div className="ob-mid">
        <div className={"ob-card" + (step === "signin" ? " narrow" : "")}>
          {step === "welcome" && <>
            <span className="ob-eyebrow">Welcome to Nova</span>
            <h1 style={{ fontSize: 40 }}>Your whole book. Your rules.<br /><span className="mut">One calm place.</span></h1>
            <p className="lead">Nova joins your brokers into one true portfolio, reads the market each evening, and drafts trades from the rules you choose. You approve every order.</p>
            <div className="feat">
              <div>{ico("M4 20V10M10 20V4M16 20v-7M21 20H3")}<b>One portfolio</b><span>Every account, one honest return.</span></div>
              <div>{ico("M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z")}<b>Ask out loud</b><span>Your own AI, reading your own data.</span></div>
              <div>{ico("M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z")}<b>You decide</b><span>Limits in code. Nothing trades without a click.</span></div>
            </div>
            <div className="row" style={{ justifyContent: "space-between" }}>
              <span className="mut" style={{ fontSize: 13 }}>About 3 minutes · paper trading first</span>
              <button className="btn primary" style={{ height: 44, padding: "0 26px" }} onClick={next}>Get started</button>
            </div>
          </>}
          {step === "signin" && <>
            <div style={{ display: "grid", placeItems: "center", marginBottom: 18 }}><Logo size={44} /></div>
            <h1 style={{ textAlign: "center", fontSize: 28 }}>Sign in to Nova</h1>
            <p className="lead" style={{ textAlign: "center", marginBottom: 24 }}>Keeps your settings in step across your Macs.</p>
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <button style={big(dark ? "#fff" : "#000", dark ? "#000" : "#fff")} disabled={!!busy || !cfg.apple} onClick={() => signIn("apple")}><Apple />{busy === "apple" ? "Waiting for Apple…" : "Continue with Apple"}</button>
              <button style={big("var(--panel)", "var(--ink)", "var(--line2)")} disabled={!!busy || !cfg.google} onClick={() => signIn("google")}><Google />{busy === "google" ? "Waiting for Google…" : "Continue with Google"}</button>
              <div className="row" style={{ gap: 14, margin: "10px 0 4px", fontSize: 12.5, color: "var(--mut)" }}><span style={{ flex: 1, height: 1, background: "var(--line)" }} />or use email<span style={{ flex: 1, height: 1, background: "var(--line)" }} /></div>
              <EmailForm busy={busy} setBusy={setBusy} onUser={(u) => { setMe(u); next(); }} />
              {busy && busy !== "local" && busy !== "email" && <span className="mut" style={{ fontSize: 12.5, textAlign: "center" }}>Finish signing in in your browser, then come back here.</span>}
              <button className="btn" style={{ height: 40, border: 0, background: "transparent", color: "var(--mut)" }} disabled={!!busy} onClick={() => signIn("local")}>Continue without an account</button>
              {err && <div className="err" role="alert">{err}</div>}
            </div>
          </>}
          {step === "broker" && <>
            <h1>Connect a broker</h1>
            <p className="lead">Nova starts with a built-in paper account, so nothing real is at risk. Add real brokers later in Settings.</p>
            {[["P", "Nova Paper", "Built in · $50k sample book", "Connected"], ["IB", "Interactive Brokers", "Client Portal gateway on this Mac", "Later"], ["AL", "Alpaca", "API key · free paper account", "Later"]].map(([m, n, s, st], i) => (
              <div key={n} className={"opt" + (i === 0 ? " on" : "")}>
                <span className="ic">{m}</span><div className="tx"><b>{n}</b><span>{s}</span></div>
                <span className={"pill " + (i === 0 ? "up" : "")}>{st}</span>
              </div>))}
            <Nav />
          </>}
          {step === "brain" && <>
            <h1>Connect Claude Code</h1>
            <p className="lead">Nova thinks with your own Claude Code, so your Claude plan covers the AI. Sign-in happens in Claude's own window, and you choose what it may do.</p>
            <ClaudeConnect compact onReady={setAiReady} />
            <Nav skip />
          </>}
          {step === "limits" && <>
            <h1>Set your limits</h1>
            <p className="lead">Checked in code before every order. No prompt or AI can change them.</p>
            <div style={{ background: "var(--card2)", borderRadius: 16, padding: "4px 0" }}>{limits.map(([k, a, s, max]) => (
              <div key={k} className="setrow" style={{ minHeight: 62 }}>
                <span><b style={{ fontWeight: 600 }}>{a}</b><div className="mut" style={{ fontSize: 12.5 }}>{s}</div></span>
                <input type="range" min={k === "risk_pct" ? 0.25 : 1} max={max} step={k === "risk_pct" ? 0.25 : 1} value={lim[k]} onChange={(e) => setLim({ ...lim, [k]: Number(e.target.value) })} aria-label={a} style={{ width: 180, accentColor: "var(--ink)" }} />
                <b style={{ width: 48, textAlign: "right", fontVariantNumeric: "tabular-nums" }}>{lim[k]}%</b>
              </div>))}</div>
            <Nav />
          </>}
          {step === "ready" && <>
            <div style={{ width: 52, height: 52, borderRadius: 16, background: "var(--up-soft)", color: "var(--up)", display: "grid", placeItems: "center", marginBottom: 20 }}>
              <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4"><path d="M5 12l5 5 9-10" /></svg>
            </div>
            <h1 style={{ fontSize: 38 }}>You’re all set{me?.name ? `, ${me.name.split(" ")[0]}` : ""}.</h1>
            <p className="lead">You’re on paper trading with a sample book. Connect a real broker whenever you like.</p>
            <div style={{ background: "var(--card2)", borderRadius: 16, padding: "4px 0", marginBottom: 28 }}>
              <div className="setrow"><span className="mut">Account</span><b>{me?.provider === "local" ? "On this Mac" : me?.email ?? me?.name}</b></div>
              <div className="setrow"><span className="mut">Broker</span><b>Nova Paper</b></div>
              <div className="setrow"><span className="mut">Brain</span><b>{aiReady ? "Claude Code · connected" : "Not connected yet"}</b></div>
              <div className="setrow"><span className="mut">Largest position · risk per trade</span><b>{lim.position_pct}% · {lim.risk_pct}%</b></div>
            </div>
            <div className="row" style={{ justifyContent: "space-between" }}><button className="btn" onClick={back}>Back</button><button className="btn primary" style={{ height: 44, padding: "0 28px" }} onClick={finish}>Open Nova</button></div>
            {err && <div className="err" role="alert" style={{ marginTop: 14 }}>{err}</div>}
          </>}
        </div>
      </div>
      <footer className="ob-foot">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></svg>
        Your portfolio, keys and orders never leave this Mac.
      </footer>
      </div>
    </div>
  );
}

const field: React.CSSProperties = { height: 46, padding: "0 14px", borderRadius: 12, border: "1px solid var(--line2)", background: "var(--panel)", color: "var(--ink)", fontSize: 15, width: "100%", boxSizing: "border-box" };

function EmailForm({ busy, setBusy, onUser }: { busy: string | null; setBusy: (b: string | null) => void; onUser: (u: User) => void }) {
  const [mode, setMode] = useState<"in" | "up">("in");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [msg, setMsg] = useState<{ ok?: string; err?: string }>({});
  const valid = /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) && pw.length >= (mode === "up" ? 8 : 1) && (mode === "in" || name.trim());

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!valid) return;
    setBusy("email"); setMsg({});
    try {
      if (mode === "in") onUser(await window.nova.emailSignIn(email, pw));
      else {
        const r = await window.nova.emailSignUp(name.trim(), email, pw);
        if (r.user) onUser(r.user);
        else setMsg({ ok: `We sent a confirmation link to ${email}. Open it on this Mac to finish.` });
      }
    } catch (x) { setMsg({ err: cleanErr(x) }); } finally { setBusy(null); }
  }
  async function forgot() {
    if (!email) return setMsg({ err: "Enter your email first." });
    try { await window.nova.resetPassword(email); setMsg({ ok: `If ${email} has an account, a reset link is on its way.` }); } catch (x) { setMsg({ err: cleanErr(x) }); }
  }
  return (
    <form onSubmit={submit} style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      {mode === "up" && <label className="mut" style={{ fontSize: 12.5, display: "grid", gap: 6 }}>Name<input style={field} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" /></label>}
      <label className="mut" style={{ fontSize: 12.5, display: "grid", gap: 6 }}>Email<input style={field} type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@example.com" autoComplete="email" /></label>
      <label className="mut" style={{ fontSize: 12.5, display: "grid", gap: 6 }}>
        <span className="row" style={{ justifyContent: "space-between" }}>Password{mode === "in" && <button type="button" onClick={forgot} style={{ border: 0, background: "none", color: "var(--accent)", fontSize: 12.5, padding: 0 }}>Forgot password?</button>}</span>
        <input style={field} type="password" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete={mode === "up" ? "new-password" : "current-password"} placeholder={mode === "up" ? "At least 8 characters" : ""} />
      </label>
      <button className="btn dark" style={{ height: 48, borderRadius: 12, fontSize: 15 }} disabled={!valid || !!busy}>{busy === "email" ? "One moment…" : mode === "in" ? "Sign in" : "Create account"}</button>
      {msg.ok && <div className="pill up" style={{ padding: "10px 12px", borderRadius: 10, fontWeight: 500, fontSize: 13 }}>{msg.ok}</div>}
      {msg.err && <div className="err" role="alert">{msg.err}</div>}
      <span className="mut" style={{ fontSize: 13, textAlign: "center" }}>
        {mode === "in" ? "New to Nova? " : "Already have an account? "}
        <button type="button" onClick={() => { setMode(mode === "in" ? "up" : "in"); setMsg({}); }} style={{ border: 0, background: "none", color: "var(--accent)", fontWeight: 600, padding: 0 }}>{mode === "in" ? "Create an account" : "Sign in"}</button>
      </span>
    </form>
  );
}
