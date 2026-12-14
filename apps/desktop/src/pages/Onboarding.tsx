import { useEffect, useState } from "react";
import { api, cleanErr, Limits, User } from "../api";
import hero from "../assets/nova-hero.webp";
import { Logo } from "../components/ui";

type Step = "welcome" | "signin" | "broker" | "brain" | "limits" | "ready";
const STEPS: [Step, string][] = [["welcome", "Welcome"], ["signin", "Account"], ["broker", "Broker"], ["brain", "Brain & voice"], ["limits", "Limits"], ["ready", "Ready"]];
const SIDE: Record<Step, [string, string]> = {
  welcome: ["An investing desk that listens.", "Ask out loud, see it on the chart, approve with one tap."],
  signin: ["Sign in once.", "Your settings follow you. Your portfolio never leaves your Mac."],
  broker: ["One book, every broker.", "Start on paper. Add IBKR or Alpaca when you're ready."],
  brain: ["Your AI, your bill.", "Claude Code, Codex, an API key, or a model on this Mac."],
  limits: ["Guardrails first.", "Nova drafts. Code checks. You decide."],
  ready: ["The evening briefing starts now.", "Every call is logged with its result."],
};

const Apple = () => <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M16.4 12.6c0-2.6 2.1-3.8 2.2-3.9-1.2-1.8-3.1-2-3.8-2-1.6-.2-3.1.9-3.9.9-.8 0-2-.9-3.4-.9-1.7 0-3.3 1-4.2 2.6-1.8 3.1-.5 7.7 1.3 10.2.8 1.2 1.8 2.6 3.1 2.5 1.3-.1 1.7-.8 3.2-.8s1.9.8 3.2.8c1.3 0 2.2-1.2 3-2.4.9-1.4 1.3-2.7 1.3-2.8-.1 0-2.6-1-2.6-4.2zM13.9 4.9c.7-.8 1.2-2 1-3.1-1 0-2.2.7-2.9 1.5-.6.7-1.2 1.9-1 3 1.1.1 2.2-.6 2.9-1.4z" /></svg>;
const Google = () => <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" /><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" /><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" /><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" /></svg>;

const big = (bg: string, fg: string, border = "transparent"): React.CSSProperties => ({ height: 50, width: "100%", display: "flex", alignItems: "center", justifyContent: "center", gap: 10, borderRadius: 12, background: bg, color: fg, border: `1px solid ${border}`, fontSize: 15, fontWeight: 600, cursor: "pointer" });

