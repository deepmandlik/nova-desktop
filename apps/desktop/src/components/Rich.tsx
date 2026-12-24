import { Fragment, ReactNode } from "react";

/** Nova's answers as headings, bullets, numbers and tables instead of a wall of text. Builds elements only, so nothing in an answer runs as HTML. */
function inline(s: string): ReactNode[] {
  return s.split(/(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\([^)]+\))/g).map((t, i) => {
    if (/^\*\*.+\*\*$/.test(t)) return <strong key={i}>{t.slice(2, -2)}</strong>;
    if (/^`.+`$/.test(t)) return <code key={i}>{t.slice(1, -1)}</code>;
    const link = t.match(/^\[([^\]]+)\]\(/);
    return <Fragment key={i}>{link ? link[1] : t.replace(/(^|\s)[*_]([^*_\s][^*_]*)[*_](?=\s|[.,;:!?]|$)/g, "$1$2")}</Fragment>;
  });
}
const cells = (l: string) => l.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
const numeric = (c: string) => /^[*+\-−~≈$€£₹¥(]*\d[\d.,]*\s*[%xXkKmMbB)]*\**$/.test(c);

type Chart = { type: "bar" | "line" | "stats"; title: string; unit: string; items: { label: string; value: number; note?: string; limit?: number }[] };
/** Checks a chart block from an answer. Anything odd gives null, and the numbers show as plain text instead. */
export function readChart(src: string): Chart | null {
  try {
    const j = JSON.parse(src) as Record<string, unknown>;
    const items = (Array.isArray(j.items) ? j.items : []).slice(0, 60).map((x: { label?: unknown; value?: unknown; note?: unknown; limit?: unknown }) => ({ label: String(x?.label ?? "").slice(0, 40), value: typeof x?.value === "number" ? x.value : NaN,
      ...(typeof x?.note === "string" ? { note: x.note.slice(0, 90) } : {}), ...(typeof x?.limit === "number" && x.limit > 0 ? { limit: x.limit } : {}) }));
    if (!["bar", "line", "stats"].includes(String(j.type)) || !items.length || items.some((x) => !Number.isFinite(x.value)) || (j.type === "line" && items.length < 2)) return null;
    return { type: j.type as Chart["type"], title: String(j.title ?? "").slice(0, 80), unit: ["$", "%"].includes(String(j.unit)) ? String(j.unit) : "", items };
  } catch { return null; }
}
const show = (v: number, u: string) => { const a = Math.abs(v).toLocaleString("en-US", { maximumFractionDigits: u === "$" && Math.abs(v) >= 100 ? 0 : 2 }); return `${v < 0 ? "−" : ""}${u === "$" ? "$" : ""}${a}${u === "%" ? "%" : ""}`; };
function ChartBlock({ c }: { c: Chart }) {
  const v = c.items.map((x) => x.value), top = Math.max(...v.map(Math.abs)) || 1, mixed = v.some((n) => n < 0) && v.some((n) => n > 0);
  if (c.type === "stats") return <div className="rich-stats">{c.items.slice(0, 6).map((x) => <div key={x.label}><small>{x.label}</small><b>{show(x.value, c.unit)}</b>{x.limit != null && <div className="meter"><i className={x.value > x.limit ? "over" : ""} style={{ width: `${Math.max(0, Math.min(100, (x.value / x.limit) * 100))}%` }} /></div>}{x.note && <small>{x.note}</small>}</div>)}</div>;
  if (c.type === "bar") return <figure className="rich-fig">{c.title && <figcaption>{c.title}</figcaption>}{c.items.slice(0, 12).map((x, i) => <div key={i} className="mover"><b>{x.label}</b><span className="bar"><i style={{ width: `${(Math.abs(x.value) / top) * (mixed ? 50 : 100)}%`, marginLeft: mixed ? `${x.value < 0 ? 50 - (Math.abs(x.value) / top) * 50 : 50}%` : 0, background: x.value < 0 ? "var(--down)" : "var(--bar)" }} /></span><span>{show(x.value, c.unit)}</span></div>)}</figure>;
  const lo = Math.min(...v), hi = Math.max(...v), y = (n: number) => 116 - ((n - lo) / (hi - lo || 1)) * 108;
  return <figure className="rich-fig">{c.title && <figcaption>{c.title}</figcaption>}<div className="axis" style={{ height: 120, marginTop: 4 }}><div style={{ width: 58 }}><span>{show(hi, c.unit)}</span><span>{show(lo, c.unit)}</span></div>
    <svg viewBox="0 0 500 120" preserveAspectRatio="none" role="img" aria-label={c.title || "Line chart"}><polyline points={v.map((n, i) => `${(i / (v.length - 1)) * 500},${y(n)}`).join(" ")} fill="none" stroke={"var(--bar)"} strokeWidth="2" vectorEffect="non-scaling-stroke" /></svg></div>
    <div className="xlab" style={{ paddingLeft: 68 }}><span>{c.items[0].label}</span><span>{c.items[c.items.length - 1].label}</span></div></figure>;
}

