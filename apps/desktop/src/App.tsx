import type React from "react";
import { useEffect, useState } from "react";
import { api, Call, User } from "./api";
import { Page, Sidebar } from "./components/Sidebar";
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
  const [waiting, setWaiting] = useState(0);
  const [theme, setTheme] = useState(() => localStorage.getItem("theme") ?? (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"));

  useEffect(() => { document.documentElement.dataset.theme = theme; localStorage.setItem("theme", theme); }, [theme]);
  useEffect(() => { api.get<User | null>("/v1/auth/user").then(setUser).catch(() => setUser(null)); }, []);
  useEffect(() => {
    if (!user) return;
    const t = () => api.get<Call[]>("/v1/calls?status=new").then((c) => setWaiting(c.length)).catch(() => {});
    t();
    const i = setInterval(t, 15000);
    return () => clearInterval(i);
  }, [user, page]);

  if (user === undefined) return <div className="empty">Starting Nova…</div>;
  if (!user || localStorage.getItem("onboarded") !== "1")
    return <Onboarding user={user} onDone={(u) => { localStorage.setItem("onboarded", "1"); setUser(u); }} />;

  const pages: Record<Page, React.ReactElement> = {
    home: <Home go={setPage} />, talk: <Talk />, portfolio: <Portfolio />, chart: <ChartPage />,
    orders: <Orders />, strategies: <Strategies go={setPage} />, research: <Research />,
    settings: <Settings user={user} onSignOut={async () => { await window.nova.signOut(); localStorage.removeItem("onboarded"); setUser(null); }} />,
  };
  return (
    <div className="shell">
      <Sidebar page={page} go={setPage} waiting={waiting} user={user.name || user.email} theme={theme} setTheme={setTheme} />
      <main className="main">{pages[page]}</main>
    </div>
  );
}
