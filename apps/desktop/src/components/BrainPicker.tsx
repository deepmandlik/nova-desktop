import { useCallback, useEffect, useRef, useState } from "react";
import { api, Brain, BrainKind, BrainStatus, BrainTest, cap, errCode, Provider, useData } from "../api";

const OPTIONS: [BrainKind, string, string][] = [["claude-code", "Claude Code on this Mac", "Uses your Claude plan"], ["codex", "Codex on this Mac", "Uses your ChatGPT plan"], ["key", "API key", "Use a key from Anthropic, OpenAI, Google and others"]];
const GET: Record<string, string> = { "claude-code": "https://docs.claude.com/en/docs/claude-code/setup", codex: "https://developers.openai.com/codex/cli" };
const NAME: Record<string, string> = { "claude-code": "Claude Code", codex: "Codex" };
export const brainName = (b: Brain | null | undefined, providers?: Provider[] | null) => !b ? "" : b.kind === "key" ? `${providers?.find((p) => p.id === b.provider)?.label ?? "API"} key` : NAME[b.kind];

type Mark = "ok" | "wait" | "bad" | "none";

/** Pick the AI Nova thinks with, and see that it really works. `onPick` gets the choice once it can be used, null until then. */
export function BrainPicker({ start = "claude-code", onPick, onKind }: { start?: BrainKind; onPick: (b: Brain | null) => void; onKind?: (k: BrainKind) => void }) {
  const [kind, setKind] = useState<BrainKind>(start);
  const pick = (k: BrainKind) => { setKind(k); onPick(null); onKind?.(k); };
  return (
    <>
      <div role="radiogroup" aria-label="How to connect" className="bp-opts">
        {OPTIONS.map(([k, h, b]) => (
          <label key={k} className={"bp-opt" + (k === kind ? " on" : "")}><input type="radio" name="brain" checked={k === kind} onChange={() => pick(k)} /><span><b>{h}</b><small>{b}</small></span></label>))}
      </div>
      {kind === "key" ? <KeyBox onPick={onPick} /> : <Checks key={kind} kind={kind} onPick={onPick} />}
      <p className="bp-note">Your questions, and the parts of your portfolio needed to answer them, go to the AI you pick. It can suggest ideas. It can never place a trade.</p>
    </>
  );
}