export function Rich({ text }: { text: string }) {
  const lines = text.replace(/\r/g, "").split("\n"), out: ReactNode[] = [];
  let i = 0;
  while (i < lines.length) {
    const l = lines[i];
    if (!l.trim()) { i++; continue; }
    const fence = l.match(/^\s*```\s*(\w*)/);
    if (fence) {
      const body: string[] = [], key = i;
      for (i++; i < lines.length && !/^\s*```/.test(lines[i]); i++) body.push(lines[i]);
      i++;
      const c = fence[1] === "chart" ? readChart(body.join("\n")) : null;
      out.push(c ? <ChartBlock key={key} c={c} /> : <pre key={key}>{body.join("\n")}</pre>);
      continue;
    }
    if (l.includes("|") && /^\s*\|?\s*:?-{2,}/.test(lines[i + 1] ?? "") && lines[i + 1].includes("|")) {
      const head = cells(l), rows: string[][] = [];
      for (i += 2; i < lines.length && lines[i].includes("|"); i++) rows.push(cells(lines[i]));
      const right = head.map((_, k) => rows.length > 0 && rows.every((r) => !r[k] || numeric(r[k])));
      out.push(<div key={i} className="rich-tab"><table><thead><tr>{head.map((h, k) => <th key={k} className={right[k] ? "r" : ""}>{inline(h)}</th>)}</tr></thead>
        <tbody>{rows.map((r, j) => <tr key={j}>{head.map((_, k) => <td key={k} className={right[k] ? "r" : ""}>{inline(r[k] ?? "")}</td>)}</tr>)}</tbody></table></div>);
      continue;
    }
    if (/^\s*#{1,6}\s/.test(l)) { out.push(<h4 key={i}>{inline(l.replace(/^\s*#+\s*/, "").replace(/\*\*/g, ""))}</h4>); i++; continue; }
    if (/^\s*([-*_]\s*){3,}$/.test(l)) { i++; continue; }
    const kind = /^\s*[-*•]\s+/.test(l) ? /^\s*[-*•]\s+/ : /^\s*\d+[.)]\s+/.test(l) ? /^\s*\d+[.)]\s+/ : null;
    if (kind) {
      const items: string[] = [], key = i, start = parseInt(l) || 1;
      for (; i < lines.length && kind.test(lines[i]); i++) items.push(lines[i].replace(kind, ""));
      const lis = items.map((t, j) => <li key={j}>{inline(t)}</li>);
      out.push(kind.source.includes("\\d") ? <ol key={key} start={start}>{lis}</ol> : <ul key={key}>{lis}</ul>);
      continue;
    }
    const para = [l], key = i;
    for (i++; i < lines.length && lines[i].trim() && !/^\s*(#{1,6}\s|[-*•]\s|\d+[.)]\s|\||```)/.test(lines[i]); i++) para.push(lines[i]);
    out.push(<p key={key}>{para.map((t, j) => <Fragment key={j}>{j > 0 && <br />}{inline(t)}</Fragment>)}</p>);
  }
  return <div className="rich">{out}</div>;
}
