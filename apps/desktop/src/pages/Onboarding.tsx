import { useEffect, useState } from "react";
import { api, Brain, BrainKind, cleanErr, errCode, Limits, Provider, usd, useData, User } from "../api";
import { brainName, BrainPicker } from "../components/BrainPicker";
import { GoalPicker } from "../components/Goal";
import { DEFAULT_LIMITS, LimitSliders } from "../components/LimitSliders";
import { Act, Nova } from "../components/Nova";
import { Logo, ThemeSwitch } from "../components/ui";

type Step = "welcome" | "signin" | "broker" | "brain" | "limits" | "ready";
const STEPS: [Step, string][] = [["welcome", "Say hello"], ["signin", "Your account"], ["broker", "Your broker"], ["brain", "Connect your AI"], ["limits", "Goal and limits"], ["ready", "Ready"]];

const Apple = () => <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M16.4 12.6c0-2.6 2.1-3.8 2.2-3.9-1.2-1.8-3.1-2-3.8-2-1.6-.2-3.1.9-3.9.9-.8 0-2-.9-3.4-.9-1.7 0-3.3 1-4.2 2.6-1.8 3.1-.5 7.7 1.3 10.2.8 1.2 1.8 2.6 3.1 2.5 1.3-.1 1.7-.8 3.2-.8s1.9.8 3.2.8c1.3 0 2.2-1.2 3-2.4.9-1.4 1.3-2.7 1.3-2.8-.1 0-2.6-1-2.6-4.2zM13.9 4.9c.7-.8 1.2-2 1-3.1-1 0-2.2.7-2.9 1.5-.6.7-1.2 1.9-1 3 1.1.1 2.2-.6 2.9-1.4z" /></svg>;
const Google = () => <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" /><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" /><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" /><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" /></svg>;

const big = (bg: string, fg: string, border = "transparent"): React.CSSProperties => ({ height: 50, width: "100%", display: "flex", alignItems: "center", justifyContent: "center", gap: 10, borderRadius: 25, background: bg, color: fg, border: `1px solid ${border}`, fontSize: 15, fontWeight: 600, cursor: "pointer" });

const FEATS: [string, string, string, string][] = [["acc", "M4 6h16M4 12h16M4 18h10", "Reads your portfolio every evening", "A short briefing with what changed and why it matters."],
  ["up", "M3 17l6-6 4 4 8-8M15 7h6v6", "Does the chart work for you", "Trend, zones and news, explained in plain words."],
  ["warn", "M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z", "Never trades without your click", "Nova suggests. Only you can approve."]];
const BROKERS: [string, string, string][] = [["PAPER", "Paper trading", "Practise with a sample portfolio of pretend money. Recommended to start."], ["IBKR", "Interactive Brokers", "US stocks and funds. You can connect it later in Settings."],
  ["ALP", "Alpaca", "US stocks with a simple API key. Coming later."], ["IND", "INDmoney", "Look only. You can connect it later in Settings."]];