export function Onboarding({ user, onDone }: { user: User | null; onDone: (u: User) => void }) {
  const [step, setStep] = useState<Step>(user ? "broker" : "welcome");
  const [me, setMe] = useState<User | null>(user);
  const [cfg, setCfg] = useState({ google: false, apple: false });
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [brain, setBrain] = useState("claude-code");
  const [found, setFound] = useState<Record<string, boolean>>({});
  const [lim, setLim] = useState<Limits>({ position_pct: 5, risk_pct: 1, open_risk_pct: 6, daily_loss_pct: 2, dd_halt_pct: 25 });
  const dark = document.documentElement.dataset.theme === "dark";
  const idx = STEPS.findIndex(([k]) => k === step);
  const next = () => setStep(STEPS[Math.min(idx + 1, STEPS.length - 1)][0]);

  useEffect(() => window.nova.onAuthChanged((e) => {
    if (e.user) { setMe(e.user); setStep("broker"); } else if (e.error) setErr(e.error);
  }), []);
  useEffect(() => { window.nova.authConfigured().then(setCfg); api.get<{ kind: string; installed: boolean }[]>("/v1/brain/detect").then((d) => setFound(Object.fromEntries(d.map((x) => [x.kind, x.installed])))).catch(() => {}); }, []);

  async function signIn(p: "google" | "apple" | "local") {
    setBusy(p); setErr(null);
    try { const u = p === "local" ? await window.nova.localSignIn() : await window.nova.signIn(p); setMe(u); next(); }
    catch (e) { setErr(String((e as Error).message).replace(/^Error invoking remote method '[^']+': (Error: )?/, "")); }
    finally { setBusy(null); }
  }
  async function finish() {
    await api.put("/v1/settings/brain", { value: { kind: brain } });
    await api.put("/v1/limits", { ...lim, confirmed: true });
    onDone(me!);
  }

  const brains: [string, string, string][] = [["claude-code", "Claude Code", "Uses your Claude login on this Mac. No key needed."], ["codex", "Codex", "Uses your ChatGPT sign-in through Codex."], ["api", "API key", "Anthropic, OpenAI, Gemini or OpenRouter."], ["local", "On this Mac", "Ollama or LM Studio. Fully private."]];
  const limits: [keyof Limits, string, string, number][] = [["position_pct", "Largest position", "Share of the whole book", 20], ["risk_pct", "Risk per trade", "Loss at the stop", 5], ["open_risk_pct", "Open risk", "All stops together", 20], ["daily_loss_pct", "Daily loss halt", "Nova stops drafting for the day", 10], ["dd_halt_pct", "Drawdown halt", "Everything pauses for review", 50]];

  return (
    <div className="shell" style={{ background: dark ? "#141416" : "#FAF9F6" }}>
      <aside className="drag" style={{ width: 520, flexShrink: 0, position: "relative", overflow: "hidden", color: "#F4F2EE", display: "flex", flexDirection: "column", padding: "52px 44px 44px", background: "#0B0E22" }}>
        <img src={hero} alt="" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", objectPosition: "56% 50%", transform: "scale(1.12)" }} />
        <div style={{ position: "absolute", inset: 0, background: "linear-gradient(180deg, rgba(5,7,18,.55) 0%, rgba(5,7,18,0) 22%, rgba(5,7,18,0) 50%, rgba(5,7,18,.8) 76%, rgba(5,7,18,.95) 100%)" }} />
        <div className="row" style={{ position: "relative", gap: 10 }}><Logo size={28} /><b style={{ fontSize: 15 }}>Nova</b></div>
        <div style={{ flex: 1 }} />
        <div style={{ position: "relative", display: "flex", flexDirection: "column", gap: 12 }}>
          <span className="serif" style={{ fontSize: 42, lineHeight: 1.08 }}>{SIDE[step][0]}</span>
          <span style={{ fontSize: 14.5, color: "rgba(244,242,238,.7)" }}>{SIDE[step][1]}</span>
        </div>
      </aside>
      <main className="main" style={{ padding: "30px 64px 36px" }}>
        <div className="row drag" style={{ gap: 6 }}>
          {STEPS.map(([k, l], i) => (
            <div key={k} style={{ flex: 1, display: "flex", flexDirection: "column", gap: 8 }}>
              <div style={{ height: 3, borderRadius: 2, background: i <= idx ? "var(--ink)" : "var(--line)" }} />
              <span style={{ fontSize: 11.5, color: i === idx ? "var(--ink)" : "var(--mut)", fontWeight: i === idx ? 600 : 500 }}>{l}</span>
            </div>
          ))}
        </div>
        <div style={{ flex: 1, display: "flex", flexDirection: "column", justifyContent: "center", width: "100%", maxWidth: step === "signin" ? 400 : 640, margin: "0 auto" }}>
          {step === "welcome" && <>
            <span style={{ fontSize: 12, letterSpacing: 2, textTransform: "uppercase", color: "var(--gold)", fontWeight: 600 }}>Welcome</span>
            <h1 className="serif" style={{ fontSize: 60, lineHeight: 1.02, margin: "14px 0" }}>Your whole book.<br /><i className="mut">Your rules.</i> One calm place.</h1>
            <p className="mut" style={{ fontSize: 16, lineHeight: 1.65, margin: "0 0 28px", maxWidth: 540 }}>Nova joins your brokers into one true portfolio, reads the market each evening, and drafts trades from the rules you choose. You approve every order.</p>
            <div className="row"><button className="btn dark" style={{ height: 48, padding: "0 24px", borderRadius: 12, fontSize: 15 }} onClick={next}>Set up Nova · about 3 minutes</button><span className="mut" style={{ fontSize: 13 }}>Paper trading until you switch it on.</span></div>
          </>}
          {step === "signin" && <>
            <h1 className="serif" style={{ fontSize: 46, margin: "0 0 10px", textAlign: "center" }}>Sign in to Nova</h1>
            <p className="mut" style={{ margin: "0 0 32px", textAlign: "center", fontSize: 15 }}>Keeps your settings in step across your Macs.</p>
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <button style={big(dark ? "#fff" : "#000", dark ? "#000" : "#fff")} disabled={!!busy || !cfg.apple} onClick={() => signIn("apple")}><Apple />{busy === "apple" ? "Waiting for Apple…" : "Continue with Apple"}</button>
              <button style={big("var(--card)", "var(--ink)", "var(--line)")} disabled={!!busy || !cfg.google} onClick={() => signIn("google")}><Google />{busy === "google" ? "Waiting for Google…" : "Continue with Google"}</button>
              <div className="row" style={{ gap: 14, margin: "8px 0", fontSize: 12.5, color: "var(--mut)" }}><span style={{ flex: 1, height: 1, background: "var(--line)" }} />or use email<span style={{ flex: 1, height: 1, background: "var(--line)" }} /></div>
              <EmailForm busy={busy} setBusy={setBusy} onUser={(u) => { setMe(u); next(); }} />
              {busy && busy !== "local" && busy !== "email" && <span className="mut" style={{ fontSize: 12.5, textAlign: "center" }}>Finish signing in in your browser, then come back here.</span>}
              <button className="btn" style={{ height: 44, border: 0, background: "transparent", color: "var(--mut)" }} disabled={!!busy} onClick={() => signIn("local")}>Continue without an account</button>
              {err && <div className="err" role="alert">{err}</div>}
            </div>
            <div className="row" style={{ marginTop: 28, padding: "14px 16px", borderRadius: 12, background: "var(--gold-soft)", alignItems: "flex-start" }}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--gold)" strokeWidth="2" aria-hidden="true" style={{ marginTop: 2, flexShrink: 0 }}><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></svg>
              <span style={{ fontSize: 13 }}>Your portfolio, keys and orders never leave this Mac. Your account holds only your name and email.</span>
            </div>
          </>}
          {step === "broker" && <>
            <h1 className="serif" style={{ fontSize: 46, margin: "0 0 8px" }}>Connect a broker</h1>
            <p className="mut" style={{ margin: "0 0 24px" }}>Nova starts with a built-in paper account so nothing real is at risk. Add real brokers in Settings → Brokers.</p>
            {[["P", "Nova Paper", "Built in · $50k sample book", "Connected"], ["IB", "Interactive Brokers", "Client Portal gateway on this Mac", "Add later"], ["AL", "Alpaca", "API key · free paper account", "Add later"]].map(([m, n, s, st], i) => (
              <div key={n} className="card row" style={{ padding: "14px 16px", marginBottom: 10, borderColor: i === 0 ? "var(--ink)" : undefined }}>
                <span style={{ width: 38, height: 38, borderRadius: 10, background: "var(--chip)", display: "grid", placeItems: "center", fontWeight: 700, fontSize: 12 }}>{m}</span>
                <div style={{ flex: 1 }}><b>{n}</b><div className="mut" style={{ fontSize: 12.5 }}>{s}</div></div><span className={i === 0 ? "up" : "mut"} style={{ fontSize: 12.5 }}>{st}</span>
              </div>))}
            <div style={{ marginTop: 18 }}><button className="btn dark" style={{ height: 46, padding: "0 22px", borderRadius: 12 }} onClick={next}>Continue</button></div>
          </>}
          {step === "brain" && <>
            <h1 className="serif" style={{ fontSize: 46, margin: "0 0 8px" }}>Pick Nova's brain</h1>
            <p className="mut" style={{ margin: "0 0 24px" }}>Nova uses your own AI. You can change it any time in Settings.</p>
            <div className="grid k2" style={{ gap: 12 }}>
              {brains.map(([k, n, s]) => (
                <button key={k} className="card" onClick={() => setBrain(k)} style={{ textAlign: "left", padding: 16, borderWidth: brain === k ? 1.5 : 1, borderColor: brain === k ? "var(--ink)" : undefined }}>
                  <b>{n}</b><div className="mut" style={{ fontSize: 12.5, margin: "4px 0" }}>{s}</div>
                  {k in found && <span className={found[k] ? "up" : "mut"} style={{ fontSize: 12 }}>{found[k] ? "Found on this Mac" : "Not installed"}</span>}
                </button>))}
            </div>
            <div style={{ marginTop: 20 }}><button className="btn dark" style={{ height: 46, padding: "0 22px", borderRadius: 12 }} onClick={next}>Continue</button></div>
          </>}
          {step === "limits" && <>
            <h1 className="serif" style={{ fontSize: 46, margin: "0 0 8px" }}>Set your limits</h1>
            <p className="mut" style={{ margin: "0 0 20px" }}>Checked in code before every order. No prompt or AI can change them.</p>
            <div className="card">{limits.map(([k, a, s, max]) => (
              <div key={k} className="setrow" style={{ minHeight: 60 }}>
                <span><b style={{ fontWeight: 600 }}>{a}</b><div className="mut" style={{ fontSize: 12 }}>{s}</div></span>
                <input type="range" min={k === "risk_pct" ? 0.25 : 1} max={max} step={k === "risk_pct" ? 0.25 : 1} value={lim[k]} onChange={(e) => setLim({ ...lim, [k]: Number(e.target.value) })} aria-label={a} style={{ width: 200, accentColor: "var(--ink)" }} />
                <b style={{ width: 48, textAlign: "right" }}>{lim[k]}%</b>
              </div>))}</div>
            <div style={{ marginTop: 20 }}><button className="btn dark" style={{ height: 46, padding: "0 22px", borderRadius: 12 }} onClick={next}>Continue</button></div>
          </>}
          {step === "ready" && <>
            <span style={{ fontSize: 12, letterSpacing: 2, textTransform: "uppercase", color: "var(--gold)", fontWeight: 600 }}>All set</span>
            <h1 className="serif" style={{ fontSize: 56, margin: "14px 0" }}>Good evening{me?.name ? `, ${me.name.split(" ")[0]}` : ""}.<br />Your book is ready.</h1>
            <p className="mut" style={{ margin: "0 0 28px" }}>You're on paper trading with sample data. Connect a real broker whenever you like.</p>
            <div><button className="btn dark" style={{ height: 48, padding: "0 24px", borderRadius: 12, fontSize: 15 }} onClick={finish}>Open Nova</button></div>
          </>}
        </div>
      </main>
    </div>
  );
}

const field: React.CSSProperties = { height: 46, padding: "0 14px", borderRadius: 12, border: "1px solid var(--line)", background: "var(--card)", color: "var(--ink)", fontSize: 15, width: "100%", boxSizing: "border-box" };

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
