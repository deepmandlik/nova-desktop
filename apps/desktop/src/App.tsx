import { useCallback, useEffect, useRef, useState } from "react";
import { api, Call, cleanErr, User } from "./api";
import { useChat } from "./chat";
import { Bell } from "./components/Bell";
import { Boundary, ErrorScreen } from "./components/ErrorScreen";
import { NovaPanel, Tip } from "./components/NovaChat";
import { remember, Strip } from "./components/Strip";
import { yahoo } from "./market";
import { ChartFrame, Job } from "./pages/Chart";
import { Company } from "./pages/Company";
import { Home } from "./pages/Home";
import { Onboarding } from "./pages/Onboarding";
import { Orders } from "./pages/Orders";
import { Portfolio } from "./pages/Portfolio";
import { Brokers } from "./pages/Brokers";
import { Research } from "./pages/Research";
import { Settings, useSetup } from "./pages/Settings";
import { afterClose, findTab, Go, inFrame, labelOf, Page, readTabs, Tab } from "./tabs";

/** What Nova offers on each page. */
const TIPS: Partial<Record<Page, { hello: string; hint: string; tips: Tip[] }>> = {
  portfolio: { hello: "I can see what you own, your limits and how you did.", hint: "Ask about your portfolio", tips: [["portfolio", "Review my portfolio"], ["brain", "What is my biggest risk?"], ["chart", "How did I do against the market?"]] },
  company: { hello: "I can explain these numbers or read the chart.", hint: "Ask about this company", tips: [["research", "What does this company do?"], ["brain", "What could go wrong with it?"], ["portfolio", "Does it fit my portfolio?"]] },
  orders: { hello: "I can explain any idea and what could go wrong.", hint: "Ask about your ideas", tips: [["ideas", "Which idea is the best one, and why?"], ["brain", "What could go wrong with my ideas?"], ["portfolio", "How would they change my portfolio?"]] },
  research: { hello: "I can compare companies and explain the numbers.", hint: "Ask about a company", tips: [["research", "Which of my stocks looks weakest?"], ["portfolio", "What am I missing in my portfolio?"]] },
};
const OTHER = { hello: "Ask me about this page, a company or your portfolio.", hint: "Ask Nova", tips: [["portfolio", "Review my portfolio"], ["brain", "What is my biggest risk?"]] as Tip[] };