function Checks({ kind, onPick }: { kind: "claude-code" | "codex"; onPick: (b: Brain | null) => void }) {
  const [st, setSt] = useState<BrainStatus | null>(null);
  const [test, setTest] = useState<BrainTest | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [waiting, setWaiting] = useState(false);
  const live = useRef(true);
  const poll = useRef(0);
  const tell = useRef(onPick); tell.current = onPick;

  const run = useCallback(async () => {
    setTest(null);
    try { const r = await api.post<BrainTest>("/v1/brain/test", { kind }); if (live.current) { setTest(r); tell.current(r.reply ? { kind, provider: null } : null); } }
    catch (e) { if (live.current) { setTest({ tools: false, reply: false, seconds: null, error: errCode(e).message }); tell.current(null); } }
  }, [kind]);
  const look = useCallback(async () => {
    setErr(null);
    try {
      const s = await api.get<BrainStatus>(`/v1/brain/status?kind=${kind}`);
      if (!live.current) return s;
      setSt(s); tell.current(s.state === "ready" ? { kind, provider: null } : null);
      return s;
    } catch (e) { if (live.current) setErr(errCode(e).message); return null; }
  }, [kind]);
  const check = useCallback(async () => { setTest(null); if ((await look())?.state === "ready" && live.current) run(); }, [look, run]);
  useEffect(() => { live.current = true; check(); return () => { live.current = false; clearInterval(poll.current); }; }, [check]);

  async function signIn() {
    setErr(null);
    try { await api.post("/v1/brain/login", { kind }); } catch (e) { setErr(errCode(e).message); return; }
    setWaiting(true); setTest(null);
    // An expired login still says "signed in", so in that case the user tells Nova when it is done.
    if (st?.state === "ready") return;
    const from = Date.now(); clearInterval(poll.current);
    poll.current = window.setInterval(async () => {
      const s = await look();
      if (s?.signed_in || Date.now() - from > 180_000) { clearInterval(poll.current); if (!live.current) return; setWaiting(false); if (s?.signed_in) run(); else setErr("Sign-in didn't finish within 3 minutes. Start it again when you're ready."); }
    }, 2500);
  }

  const name = NAME[kind], ready = st?.state === "ready", out = ready && /signed out/i.test(test?.error ?? "");
  const rows: [string, string, Mark][] = [
    [st && !st.installed ? `${name} is not on this Mac` : st ? `${name} found` : `Looking for ${name}`, st?.path?.replace(/^\/Users\/[^/]+/, "~").replace("/Applications/Codex.app/Contents/Resources/codex", "Codex app") ?? "", !st ? "wait" : st.installed ? "ok" : "bad"],
    [out || st?.state === "not_signed_in" ? "Not signed in" : "Signed in", ready && !out ? `${kind === "codex" ? "" : "Claude "}${cap(st.plan ?? "account")}` : "", !st || !st.installed ? "none" : out || !st.signed_in ? "bad" : "ok"],
    ["Nova tools reachable", test && !out ? (test.tools ? "Yes" : "No") : ready && !waiting && !test ? "Checking…" : "", test ? (test.tools ? "ok" : out ? "none" : "bad") : ready && !waiting ? "wait" : "none"],
    ["Test reply", test?.reply ? `${test.seconds} seconds` : test ? "" : ready && !waiting ? "Waiting" : "", test ? (test.reply ? "ok" : out ? "none" : "bad") : "none"],
  ];
  return (
    <div className="bp-box">
      {rows.map(([t, s, m]) => <div key={t} className="bp-check"><i className={m} aria-hidden="true">{m === "ok" ? "✓" : m === "bad" ? "!" : ""}</i><span>{t}</span><small>{s}</small></div>)}
      {(err || (test?.error && !out) || st?.error) && <div className="err" role="alert">{err ?? test?.error ?? st?.error}</div>}
      <div className="bp-act" role="status">
        {st && !st.installed && <><button className="btn primary" onClick={() => window.open(GET[kind])}>How to get it</button><button className="btn" onClick={check}>I've installed it</button></>}
        {waiting && <span className="mut row" style={{ gap: 8 }}><i className="spinner" aria-hidden="true" />Finish signing in in the Terminal window and your browser.</span>}
        {waiting && ready && <button className="btn" onClick={() => { setWaiting(false); run(); }}>I've signed in</button>}
        {!waiting && (out || st?.state === "not_signed_in") && <button className="btn primary" onClick={signIn}>Sign in to {name}</button>}
        {!waiting && !out && ((test && !test.reply) || st?.state === "error" || err) && <button className="btn" onClick={check}>Try again</button>}
      </div>
    </div>);
}

function KeyBox({ onPick }: { onPick: (b: Brain | null) => void }) {
  const list = useData<Provider[]>("/v1/brain/providers");
  const [prov, setProv] = useState("anthropic");
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok?: string; err?: string }>({});
  const cur = list.data?.find((p) => p.id === prov);
  const tell = useRef(onPick); tell.current = onPick;
  useEffect(() => { setKey(""); setMsg(cur?.saved ? { ok: `Your ${cur.label} key is saved on this Mac.` } : {}); tell.current(cur?.saved ? { kind: "key", provider: prov } : null); }, [prov, cur?.saved]); // eslint-disable-line react-hooks/exhaustive-deps
  async function test(e: React.FormEvent) {
    e.preventDefault(); if (!key.trim() || busy) return;
    setBusy(true); setMsg({});
    try { await window.nova.saveKey(prov, key); setKey(""); setMsg({ ok: `It works. Your ${cur?.label} key is saved on this Mac.` }); tell.current({ kind: "key", provider: prov }); }
    catch (x) { setMsg({ err: errCode(x).message }); tell.current(null); } finally { setBusy(false); }
  }
  return (
    <form className="bp-box keybox" onSubmit={test}>
      <b>Which provider is your key from?</b>
      <div role="group" aria-label="Provider" className="bp-provs">{(list.data ?? []).map((p) => <button type="button" key={p.id} aria-pressed={p.id === prov} onClick={() => setProv(p.id)}><b>{p.label}</b><small>{p.makes}</small></button>)}</div>
      <div className="bp-key"><input type="password" autoComplete="off" spellCheck={false} value={key} onChange={(e) => { setKey(e.target.value); if (msg.err) setMsg({}); }} aria-label={`Your ${cur?.label ?? ""} key`} placeholder={cur?.saved ? "Paste a new key to replace it" : `Paste your ${cur?.label ?? ""} key`} />
        <button className="btn" disabled={!key.trim() || busy}>{busy ? "Testing…" : "Test key"}</button></div>
      {msg.ok && <div className="okmsg" role="status">{msg.ok}</div>}{msg.err && <div className="err" role="alert">{msg.err}</div>}
      <small className="mut">You pay the provider for what you use. {cur && <button type="button" className="linkbtn" onClick={() => window.open(cur.keys)}>Where do I find my key?</button>}</small>
    </form>);
}
