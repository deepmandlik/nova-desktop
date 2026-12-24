import { Account, Order, useData } from "../api";
import { Logo } from "./ui";

export type Page = "home" | "talk" | "portfolio" | "chart" | "orders" | "strategies" | "research";

export const I = (d: string) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>;
export const ICONS = {
  home: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z",
  talk: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z",
  portfolio: "M4 20V10M10 20V4M16 20v-7M21 20H3",
  chart: "M3 17l6-6 4 4 8-8M15 7h6v6",
  orders: "M9 18h6M10 21h4M8.5 15a6.5 6.5 0 1 1 7 0v3h-7z",
  strategies: "M12 3l9 5-9 5-9-5zM3 13l9 5 9-5",
  research: "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM21 21l-5-5",
  settings: "M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z",
  help: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6V14M12 17h.01",
};

const ITEMS: [Page, string][] = [["home", "Home"], ["talk", "Talk"], ["portfolio", "Portfolio"], ["chart", "Chart"], ["orders", "Ideas"], ["strategies", "Strategies"], ["research", "Research"]];

export function Sidebar({ page, go, waiting, mini, openSettings }: {
  page: Page; go: (p: Page) => void; waiting: number; mini: boolean; openSettings: (tab?: string) => void;
}) {
  const accts = useData<Account[]>("/v1/accounts");
  const brain = useData<{ value: { kind: string } | null }>("/v1/settings/brain");
  const orders = useData<Order[]>("/v1/orders");
  const steps: [string, boolean, () => void][] = [
    ["Set your limits", true, () => openSettings("brokers")],
    ["Connect your AI", !!brain.data?.value, () => openSettings("brain")],
    ["Place a paper trade", (orders.data ?? []).some((o) => o.state === "filled"), () => go("orders")],
    ["Connect a real broker", (accts.data ?? []).some((a) => a.kind !== "paper" && a.tradable), () => openSettings("brokers")],
  ];
  const done = steps.filter((s) => s[1]).length;
  return (
    <aside className={"side" + (mini ? " mini" : "")}>
      <div className="brand"><Logo size={28} /><b>Nova</b></div>
      <nav className="nav" aria-label="Main">
        {ITEMS.map(([k, label]) => (
          <button key={k} className={page === k ? "on" : ""} onClick={() => go(k)} aria-current={page === k ? "page" : undefined} title={mini ? label : undefined}>
            {I(ICONS[k])}<span className="lbl">{label}</span>
            {k === "orders" && waiting > 0 && <span className="badge">{waiting}</span>}
          </button>
        ))}
      </nav>
      <div className="side-gap" />
      {done < steps.length && (
        <div className="setup">
          <h4>Set up Nova<small>{done} of {steps.length}</small></h4>
          <div className="bar"><i style={{ width: `${(done / steps.length) * 100}%` }} /></div>
          {steps.map(([l, ok, f]) => (
            <button key={l} onClick={f}>
              <span className={"ck" + (ok ? " done" : "")}>{ok && <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.5"><path d="M5 12l5 5 9-10" /></svg>}</span>
              <span className={ok ? "done-t" : ""}>{l}</span>
            </button>))}
        </div>)}
      <nav className="nav">
        <button onClick={() => openSettings()} title={mini ? "Settings" : undefined}>{I(ICONS.settings)}<span className="lbl">Settings</span></button>
      </nav>
    </aside>
  );
}
