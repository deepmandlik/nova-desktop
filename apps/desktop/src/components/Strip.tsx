import { KeyboardEvent as RKey, useEffect, useRef, useState } from "react";
import { plainName } from "../companies";
import { Hit, market, ticker, yahoo } from "../market";
import { Go, iconOf, labelOf, Page, PAGES, Tab } from "../tabs";
import { Logo } from "./Comet";
import { Ic } from "./icons";
import { StockLogo } from "./StockLogo";
import { ThemeButton } from "./ui";

export const recent = (): string[] => { try { const l = JSON.parse(localStorage.getItem("recent") ?? "[]"); return Array.isArray(l) ? l.filter((x) => typeof x === "string").slice(0, 8) : []; } catch { return []; } };
export const remember = (s: string) => localStorage.setItem("recent", JSON.stringify([yahoo(s), ...recent().filter((x) => x !== yahoo(s))].slice(0, 8)));
const START = ["AAPL", "MSFT", "AMZN", "GOOGL", "TSLA"];

function Plus({ go, waiting, close }: { go: Go; waiting: number; close: () => void }) {
  const [q, setQ] = useState(""), [hits, setHits] = useState<Hit[] | null>(null), [err, setErr] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const away = (e: MouseEvent) => { const t = e.target as HTMLElement; if (!box.current?.contains(t) && !t.closest("[data-plus]")) close(); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); close(); } };
    document.addEventListener("mousedown", away); document.addEventListener("keydown", esc, true); addEventListener("blur", close);
    return () => { document.removeEventListener("mousedown", away); document.removeEventListener("keydown", esc, true); removeEventListener("blur", close); };
  }, [close]);
  const s = q.trim().toLowerCase();
  useEffect(() => {
    if (!s) { setHits(null); return; }
    let live = true;
    const t = setTimeout(() => market<Hit[]>(`yahoo/search?q=${encodeURIComponent(s)}`).then((r) => { if (live) { setHits(r.slice(0, 6)); setErr(false); } }, () => { if (live) { setHits([]); setErr(true); } }), 180);
    return () => { live = false; clearTimeout(t); };
  }, [s]);
  const pages = PAGES.filter((p) => !s || p.label.toLowerCase().includes(s));
  const open = (page: Page, symbol?: string, name?: string) => { close(); go(page, symbol ? { symbol, name } : { fresh: page === "chart" }); };
  // Arrow keys walk through everything in the menu.
  const keys = (e: RKey) => {
    if (!["ArrowDown", "ArrowUp", "Enter"].includes(e.key)) return;
    const all = [...box.current!.querySelectorAll<HTMLButtonElement>("button")], i = all.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === "Enter") { if (i < 0) { e.preventDefault(); all[0]?.click(); } return; }
    e.preventDefault(); const n = i + (e.key === "ArrowDown" ? 1 : -1);
    if (n < 0) box.current!.querySelector("input")!.focus(); else all[Math.min(all.length - 1, n)]?.focus();
  };
  return <div className="plusmenu nodrag" role="dialog" aria-label="Open a new tab" ref={box} onKeyDown={keys}>
    <label className="find2"><Ic n="research" s={17} w={2} /><input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a page or a stock" aria-label="Find a page or a stock" /></label>
    {pages.length > 0 && <><h3>Pages</h3><div className="pmpages">{pages.map((p) => <button key={p.page} onClick={() => open(p.page)}><span className="bx"><Ic n={p.icon} /></span><span><b>{p.label}</b><small>{p.page === "orders" && waiting ? `${waiting} ${waiting === 1 ? "is" : "are"} waiting for you` : p.note}</small></span></button>)}</div></>}
    {s ? <><h3>Stocks</h3>{!hits ? <p>Looking…</p> : hits.length ? <div className="pmhits">{hits.map((h) => <button key={h.symbol} onClick={() => open("chart", h.symbol, h.name)}><StockLogo symbol={h.symbol} size={28} /><span><b>{ticker(h.symbol)}</b><small>{h.name}</small></span><small>{h.exchange}</small></button>)}</div> : <p>{err ? "Stock search needs the internet. Try again in a moment." : "No stock with that name."}</p>}</>
      : <><h3>{recent().length ? "Stocks you opened lately" : "Start with a stock"}</h3><div className="pmrecent">{(recent().length ? recent().slice(0, 6) : START).map((x) => <button key={x} title={plainName(x)} onClick={() => open("chart", x)}><StockLogo symbol={x} size={22} />{ticker(x)}</button>)}</div></>}
  </div>;
}