export default function App() {
  const [boot, setBoot] = useState<{ ok: boolean; error: string | null } | null>(null);
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [userErr, setUserErr] = useState<string | null>(null);
  const [{ tabs, on }, setTabs] = useState(() => readTabs(localStorage.getItem("tabs")));
  const [job, setJob] = useState<Job | null>(null);
  const [frame, setFrame] = useState(false); // the chart's frame starts with the first tab that needs it, and then stays
  const [watch, setWatch] = useState<{ symbol: string; n: number } | null>(null), [watched, setWatched] = useState<string[] | null>(null);
  const [idea, setIdea] = useState<string | null>(null);
  const [focus, setFocus] = useState(0);
  const [plusKey, setPlusKey] = useState(0);
  const [nova, setNova] = useState(() => localStorage.getItem("nova-panel") !== "0");
  const chat = useChat();
  const lastChart = useRef<string | undefined>(undefined), live = useRef<Tab[]>(tabs); live.current = tabs;
  const [settings, setSettings] = useState<string | null>(null);
  const todo = useSetup(`${settings}${user?.id}`);
  const [full, setFull] = useState(false);
  const [bell, setBell] = useState(false);
  const [waiting, setWaiting] = useState(0);
  const [onboarded, setOnboarded] = useState(() => localStorage.getItem("onboarded") === "1");
  const [tick, setTick] = useState(0);
  const [unread, setUnread] = useState(0);
  const [online, setOnline] = useState(navigator.onLine);
  // "auto" follows the Mac, also while Nova is open.
  const [look, setTheme] = useState(() => localStorage.getItem("theme") ?? "auto"), [macDark, setMacDark] = useState(() => matchMedia("(prefers-color-scheme: dark)").matches);
  const theme = look === "auto" ? (macDark ? "dark" : "light") : look;
  useEffect(() => { const m = matchMedia("(prefers-color-scheme: dark)"), f = () => setMacDark(m.matches); m.addEventListener("change", f); return () => m.removeEventListener("change", f); }, []);

  useEffect(() => { document.documentElement.dataset.theme = theme; localStorage.setItem("theme", look); }, [theme, look]);
  useEffect(() => { localStorage.setItem("nova-panel", nova ? "1" : "0"); }, [nova]);
  useEffect(() => { localStorage.setItem("tabs", JSON.stringify({ tabs, on })); }, [tabs, on]);
  const tab = tabs.find((t) => t.id === on) ?? tabs[0], page = tab.page;
  useEffect(() => { if (inFrame(page)) setFrame(true); if (page === "chart") lastChart.current = tab.id; }, [page, tab.id]);

  const go: Go = useCallback((p, to = {}) => {
    setSettings(null);
    const id = crypto.randomUUID();
    const old = p === "chart" && to.fresh ? undefined : findTab(live.current, p, to.symbol, lastChart.current);
    setTabs((x) => (old ? { ...x, on: old.id } : { tabs: [...x.tabs, { id, page: p, symbol: to.symbol && yahoo(to.symbol), name: to.name }], on: id }));
    if (to.idea) setIdea(to.idea);
    if (p === "chart" && to.act === "settings" && !to.symbol) setJob((j) => ({ tab: old?.id ?? id, act: to.act, n: (j?.n ?? 0) + 1 }));
    if (p === "chart" && to.symbol) { remember(to.symbol); setJob((j) => ({ tab: old?.id ?? id, query: to.symbol, analyse: to.analyse, act: to.act, n: (j?.n ?? 0) + 1 })); }
    if (to.analyse || to.act === "trade") setNova(true);
  }, []);
  /** A ready layout in its own chart tab. */
  const openLayout = useCallback((layout: string, symbol?: string) => {
    const id = crypto.randomUUID();
    setTabs((x) => ({ tabs: [...x.tabs, { id, page: "chart", symbol: symbol && yahoo(symbol) }], on: id }));
    setJob((j) => ({ tab: id, query: symbol, layout, n: (j?.n ?? 0) + 1 }));
  }, []);
  const shut = useCallback((id: string) => { if (id !== "home") { setTabs((x) => ({ tabs: x.tabs.filter((t) => t.id !== id), on: afterClose(x.tabs, id, x.on) })); setFull(false); } }, []);
  const move = (id: string, to: string) => setTabs((x) => { const t = x.tabs.find((y) => y.id === id); if (!t || id === "home") return x; const from = x.tabs.findIndex((y) => y.id === id), at = x.tabs.findIndex((y) => y.id === to), rest = x.tabs.filter((y) => y.id !== id); rest.splice(Math.max(1, rest.findIndex((y) => y.id === to) + (from < at ? 1 : 0)), 0, t); return { ...x, tabs: rest }; });
  const onTab = useCallback((id: string, d: { symbol: string; count: number }) => setTabs((x) => { const t = x.tabs.find((y) => y.id === id); return !t || (t.symbol === yahoo(d.symbol) && (t.count ?? 1) === d.count) ? x : { ...x, tabs: x.tabs.map((y) => (y.id === id ? { ...y, symbol: yahoo(d.symbol), count: d.count } : y)) }; }), []);
  const step = (n: number) => setTabs((x) => { const i = x.tabs.findIndex((t) => t.id === x.on); return { ...x, on: x.tabs[(i + n + x.tabs.length) % x.tabs.length].id }; });
  const askNova = useCallback((q: string) => { setNova(true); chat.ask(q); }, [chat.ask]); // eslint-disable-line react-hooks/exhaustive-deps
  /** The Nova button. Home is already a chat, so there it goes to the text box. */
  const toggleNova = () => { if (page === "home") setFocus((n) => n + 1); else setNova((v) => !v); };
  const keys = useRef({ shut, step, toggleNova, on }); keys.current = { shut, step, toggleNova, on };
  useEffect(() => window.nova.onKey((k) => { if (k === "new") setPlusKey((n) => n + 1); if (k === "close") keys.current.shut(keys.current.on); if (k === "next") keys.current.step(1); if (k === "prev") keys.current.step(-1); }), []);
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
  }, [user, on, settings, tick]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "\\") keys.current.toggleNova();
      if ((e.metaKey || e.ctrlKey) && e.key === ",") setSettings("all");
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

  const panel = nova && !full && !["home", "chart"].includes(page), tips = TIPS[page] ?? OTHER, wide = full && page === "chart";
  const body = page === "home" ? <Home go={go} name={user.name} waiting={waiting} chat={chat} focus={focus} /> : page === "portfolio" ? <Portfolio go={go} settings={setSettings} /> : page === "orders" ? <Orders go={go} ask={askNova} first={idea} onChange={() => setTick((t) => t + 1)} />
    : page === "research" ? <Research go={go} ask={askNova} watched={watched} loadWatch={() => setFrame(true)} /> : page === "brokers" ? <Brokers /> : page === "company" ? <Company key={tab.id} symbol={tab.symbol!} name={tab.name} go={go} ask={askNova} watched={watched?.includes(tab.symbol!) ?? null} star={() => { setFrame(true); setWatch((w) => ({ symbol: tab.symbol!, n: (w?.n ?? 0) + 1 })); }} /> : null;
  return (
    <div className={wide ? "app full" : "app"}>
      {wide && <div className="fullgrip drag" />}
      <Strip tabs={tabs} on={on} pick={(id) => { setSettings(null); setTabs((x) => ({ ...x, on: id })); }} shut={shut} move={move} go={go} nova={nova && page !== "home"} setNova={toggleNova} waiting={waiting} unread={unread} bell={bell} setBell={setBell} todo={!!todo?.length} settings={!!settings} openSettings={() => setSettings(settings ? null : "all")} theme={theme} setTheme={setTheme} plusKey={plusKey} />
      {!online && <div className="banner warn" role="status">You're offline. Prices and Nova's answers won't update until you're back online. Your portfolio is still here.</div>}
      <div className="body">
        {panel && <NovaPanel chat={chat} go={go} close={() => setNova(false)} hello={tips.hello} hint={tips.hint} tips={tips.tips} about={`I am on the ${page === "company" ? `company page of ${tab.symbol}` : `${labelOf(page)} page`} of the app.`} />}
        <main className="main">
          {body && <Boundary resetKey={tab.id}>{body}</Boundary>}
          {frame && <ChartFrame tab={inFrame(page) ? tab : null} theme={theme} nova={nova} job={job} watch={watch} onWatched={setWatched} setNova={setNova} setFull={setFull} onTab={onTab} go={go} openLayout={openLayout} openSettings={setSettings} />}
        </main>
      </div>
      {bell && <Bell onClose={() => setBell(false)} onRead={() => setUnread(0)} openSettings={() => { setBell(false); setSettings("alerts"); }} />}
      {settings && <Settings tab={settings} setTab={setSettings} onClose={() => setSettings(null)} user={user} theme={look} setTheme={setTheme} go={go} needChart={() => setFrame(true)}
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
