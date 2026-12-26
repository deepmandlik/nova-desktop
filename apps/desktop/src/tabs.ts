import { IconName } from "./components/icons";

/** The pages of the app. `frame` pages live in the chart desk's frame, the rest are drawn here. */
export type Page = "home" | "portfolio" | "chart" | "orders" | "research" | "brokers" | "company" | "screener" | "heatmap" | "news" | "options" | "strategies";
export type Tab = { id: string; page: Page; symbol?: string; name?: string; count?: number };
export type Go = (page: Page, to?: { symbol?: string; name?: string; analyse?: boolean; act?: "alert" | "trade" | "settings"; idea?: string; fresh?: boolean }) => void;

export const PAGES: { page: Page; icon: IconName; label: string; short: string; note: string }[] = [
  { page: "chart", icon: "chart", label: "Chart", short: "Candles and drawings", note: "Candles, drawings, indicators" }, { page: "portfolio", icon: "portfolio", label: "Portfolio", short: "What you own", note: "What you own and how it did" },
  { page: "orders", icon: "ideas", label: "Ideas", short: "What Nova suggests", note: "What Nova suggests" }, { page: "research", icon: "research", label: "Research", short: "Scores and tests", note: "Scores, tests and companies" },
  { page: "strategies", icon: "strategies", label: "Strategies", short: "Rules you can test", note: "How each one works, and tests" }, { page: "screener", icon: "screener", label: "Screener", short: "Find stocks", note: "Find stocks by your own rules" },
  { page: "heatmap", icon: "heatmap", label: "Heatmap", short: "The whole market", note: "The whole market in one picture" }, { page: "news", icon: "news", label: "News", short: "Good and bad", note: "Headlines, calendar, earnings" },
  { page: "options", icon: "options", label: "Options", short: "Calls and puts", note: "Prices for calls and puts" }, { page: "brokers", icon: "accounts", label: "Brokers", short: "Your accounts", note: "Connect and manage accounts" },
];
export const labelOf = (p: Page) => (p === "home" ? "Home" : PAGES.find((x) => x.page === p)?.label ?? "");
export const iconOf = (p: Page): IconName => (p === "home" ? "home" : PAGES.find((x) => x.page === p)?.icon ?? "chart");
export const inFrame = (p: Page) => ["chart", "screener", "heatmap", "news", "options", "strategies"].includes(p);

export const HOME: Tab = { id: "home", page: "home" };
const NAMES = new Set<string>(["home", "company", ...PAGES.map((p) => p.page)]);

/** The tabs of last time. Home is always there and always first. */
export function readTabs(raw: string | null): { tabs: Tab[]; on: string } {
  try {
    const d = JSON.parse(raw ?? "") as { tabs?: unknown; on?: unknown };
    const rows = (Array.isArray(d.tabs) ? d.tabs : []).filter((t): t is Tab => !!t && typeof t.id === "string" && NAMES.has(t.page) && t.page !== "home" && (t.page !== "company" || typeof t.symbol === "string"));
    const tabs = [HOME, ...rows.filter((t, i) => rows.findIndex((x) => x.id === t.id) === i)];
    return { tabs, on: tabs.some((t) => t.id === d.on) ? String(d.on) : "home" };
  } catch { return { tabs: [HOME], on: "home" }; }
}

const plain = (s?: string) => (s ?? "").replace(/^YAHOO:/, "").toUpperCase();
/** Which tab shows a page. Every page has one tab. A stock has its own chart tab and its own company tab. */
export function findTab(tabs: Tab[], page: Page, symbol?: string, last?: string): Tab | undefined {
  if (page === "chart" && !symbol) return tabs.find((t) => t.id === last && t.page === "chart") ?? tabs.find((t) => t.page === "chart");
  if (page === "chart") return tabs.find((t) => t.page === "chart" && (t.count ?? 1) < 2 && plain(t.symbol) === plain(symbol));
  return tabs.find((t) => t.page === page && (page !== "company" || plain(t.symbol) === plain(symbol)));
}

/** The tab to show after one is closed: its neighbour. */
export function afterClose(tabs: Tab[], id: string, on: string): string {
  if (id !== on) return on;
  const i = tabs.findIndex((t) => t.id === id);
  return (tabs[i + 1] ?? tabs[i - 1] ?? HOME).id;
}
