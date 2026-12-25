import type React from "react";
import { useEffect, useState } from "react";
import { api, Call, cleanErr, User } from "./api";
import { Boundary, ErrorScreen } from "./components/ErrorScreen";
import { Bell } from "./components/Bell";
import { Nova } from "./components/Nova";
import { I, Page, Sidebar } from "./components/Sidebar";
import { ThemeButton } from "./components/ui";
import { ChartPage } from "./pages/Chart";
import { Home } from "./pages/Home";
import { Onboarding } from "./pages/Onboarding";
import { Orders } from "./pages/Orders";
import { Portfolio } from "./pages/Portfolio";
import { Research } from "./pages/Research";
import { Settings } from "./pages/Settings";
import { Talk } from "./pages/Talk";

export default function App() {
  const [boot, setBoot] = useState<{ ok: boolean; error: string | null } | null>(null);
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [userErr, setUserErr] = useState<string | null>(null);
  const [page, setPage] = useState<Page>("home");
  const [ideas, setIdeas] = useState<{ n: number; start: "work" | "list" }>({ n: 0, start: "work" });
  const [settings, setSettings] = useState<string | null>(null);
  const [full, setFull] = useState(false);
  const [bell, setBell] = useState(false);
  const [waiting, setWaiting] = useState(0);
  const [onboarded, setOnboarded] = useState(() => localStorage.getItem("onboarded") === "1");
  const [tick, setTick] = useState(0);
  const [unread, setUnread] = useState(0);
  const [online, setOnline] = useState(navigator.onLine);
  const [mini, setMini] = useState(() => localStorage.getItem("side-mini") === "1");
  const [theme, setTheme] = useState(() => localStorage.getItem("theme") ?? (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"));

  useEffect(() => { document.documentElement.dataset.theme = theme; localStorage.setItem("theme", theme); }, [theme]);
  useEffect(() => { localStorage.setItem("side-mini", mini ? "1" : "0"); }, [mini]);
  const loadUser = () => { setUserErr(null); return api.get<User | null>("/v1/auth/user").then(setUser).catch((e) => setUserErr(cleanErr(e))); };
  useEffect(() => { window.nova.boot().then((b) => { setBoot(b); if (b.ok) loadUser(); }); }, []);
  useEffect(() => window.nova.onEngineLost((m) => setBoot({ ok: false, error: m })), []);
  useEffect(() => { const off = () => setOnline(false), on = () => setOnline(true); addEventListener("offline", off); addEventListener("online", on); return () => { removeEventListener("offline", off); removeEventListener("online", on); }; }, []);
  useEffect(() => {
    if (!user) return;
    const t = () => {
      api.get<Call[]>("/v1/calls?status=new").then((c) => setWaiting(c.length)).catch(() => {});
      api.get<{ read: number }[]>("/v1/notifications").then((n) => setUnread(n.filter((x) => !x.read).length)).catch(() => {});
    };
    t();
    const i = setInterval(t, 15000);
    return () => clearInterval(i);
  }, [user, page, settings, tick]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "\\") setMini((m) => !m);
      if ((e.metaKey || e.ctrlKey) && e.key === ",") setSettings("general");
      if (e.key === "Escape") setSettings(null);
    };
    addEventListener("keydown", k);
    return () => removeEventListener("keydown", k);
  }, []);

  const retry = async () => { const b = await window.nova.retry(); setBoot(b); if (b.ok) await loadUser(); };
  const details = async () => (await window.nova.log()) || "No engine output was captured.";
  if (!boot) return <Starting />;
  if (!boot.ok) return <EngineDown error={boot.error} retry={retry} details={details} />;
  if (userErr) return <ErrorScreen title="Nova couldn't open your data" body="Your saved portfolio is still on this Mac. Try again, and if it keeps happening, restart Nova."
    details={userErr} actions={[{ label: "Try again", primary: true, onClick: loadUser }, { label: "Restart engine", onClick: retry }]} />;
  if (user === undefined) return <Starting />;
  if (!user || !onboarded)
    return <Onboarding user={user} theme={theme} setTheme={setTheme} onDone={(u) => { localStorage.setItem("onboarded", "1"); setOnboarded(true); setUser(u); }} />;

  // The sidebar opens Ideas on "Nova at work" every time. "Review" on Home goes straight to the ideas.
  const goTo = (start: "work" | "list") => (p: Page) => { if (p === "orders") setIdeas((x) => ({ n: x.n + 1, start })); setPage(p); };
  const pages: Record<Page, React.ReactElement> = {
    home: <Home go={goTo("list")} name={user.name} />, talk: <Talk go={setPage} />, portfolio: <Portfolio />, chart: <ChartPage theme={theme} setFull={setFull} />,
    orders: <Orders key={ideas.n} start={ideas.start} go={setPage} onChange={() => setTick((t) => t + 1)} />, research: <Research go={setPage} />,
  };
  const initials = (user.name || user.email || "N").split(/[\s@]/).filter(Boolean).slice(0, 2).map((s) => s[0]!.toUpperCase()).join("");
  return (
    <div className={full && page === "chart" ? "app full" : "app"}>
      {full && page === "chart" && <div className="fullgrip drag" />}
      <header className="topbar drag">
        <button className="ib" onClick={() => setMini(!mini)} aria-label={mini ? "Show sidebar" : "Hide sidebar"} title="Toggle sidebar (⌘\)">{I("M4 5h16v14H4zM9 5v14")}</button>
        <span className="sp" />{page === "chart" && !settings && <span className="topnova" aria-hidden="true"><Nova act="look" size={47} /></span>}
        <span className="mode" title="Orders go to the paper account"><i />Paper trading</span>
        <ThemeButton theme={theme} setTheme={setTheme} />
        <button className="ib" style={{ position: "relative" }} onClick={() => setBell(!bell)} aria-expanded={bell} data-bell aria-label={`Notifications, ${unread} unread`} title="Notifications">
          {I("M6 8a6 6 0 1 1 12 0c0 7 3 8 3 8H3s3-1 3-8M10 21h4")}
          {unread > 0 && <span style={{ position: "absolute", top: 6, right: 7, width: 8, height: 8, borderRadius: "50%", background: "var(--down)", border: "2px solid var(--frame)" }} />}
        </button>
        <button className="ib" onClick={() => setSettings("account")} aria-label="Account" title={user.email ?? "Account"}>
          <span style={{ width: 26, height: 26, borderRadius: "50%", background: "var(--accent)", color: "var(--accent-ink)", display: "grid", placeItems: "center", fontSize: 11, fontWeight: 700 }}>{initials}</span>
        </button>
      </header>
      <div className="shell">
        <Sidebar page={page} go={goTo("work")} waiting={waiting} mini={mini} openSettings={(t) => setSettings(t ?? "general")} />
        <main className="main">
          {!online && <div className="banner warn" role="status">You're offline. Prices and Nova's answers won't update until you're back online. Your portfolio is still here.</div>}
          <Boundary resetKey={page}>{pages[page]}</Boundary>
        </main>
      </div>
      {bell && <Bell onClose={() => setBell(false)} onRead={() => setUnread(0)} openSettings={() => { setBell(false); setSettings("notifications"); }} />}
      {settings && <Settings tab={settings} setTab={setSettings} onClose={() => setSettings(null)} user={user} theme={theme} setTheme={setTheme}
        onSignOut={async () => { await window.nova.signOut(); localStorage.removeItem("onboarded"); setOnboarded(false); setSettings(null); setUser(null); }} />}
    </div>
  );
}

function Starting() {
  return <div className="errscreen"><div className="drag errscreen-bar" /><div className="errscreen-body"><span className="spinner" aria-hidden="true" /><span className="mut">Starting Nova…</span></div></div>;
}

function EngineDown({ error, retry, details }: { error: string | null; retry: () => Promise<void>; details: () => Promise<string> }) {
  const [log, setLog] = useState<string>("");
  useEffect(() => { details().then(setLog); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return <ErrorScreen title="Nova's engine isn't running"
    body={<>{(error ?? "The part of Nova that keeps your portfolio didn’t start").replace(/\.?$/, ".")} Nothing was lost: your data stays on this Mac, and no orders were sent.</>}
    details={log} actions={[{ label: "Start it again", primary: true, onClick: retry }, { label: "Quit Nova", onClick: () => window.close() }]} />;
}
