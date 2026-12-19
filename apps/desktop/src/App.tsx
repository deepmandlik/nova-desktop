import type React from "react";
import { useEffect, useState } from "react";
import { api, Call, User } from "./api";
import { I, Page, Sidebar } from "./components/Sidebar";
import { ChartPage } from "./pages/Chart";
import { Home } from "./pages/Home";
import { Onboarding } from "./pages/Onboarding";
import { Orders } from "./pages/Orders";
import { Portfolio } from "./pages/Portfolio";
import { Research } from "./pages/Research";
import { Settings } from "./pages/Settings";
import { Strategies } from "./pages/Strategies";
import { Talk } from "./pages/Talk";

export default function App() {
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [page, setPage] = useState<Page>("home");
  const [settings, setSettings] = useState<string | null>(null);
  const [waiting, setWaiting] = useState(0);
  const [unread, setUnread] = useState(0);
  const [mini, setMini] = useState(() => localStorage.getItem("side-mini") === "1");
  const [theme, setTheme] = useState(() => localStorage.getItem("theme") ?? (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"));

  useEffect(() => { document.documentElement.dataset.theme = theme; localStorage.setItem("theme", theme); }, [theme]);
  useEffect(() => { localStorage.setItem("side-mini", mini ? "1" : "0"); }, [mini]);
  useEffect(() => { api.get<User | null>("/v1/auth/user").then(setUser).catch(() => setUser(null)); }, []);
  useEffect(() => {
    if (!user) return;
    const t = () => {
      api.get<Call[]>("/v1/calls?status=new").then((c) => setWaiting(c.length)).catch(() => {});
      api.get<{ read: number }[]>("/v1/notifications").then((n) => setUnread(n.filter((x) => !x.read).length)).catch(() => {});
    };
    t();
    const i = setInterval(t, 15000);
    return () => clearInterval(i);
  }, [user, page, settings]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "\\") setMini((m) => !m);
      if ((e.metaKey || e.ctrlKey) && e.key === ",") setSettings("general");
      if (e.key === "Escape") setSettings(null);
    };
    addEventListener("keydown", k);
    return () => removeEventListener("keydown", k);
  }, []);

  if (user === undefined) return <div className="empty">Starting Nova…</div>;
  if (!user || localStorage.getItem("onboarded") !== "1")
    return <Onboarding user={user} onDone={(u) => { localStorage.setItem("onboarded", "1"); setUser(u); }} />;

  const pages: Record<Page, React.ReactElement> = {
    home: <Home go={setPage} name={user.name} />, talk: <Talk />, portfolio: <Portfolio />, chart: <ChartPage />,
    orders: <Orders />, strategies: <Strategies go={setPage} />, research: <Research />,
  };
  const initials = (user.name || user.email || "N").split(/[\s@]/).filter(Boolean).slice(0, 2).map((s) => s[0]!.toUpperCase()).join("");
  return (
    <div className="app">
      <header className="topbar drag">
        <button className="ib" onClick={() => setMini(!mini)} aria-label={mini ? "Show sidebar" : "Hide sidebar"} title="Toggle sidebar (⌘\)">{I("M4 5h16v14H4zM9 5v14")}</button>
        <span className="sp" />
        <span className="mode" title="Orders go to the paper account"><i />Paper trading</span>
        <button className="ib" onClick={() => setTheme(theme === "dark" ? "light" : "dark")} aria-label="Switch theme" title="Switch theme">
          {theme === "dark" ? I("M12 3v2M12 19v2M5 5l1.5 1.5M17.5 17.5L19 19M3 12h2M19 12h2M5 19l1.5-1.5M17.5 6.5L19 5M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z") : I("M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z")}
        </button>
        <button className="ib" style={{ position: "relative" }} onClick={() => setSettings("notifications")} aria-label={`Notifications, ${unread} unread`} title="Notifications">
          {I("M6 8a6 6 0 1 1 12 0c0 7 3 8 3 8H3s3-1 3-8M10 21h4")}
          {unread > 0 && <span style={{ position: "absolute", top: 6, right: 7, width: 8, height: 8, borderRadius: "50%", background: "var(--down)", border: "2px solid var(--frame)" }} />}
        </button>
        <button className="ib" onClick={() => setSettings("account")} aria-label="Account" title={user.email ?? "Account"}>
          <span style={{ width: 26, height: 26, borderRadius: "50%", background: "var(--accent-soft)", color: "var(--accent)", display: "grid", placeItems: "center", fontSize: 11, fontWeight: 700 }}>{initials}</span>
        </button>
      </header>
      <div className="shell">
        <Sidebar page={page} go={setPage} waiting={waiting} mini={mini} openSettings={(t) => setSettings(t ?? "general")} />
        <main className="main">{pages[page]}</main>
      </div>
      {settings && <Settings tab={settings} setTab={setSettings} onClose={() => setSettings(null)} user={user} theme={theme} setTheme={setTheme}
        onSignOut={async () => { await window.nova.signOut(); localStorage.removeItem("onboarded"); setSettings(null); setUser(null); }} />}
    </div>
  );
}
