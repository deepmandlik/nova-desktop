import { Logo } from "./ui";

export type Page = "home" | "talk" | "portfolio" | "chart" | "orders" | "strategies" | "research" | "settings";

const ITEMS: [Page, string, string][] = [
  ["home", "Home", "M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"],
  ["talk", "Talk", "M4 5h16v11H8l-4 4z"],
  ["portfolio", "Portfolio", "M4 20V10M10 20V4M16 20v-7M22 20H2"],
  ["chart", "Chart", "M3 17l6-6 4 4 8-8M15 7h6v6"],
  ["orders", "Orders", "M6 3h12v18l-6-4-6 4z"],
  ["strategies", "Strategies", "M12 3l9 5-9 5-9-5zM3 13l9 5 9-5"],
  ["research", "Research", "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM21 21l-5-5"],
  ["settings", "Settings", "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM3 12h2M19 12h2M12 3v2M12 19v2"],
];

export function Sidebar({ page, go, waiting, user, theme, setTheme }: {
  page: Page; go: (p: Page) => void; waiting: number; user?: string; theme: string; setTheme: (t: string) => void;
}) {
  return (
    <aside className="side drag">
      <div className="brand"><Logo /><div><b>Nova</b><small>Your investing agent</small></div></div>
      <nav className="nav nodrag" aria-label="Main">
        {ITEMS.map(([k, label, d]) => (
          <button key={k} className={page === k ? "on" : ""} onClick={() => go(k)} aria-current={page === k ? "page" : undefined}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>
            {label}
            {k === "orders" && waiting > 0 && <span className="badge">{waiting}</span>}
          </button>
        ))}
      </nav>
      <div className="side-foot nodrag">
        <span>{user ?? "Signed in"}</span>
        <span className="row"><span style={{ flex: 1 }}>Paper mode</span>
          <button className="btn" style={{ height: 26, padding: "0 8px", fontSize: 12 }} onClick={() => setTheme(theme === "dark" ? "light" : "dark")}>{theme === "dark" ? "Light" : "Dark"}</button>
        </span>
      </div>
    </aside>
  );
}
