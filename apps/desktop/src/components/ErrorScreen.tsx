import { Component, ReactNode, useState } from "react";
import { Buddy, Mood } from "./Buddy";

export type Action = { label: string; onClick: () => void | Promise<void>; primary?: boolean };

/** One layout for every blocking error: what happened, what it means for the user, and a way out. Never blames the user. */
export function ErrorScreen({ title, body, actions, details, mood = "worried", inline }: {
  title: string; body: ReactNode; actions: Action[]; details?: string; mood?: Mood; inline?: boolean;
}) {
  const [busy, setBusy] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const run = async (a: Action) => { setBusy(a.label); try { await a.onClick(); } finally { setBusy(null); } };
  return (
    <div className={"errscreen" + (inline ? " inline" : "")} role="alert">
      <div className="drag errscreen-bar" />
      <div className="errscreen-body">
        <Buddy mood={mood} size={inline ? 120 : 170} />
        <h1>{title}</h1>
        <div className="lead">{body}</div>
        <div className="row" style={{ gap: 10, justifyContent: "center", flexWrap: "wrap" }}>
          {actions.map((a) => (
            <button key={a.label} className={"btn" + (a.primary ? " primary" : "")} style={{ height: 42, padding: "0 22px" }} disabled={!!busy} onClick={() => run(a)}>
              {busy === a.label ? "One moment…" : a.label}
            </button>))}
        </div>
        {details && <div className="errdetails">
          <button className="linkbtn" onClick={() => setOpen(!open)} aria-expanded={open}>{open ? "Hide details" : "Show details"}</button>
          {open && <>
            <pre>{details}</pre>
            <button className="linkbtn" onClick={async () => { await navigator.clipboard.writeText(details); setCopied(true); }}>{copied ? "Copied" : "Copy details"}</button>
          </>}
        </div>}
      </div>
    </div>
  );
}

/** Catches render crashes in a page so one broken screen never blanks the whole app. */
export class Boundary extends Component<{ children: ReactNode; resetKey?: unknown }, { error: Error | null; key?: unknown }> {
  state: { error: Error | null; key?: unknown } = { error: null, key: this.props.resetKey };
  static getDerivedStateFromError(error: Error) { return { error }; }
  static getDerivedStateFromProps(p: { resetKey?: unknown }, s: { error: Error | null; key?: unknown }) {
    return p.resetKey !== s.key ? { error: null, key: p.resetKey } : null;
  }
  render() {
    if (!this.state.error) return this.props.children;
    return <ErrorScreen inline title="This screen hit a problem" body="Your portfolio and orders are safe. Reloading the screen usually fixes it."
      details={`${this.state.error.message}\n\n${this.state.error.stack ?? ""}`.slice(0, 4000)}
      actions={[{ label: "Reload screen", primary: true, onClick: () => this.setState({ error: null }) }, { label: "Restart Nova", onClick: () => location.reload() }]} />;
  }
}
