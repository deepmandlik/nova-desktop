import { ReactNode } from "react";

/** Rising line with a dot: steady growth, Nova's mint. Replaces the old star mark. */
export function Logo({ size = 30 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" style={{ flexShrink: 0, display: "block" }}>
      <rect width="32" height="32" rx="9" fill="#12352E" />
      <path d="M7 22 L13 16 L17 19 L25 10" fill="none" stroke="#7ED9C3" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="25" cy="10" r="2.6" fill="#A8EAD9" />
    </svg>
  );
}

export function Header({ title, children }: { title: string; children?: ReactNode }) {
  return <header className="head drag"><h1>{title}</h1><div className="row nodrag">{children}</div></header>;
}

export function Tabs<T extends string>({ tabs, value, onChange }: { tabs: [T, string][]; value: T; onChange: (t: T) => void }) {
  return (
    <nav className="tabs" role="tablist">
      {tabs.map(([k, l]) => <button key={k} role="tab" aria-selected={k === value} className={k === value ? "on" : ""} onClick={() => onChange(k)}>{l}</button>)}
    </nav>
  );
}

export function Seg<T extends string>({ items, value, onChange }: { items: [T, string][]; value: T; onChange: (t: T) => void }) {
  return <div className="seg">{items.map(([k, l]) => <button key={k} className={k === value ? "on" : ""} onClick={() => onChange(k)}>{l}</button>)}</div>;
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

/** Simple SVG line chart, any number of series, scaled together. */
export function LineChart({ series, height = 260, area = true }: { series: { values: number[]; color: string; dash?: boolean }[]; height?: number; area?: boolean }) {
  const W = 1000, H = height;
  const all = series.flatMap((s) => s.values).filter((v) => Number.isFinite(v));
  if (!all.length) return null;
  const min = Math.min(...all), max = Math.max(...all), span = max - min || 1;
  const pts = (v: number[]) => v.map((y, i) => `${(i / Math.max(1, v.length - 1)) * W},${H - 8 - ((y - min) / span) * (H - 24)}`).join(" ");
  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" style={{ width: "100%", height }} role="img">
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

/** Brand-coloured symbol tile. Real logos need a logo feed; until then a tile in the company's colour with its mark. */
const LGM: Record<string, [string, string]> = {
  VOO: ["#96151D", "V"], QQQ: ["#1C3F94", "Q"], TQQQ: ["#00599C", "TQ"], MSFT: ["#00A4EF", "M"], AAPL: ["#1D1D1F", "A"], NVDA: ["#76B900", "N"],
  AVGO: ["#CC092F", "B"], COST: ["#E31837", "C"], GOOGL: ["#4285F4", "G"], GOOG: ["#4285F4", "G"], AMZN: ["#FF9900", "a"], AMD: ["#111111", "AMD"],
  META: ["#0866FF", "M"], TSLA: ["#CC0000", "T"], ADBE: ["#FA0F00", "A"], "2914": ["#00A0E9", "JT"], "8306": ["#E60012", "MU"], SPY: ["#8C1515", "S"],
  PLTR: ["#101010", "P"], JPM: ["#5A3E2B", "J"],
};
export function Tile({ symbol, size = 32 }: { symbol: string; size?: number }) {
  const [bg, t] = LGM[symbol] ?? ["#5F6368", symbol.slice(0, 2)];
  return <span aria-hidden="true" style={{ width: size, height: size, flexShrink: 0, borderRadius: Math.round(size * 0.3), background: bg, color: "#fff", display: "grid", placeItems: "center", fontSize: Math.round(size * (t.length > 2 ? 0.3 : 0.38)), fontWeight: 800, letterSpacing: -0.3 }}>{t}</span>;
}