export function Onboarding({ user, theme, setTheme, onDone }: { user: User | null; theme: string; setTheme: (t: string) => void; onDone: (u: User) => void }) {
  const [step, setStep] = useState<Step>(user ? "broker" : "welcome");
  const [me, setMe] = useState<User | null>(user);
  const [cfg, setCfg] = useState({ google: false, apple: false });
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [kind, setKind] = useState<BrainKind>("claude-code");
  const [brain, setBrain] = useState<Brain | null>(null); // the AI that can be used right now
  const [saved, setSaved] = useState<Brain | null>(null); // the AI the user continued with
  const [lim, setLim] = useState<Limits>(DEFAULT_LIMITS);
  const [goal, setGoal] = useState<number | null>(null);
  const providers = useData<Provider[]>(step === "ready" ? "/v1/brain/providers" : null);
  const idx = STEPS.findIndex(([k]) => k === step);
  const next = () => { setErr(null); setStep(STEPS[Math.min(idx + 1, STEPS.length - 1)][0]); };

  useEffect(() => window.nova.onAuthChanged((e) => {
    if (e.user) { setMe(e.user); setStep("broker"); } else if (e.error) setErr(e.error);
  }), []);
  useEffect(() => { window.nova.authConfigured().then(setCfg); }, []);
  // Someone setting up again keeps the limits and goal they already have.
  useEffect(() => { if (!user) return; api.get<Limits>("/v1/limits").then(setLim).catch(() => {}); api.get<{ value: number | null }>("/v1/settings/goal").then((r) => setGoal(r.value)).catch(() => {}); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function signIn(p: "google" | "apple" | "local") {
    setBusy(p); setErr(null);
    try { const u = p === "local" ? await window.nova.localSignIn() : await window.nova.signIn(p); setMe(u); next(); }
    catch (e) { setErr(cleanErr(e)); }
    finally { setBusy(null); }
  }
  async function useBrain() {
    setBusy("brain"); setErr(null);
    try { await api.post("/v1/brain/choose", brain); setSaved(brain); next(); } catch (e) { setErr(errCode(e).message); } finally { setBusy(null); }
  }
  async function finish() {
    setErr(null);
    try { await api.put("/v1/limits", { ...lim, confirmed: true }); await api.put("/v1/settings/goal", { value: goal }); onDone(me!); }
    catch (e) { setErr(cleanErr(e)); }
  }

  const say: Record<Step, [Act, string]> = {
    welcome: ["hello", "Hi, I'm Nova! I'll keep an eye on your investments so you don't have to."], signin: ["hide", "An account keeps your settings safe. Your money data stays right here."],
    broker: ["coin", "Let's practise with paper money first. No real money moves."], brain: kind === "key" ? ["hide", "Go on, type your key. I'm not looking!"] : ["think", "This is my brain. Connect an AI and I can explain every idea to you."],
    limits: ["guard", "These are my rules. I will never break them, even if you ask nicely."], ready: ["party", "All set! See you tonight with your first briefing."],
  };
  const [act, line] = say[step];
  const back = () => { setErr(null); setStep(STEPS[Math.max(idx - 1, me ? 2 : 0)][0]); };
  const canBack = idx > (me ? 2 : 0);
  const head = (h: string, lead: string) => <><h1>{h}</h1><p className="lead">{lead}</p></>;

  return (
    <div className="ob">
      <aside className="ob-side">
        <div className="ob-brand drag"><Logo size={28} /><b>Nova</b></div>
        <div className="ob-buddy-mid"><span className="sr" aria-live="polite">{line}</span><Nova key={act + line} act={act} size={250} say={line} big /></div>
        <ol className="ob-rail" aria-label="Setup steps">{STEPS.map(([k, l], i) => (
          <li key={k} className={i < idx && !(k === "brain" && !saved) ? "done" : i === idx ? "now" : ""} aria-current={i === idx ? "step" : undefined}><span>{i < idx && !(k === "brain" && !saved) ? "✓" : i + 1}</span>{l}</li>))}</ol>
      </aside>
      <main className="ob-main">
        <div className="ob-top drag"><ThemeSwitch theme={theme} setTheme={setTheme} /></div>
        <div className="ob-scroll" key={step}><div className="ob-body">
          <span className="ob-step">Step {idx + 1} of {STEPS.length}</span>
          {step === "welcome" && <>
            {head("Meet Nova, your investing buddy", "Nova watches your portfolio, does the chart work, and explains every idea in plain words. You stay in charge.")}
            <div className="gl-rises">{FEATS.map(([t, d, h, b]) => (
              <div key={h} className="ob-feat"><span className={"ic pill " + t} style={{ padding: 0, borderRadius: 13 }}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg></span>
                <span><b>{h}</b><small>{b}</small></span></div>))}</div>
          </>}
          {step === "signin" && <>
            {head("Create your account", "Your account only syncs settings. Portfolio data stays on this Mac.")}
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
              <button style={big("var(--card)", "var(--ink)", "var(--line2)")} disabled={!!busy || !cfg.apple} onClick={() => signIn("apple")}><Apple />{busy === "apple" ? "Waiting for Apple…" : "Continue with Apple"}</button>
              <button style={big("var(--card)", "var(--ink)", "var(--line2)")} disabled={!!busy || !cfg.google} onClick={() => signIn("google")}><Google />{busy === "google" ? "Waiting for Google…" : "Continue with Google"}</button>
            </div>
            {(busy === "apple" || busy === "google") && <span className="mut" style={{ fontSize: 12.5, textAlign: "center", marginTop: 10 }}>Finish signing in in your browser, then come back here.</span>}
            <div className="row" style={{ gap: 14, margin: "18px 0 12px", fontSize: 12.5, color: "var(--mut)" }}><span style={{ flex: 1, height: 1, background: "var(--line2)" }} />or use email<span style={{ flex: 1, height: 1, background: "var(--line2)" }} /></div>
            <EmailForm busy={busy} setBusy={setBusy} onUser={(u) => { setMe(u); next(); }} />
            <button className="linkbtn" style={{ alignSelf: "center", marginTop: 14, fontSize: 14 }} disabled={!!busy} onClick={() => signIn("local")}>Continue without an account</button>
          </>}
          {step === "broker" && <>
            {head("Where do you invest?", "Start with paper money. You can connect a real broker any time in Settings.")}
            <div className="ob-brokers">{BROKERS.map(([m, n, t], i) => (
              <div key={n} className={"ob-broker" + (i === 0 ? " on" : "")}><span className="row" style={{ gap: 10 }}><i>{m}</i><b>{n}</b><span className={"pill " + (i === 0 ? "up" : "")}>{i === 0 ? "Ready" : "Later"}</span></span><p>{t}</p></div>))}</div>
          </>}
          {step === "brain" && <>
            {head("Connect your AI", "Pick the AI Nova thinks with. You can change it later in Settings.")}
            <BrainPicker start={kind} onPick={setBrain} onKind={setKind} />
          </>}
          {step === "limits" && <>
            {head("Your goal and safety limits", "Tell Nova what you are saving towards. The limits are rules in code, and Nova cannot change them.")}
            <div className="ob-box ob-goal"><span><b>Your long-term goal</b><small>Scroll to pick what you want to reach</small></span><GoalPicker value={goal} onChange={setGoal} /></div>
            <div className="ob-box"><LimitSliders value={lim} onChange={setLim} /></div>
          </>}
          {step === "ready" && <>
            {head(`You're all set${me?.name && me.provider !== "local" ? `, ${me.name.split(" ")[0]}` : ""}`, "Here is what Nova will work with. You can change any of it in Settings.")}
            <div className="ob-box ob-sum gl-rises">{([["Account", me?.provider === "local" ? "On this Mac" : me?.email ?? me?.name ?? "On this Mac"], ["Broker", "Paper trading"], ["AI", saved ? `${brainName(saved, providers.data)} · connected` : null], ["Long-term goal", goal ? usd(goal) : null], ["Maximum per stock", `${lim.position_pct}%`], ["Maximum stop loss", `${lim.stop_pct}%`]] as [string, string | null][]).map(([a, v]) => (
              <div key={a}><i className={v ? "ok" : ""} aria-hidden="true">{v ? "✓" : ""}</i><span>{a}</span><b>{v ?? "Not set yet"}</b></div>))}</div>
            <div className="hero" style={{ marginTop: 14, padding: "14px 20px", fontSize: 14, borderRadius: 18 }}>Your first ideas are ready. Nova explains each one, and nothing happens until you approve it.</div>
          </>}
          {err && <div className="err" role="alert" style={{ marginTop: 14 }}>{err}</div>}
          <div className="ob-nav">
            {canBack && <button className="btn" onClick={back}>Back</button>}
            <span style={{ flex: 1 }} />
            {(step === "brain" || step === "broker") && <button className="btn" style={{ border: 0, background: "transparent", color: "var(--mut)" }} onClick={next}>Skip for now</button>}
            {step !== "signin" && <button className="btn primary gl" onClick={step === "ready" ? finish : step === "brain" ? useBrain : next} disabled={step === "brain" && (!brain || !!busy)}>{step === "welcome" ? "Let's set you up" : step === "ready" ? "Open Nova" : "Continue"}</button>}
          </div>
          <p className="ob-note">Keys are locked with the macOS Keychain. Portfolio data never leaves this Mac unless you choose.</p>
        </div></div>
      </main>
    </div>
  );
}

const field: React.CSSProperties = { height: 46, padding: "0 16px", borderRadius: 14, border: "1px solid var(--line2)", background: "var(--card)", color: "var(--ink)", fontSize: 15, width: "100%", boxSizing: "border-box" };

function EmailForm({ busy, setBusy, onUser }: { busy: string | null; setBusy: (b: string | null) => void; onUser: (u: User) => void }) {
  const [mode, setMode] = useState<"in" | "up">("up");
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
        <span className="row" style={{ justifyContent: "space-between" }}>Password{mode === "in" && <button type="button" onClick={forgot} style={{ border: 0, background: "none", color: "var(--link)", fontSize: 12.5, padding: 0 }}>Forgot password?</button>}</span>
        <input style={field} type="password" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete={mode === "up" ? "new-password" : "current-password"} placeholder={mode === "up" ? "At least 8 characters" : ""} />
      </label>
      <button className="btn dark" style={{ height: 48, borderRadius: 24, fontSize: 15 }} disabled={!valid || !!busy}>{busy === "email" ? "One moment…" : mode === "in" ? "Sign in" : "Create account"}</button>
      {msg.ok && <div className="pill up" style={{ padding: "10px 12px", borderRadius: 10, fontWeight: 500, fontSize: 13 }}>{msg.ok}</div>}
      {msg.err && <div className="err" role="alert">{msg.err}</div>}
      <span className="mut" style={{ fontSize: 13, textAlign: "center" }}>
        {mode === "in" ? "New to Nova? " : "Already have an account? "}
        <button type="button" onClick={() => { setMode(mode === "in" ? "up" : "in"); setMsg({}); }} style={{ border: 0, background: "none", color: "var(--link)", fontWeight: 600, padding: 0 }}>{mode === "in" ? "Create an account" : "Sign in"}</button>
      </span>
    </form>
  );
}