export function Strip({ tabs, on, pick, shut, move, go, nova, setNova, waiting, unread, bell, setBell, settings, todo, openSettings, theme, setTheme, plusKey }: {
  tabs: Tab[]; on: string; pick: (id: string) => void; shut: (id: string) => void; move: (id: string, to: string) => void; go: Go; nova: boolean; setNova: (v: boolean) => void; waiting: number; unread: number; bell: boolean; setBell: (v: boolean) => void; settings: boolean; todo: boolean; openSettings: () => void; theme: string; setTheme: (t: string) => void; plusKey: number;
}) {
  const [plus, setPlus] = useState(false), [at, setAt] = useState(300);
  const nav = useRef<HTMLElement>(null), drag = useRef<string | null>(null);
  useEffect(() => { nav.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest", inline: "nearest" }); }, [on, tabs.length]);
  const more = useRef<HTMLButtonElement>(null);
  const openPlus = (v: boolean) => { setAt(Math.max(12, Math.min(innerWidth - 600, more.current!.getBoundingClientRect().left - 90))); setPlus(v); };
  useEffect(() => { if (plusKey) openPlus(true); }, [plusKey]);
  return <header className="strip drag">
    <button className={"nv" + (nova ? " on" : "")} aria-pressed={nova} title="Nova (⌘\)" onClick={() => setNova(!nova)}><Logo size={24} />Nova</button><span className="sep" />
    <nav className="tabstrip" role="tablist" aria-label="Open tabs" ref={nav}>
      {tabs.map((t) => { const sel = t.id === on, name = t.page === "chart" ? (t.symbol ? ticker(t.symbol) : "Chart") : t.page === "company" ? `${plainName(t.symbol!, t.name)} info` : labelOf(t.page); return (
        <div key={t.id} className={"tab nodrag" + (sel ? " on" : "")} draggable={t.id !== "home"} onDragStart={() => { drag.current = t.id; }} onDragOver={(e) => { if (drag.current) e.preventDefault(); }} onDrop={() => { if (drag.current && drag.current !== t.id) move(drag.current, t.id); drag.current = null; }}
          onAuxClick={(e) => { if (e.button === 1 && t.id !== "home") shut(t.id); }}>
          <button role="tab" aria-selected={sel} title={name} onClick={() => pick(t.id)}>{t.symbol ? <StockLogo symbol={t.symbol} size={20} /> : <Ic n={iconOf(t.page)} s={17} />}<span>{name}</span>
            {(t.count ?? 1) > 1 && <span className="pill">{t.count}</span>}{t.page === "orders" && waiting > 0 && <span className="pill acc">{waiting}</span>}</button>
          {sel && t.id !== "home" && <button className="tabx" aria-label={`Close ${name}`} title="Close (⌘W)" onClick={() => shut(t.id)}><Ic n="x" s={13} w={2} /></button>}
        </div>); })}
    </nav>
    <button className={"ib" + (plus ? " on" : "")} data-plus aria-label="Open a new tab" title="Open a new tab (⌘T)" aria-expanded={plus} ref={more} onClick={() => openPlus(!plus)}><Ic n="plus" s={17} w={2} /></button>
    <span className="sp" />
    <span className="mode" title="Orders go to the paper account"><i />Paper trading</span>
    <ThemeButton theme={theme} setTheme={setTheme} />
    <button className={"ib" + (bell ? " on" : "")} onClick={() => setBell(!bell)} aria-expanded={bell} data-bell aria-label={`Notifications, ${unread} unread`} title="Notifications"><Ic n="bell" />{unread > 0 && <i className="undot" />}</button>
    <button className={"ib gear" + (settings ? " on" : "")} onClick={openSettings} aria-label={todo ? "Settings, setup is not finished" : "Settings"} title="Settings (⌘,)"><Ic n="settings" />{todo && <i />}</button>
    {plus && <div style={{ position: "fixed", left: at, top: 46, zIndex: 60 }}><Plus go={go} waiting={waiting} close={() => setPlus(false)} /></div>}
  </header>;
}
