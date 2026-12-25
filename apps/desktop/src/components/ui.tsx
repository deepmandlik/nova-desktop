import { ReactNode } from "react";

/** Rising line with a dot: steady growth. Black on paper, white on charcoal. */
export function Logo({ size = 30 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" style={{ flexShrink: 0, display: "block" }}>
      <rect width="32" height="32" rx="9" fill="var(--btn)" />
      <path d="M7 22 L13 16 L17 19 L25 10" fill="none" stroke="var(--btn-ink)" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="25" cy="10" r="2.6" fill="var(--btn-ink)" />
    </svg>
  );
}

export function Header({ title, children }: { title: string; children?: ReactNode }) {
  return <header className="head drag"><h1>{title}</h1><div className="row nodrag">{children}</div></header>;
}

export function Tabs<T extends string>({ tabs, value, onChange, children }: { tabs: [T, string][]; value: T; onChange: (t: T) => void; children?: ReactNode }) {
  return (
    <div className="tabbar"><div className="tabs" role="tablist">
      {tabs.map(([k, l]) => <button key={k} role="tab" aria-selected={k === value} className={k === value ? "on" : ""} onClick={() => onChange(k)}>{l}</button>)}
    </div>{children}</div>
  );
}

export function Seg<T extends string>({ items, value, onChange }: { items: [T, string][]; value: T; onChange: (t: T) => void }) {
  return <div className="seg">{items.map(([k, l]) => <button key={k} className={k === value ? "on" : ""} aria-pressed={k === value} onClick={() => onChange(k)}>{l}</button>)}</div>;
}

export function Kpi({ label, value, note, tone }: { label: string; value: string; note?: string; tone?: "up" | "down" | "mut" }) {
  return <div className="card kpi"><span>{label}</span><b className={tone}>{value}</b>{note && <small>{note}</small>}</div>;
}

export function Toggle({ on, onChange, label }: { on: boolean; onChange?: (v: boolean) => void; label: string }) {
  return <button className={"toggle" + (on ? " on" : "")} role="switch" aria-checked={on} aria-label={label} onClick={() => onChange?.(!on)} />;
}

export function Loading() {
  return <div className="empty">Loading…</div>;
}

/** Light / dark switch, used in onboarding and Settings. */
/** One press between light and dark: the header button, also in onboarding. */
export function ThemeButton({ theme, setTheme }: { theme: string; setTheme: (t: string) => void }) {
  const to = theme === "dark" ? "light" : "dark";
  return <button type="button" className="ib nodrag" onClick={() => setTheme(to)} aria-label={`Switch to ${to} mode`} title={`Switch to ${to} mode`}>
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={theme === "dark" ? "M12 3v2M12 19v2M5 5l1.5 1.5M17.5 17.5L19 19M3 12h2M19 12h2M5 19l1.5-1.5M17.5 6.5L19 5M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z" : "M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z"} /></svg></button>;
}

export function ThemeSwitch({ theme, setTheme }: { theme: string; setTheme: (t: string) => void }) {
  const looks: [string, string, string][] = [["light", "Light", "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"], ["dark", "Dark", "M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z"]];
  return <div className="themesw nodrag" role="group" aria-label="Appearance">{looks.map(([k, l, d]) => (
    <button key={k} type="button" aria-pressed={theme === k} onClick={() => setTheme(k)}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>{l}</button>))}</div>;
}

/** Simple SVG line chart, any number of series, scaled together. `fill` grows it into the free space of its card. */
export function LineChart({ series, height = 260, area = true, fill = false }: { series: { values: number[]; color: string; dash?: boolean }[]; height?: number; area?: boolean; fill?: boolean }) {
  const W = 1000, H = height;
  const all = series.flatMap((s) => s.values).filter((v) => Number.isFinite(v));
  if (!all.length) return null;
  const min = Math.min(...all), max = Math.max(...all), span = max - min || 1;
  const pts = (v: number[]) => v.map((y, i) => `${(i / Math.max(1, v.length - 1)) * W},${H - 8 - ((y - min) / span) * (H - 24)}`).join(" ");
  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" style={fill ? { width: "100%", flex: `1 1 ${height}px`, minHeight: height } : { width: "100%", height }} role="img">
      {[0.25, 0.5, 0.75].map((g) => <line key={g} x1="0" x2={W} y1={H * g} y2={H * g} stroke="var(--line)" strokeDasharray="3 5" vectorEffect="non-scaling-stroke" />)}
      {series.map((s, i) => (
        <g key={i}>
          {area && i === 0 && <polygon points={`0,${H} ${pts(s.values)} ${W},${H}`} fill={s.color} opacity=".08" />}
          <polyline points={pts(s.values)} fill="none" stroke={s.color} strokeWidth="2" strokeDasharray={s.dash ? "5 5" : undefined} vectorEffect="non-scaling-stroke" />
        </g>
      ))}
    </svg>
  );
}

export function Spark({ values, color }: { values: number[]; color: string }) {
  const min = Math.min(...values), max = Math.max(...values), s = max - min || 1;
  return <svg width="80" height="24" viewBox="0 0 80 24"><polyline fill="none" stroke={color} strokeWidth="1.5" points={values.map((v, i) => `${(i / (values.length - 1)) * 80},${22 - ((v - min) / s) * 20}`).join(" ")} /></svg>;
}

// Logos ship inside the app, so no outside service ever learns what the user holds.
const FILES = import.meta.glob<string>("../logos/*.png", { eager: true, query: "?inline", import: "default" });
const LOGOS = Object.fromEntries(Object.entries(FILES).map(([k, v]) => [k.split("/").pop()!.replace(".png", ""), v]));
LOGOS.GOOG = LOGOS.GOOGL;
const WHITE_MARK = new Set(["AAPL", "AMZN", "PLTR", "V", "UNH", "DIS", "NKE", "ABBV", "BA", "CAT", "IBM", "UBER", "ASML", "INTC"]);
const FULL = new Set(["VOO", "QQQ"]);
/** The company's logo. A company without one gets a plain tile with its symbol, never a made-up colour. */
export function Tile({ symbol, size = 32 }: { symbol: string; size?: number }) {
  const src = LOGOS[symbol], box = { width: size, height: size, flexShrink: 0, borderRadius: Math.round(size * 0.28), display: "grid", placeItems: "center", overflow: "hidden" } as const;
  if (!src) return <span aria-hidden="true" className="logo-none" style={{ ...box, fontSize: Math.max(8, Math.round(size * (symbol.length > 3 ? 0.26 : 0.32))) }}>{symbol.slice(0, 4)}</span>;
  const s = Math.round(size * (FULL.has(symbol) ? 1 : 0.7));
  return <span aria-hidden="true" className="logo" style={{ ...box, background: WHITE_MARK.has(symbol) ? "#17191C" : "#FFFFFF" }}><img src={src} alt="" width={s} height={s} style={{ objectFit: "contain", display: "block" }} /></span>;
}
