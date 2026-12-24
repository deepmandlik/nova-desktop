import { useCallback, useEffect, useState } from "react";

declare global {
  interface Window {
    nova: {
      api: (method: string, route: string, body?: unknown) => Promise<any>;
      authConfigured: () => Promise<{ google: boolean; apple: boolean }>;
      signIn: (p: "google" | "apple") => Promise<User>;
      localSignIn: () => Promise<User>;
      emailSignIn: (email: string, password: string) => Promise<User>;
      emailSignUp: (name: string, email: string, password: string) => Promise<{ user?: User; needsConfirm?: boolean }>;
      resetPassword: (email: string) => Promise<void>;
      updatePassword: (password: string) => Promise<void>;
      onAuthChanged: (cb: (e: { user?: User; error?: string; recovery?: boolean }) => void) => () => void;
      signOut: () => Promise<void>;
      saveKey: (provider: string, key: string) => Promise<{ models: number }>;
      dropKey: (provider: string) => Promise<void>;
      notify: (t: string, b: string) => Promise<void>;
      version: () => Promise<string>;
      boot: () => Promise<{ ok: boolean; error: string | null }>;
      retry: () => Promise<{ ok: boolean; error: string | null }>;
      log: () => Promise<string>;
      onEngineLost: (cb: (msg: string) => void) => () => void;
      dev: boolean;
    };
  }
}

export type User = { id: string; provider: string; email?: string; name?: string };
export type Summary = { total: number; cash: number; invested: number; day_pct: number; day_abs: number; twr: number; bench_twr: number; bench: Bench; max_dd: number; now_dd: number; nav_per_unit: number; positions: number; unrealized: number };
export type Position = { account_id: string; symbol: string; qty: number; avg_cost: number; last: number; sector: string | null; value: number; pnl: number };
export type Bench = "SPY" | "QQQ";
export type Basics = { total: number; yearly: number; vol: number; down_vol: number; max_dd: number; sharpe: number | null; sortino: number | null; calmar: number | null };
export type Perf = { sample: boolean; mix: { rows: { symbol: string; weight: number; risk: number; even: number }[]; vol: number | null; even_vol: number | null };
  report: null | { bench: Bench; since: string; days: number; you: Basics; them: Basics; best_day: number; worst_day: number; green_days: number; longest_dd: number; now_dd: number; var95: number; cvar95: number;
    beta: number; alpha: number; corr: number; tracking: number; info: number | null; up_capture: number | null; down_capture: number | null;
    months: { m: string; you: number; them: number }[]; drawdown: { d: string; v: number }[]; hist: { lo: number; n: number }[] } };
export type NavRow = { date: string; value: number; nav_per_unit: number; net_flow: number; benchmark: number | null; bench_qqq: number | null };
export type Call = { id: string; created_at: string; symbol: string; side: "buy" | "sell" | "trim"; entry: number; stop: number; target: number | null; qty: number; reasons: string[]; strategy: string | null; status: string };
export type Check = { rule: string; ok: boolean; detail: string };
export type Order = { id: string; call_id: string | null; account_id: string; symbol: string; side: string; qty: number; limit_price: number | null; stop: number | null; state: string; reject_reason: string | null; checks: Check[]; created_at: string };
export type Account = { id: string; broker: string; label: string; base_ccy: string; kind: "paper" | "live"; tradable: number };
export type Limits = { position_pct: number; sector_pct: number; stop_pct: number; dd_halt_pct: number };
export type Note = { id: number; ts: string; kind: string; title: string; body: string; read: number };
export type Tx = { id: number; account_id: string; ts: string; type: string; symbol: string | null; qty: number | null; price: number | null; amount: number };

export const api = {
  get: <T,>(r: string) => window.nova.api("GET", r) as Promise<T>,
  post: <T,>(r: string, b?: unknown) => window.nova.api("POST", r, b ?? {}) as Promise<T>,
  put: <T,>(r: string, b?: unknown) => window.nova.api("PUT", r, b ?? {}) as Promise<T>,
};

export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Tiny data hook: load on mount, expose reload. */
export function useData<T>(route: string | null, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => {
    if (!route) return;
    api.get<T>(route).then((d) => { setData(d); setError(null); }).catch((e) => setError(String(e.message ?? e)));
  }, [route]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(load, [load, ...deps]);
  return { data, error, reload: load };
}

export const usd = (n: number, d = 0) => (n < 0 ? "−$" : "$") + Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
export const pct = (n: number, d = 1, sign = true) => (sign && n > 0 ? "+" : n < 0 ? "−" : "") + Math.abs(n * 100).toFixed(d) + "%";
export const num = (n: number, d = 2) => n.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });

/** Strips Electron's "Error invoking remote method …: Error:" prefix. */
export const cleanErr = (e: unknown) => String((e as Error)?.message ?? e).replace(/^Error invoking remote method '[^']+': (Error: )?/, "");

/** "code: message" errors from the engine, split so screens can pick a recovery. */
export const errCode = (e: unknown) => { const m = cleanErr(e).match(/^([a-z_A-Z]+): (.*)$/s); return m ? { code: m[1], message: m[2] } : { code: "unknown", message: cleanErr(e) }; };

export type ClaudeStatus = { installed: boolean; signed_in: boolean; version: string | null; method: string | null; plan: string | null; email: string | null;
  state: "ready" | "not_signed_in" | "not_installed" | "error" | "timeout"; error: string | null; consent: { scopes: string[]; at: string } | null };
export type BrainKind = "claude-code" | "codex" | "key";
export type Brain = { kind: BrainKind; provider: string | null };
export type BrainStatus = { installed: boolean; signed_in: boolean; path: string | null; plan: string | null; state: ClaudeStatus["state"]; error: string | null };
export type BrainTest = { tools: boolean; reply: boolean; seconds: number | null; error: string | null };
export type Provider = { id: string; label: string; makes: string; keys: string; saved: boolean };
export type McpRow = { name: string; source: "claude.ai" | "plugin" | "local"; transport: "http" | "stdio"; state: string; status: string; is_nova: boolean; key: string; kind: "broker" | "research" | "other"; label: string; note: string; added: boolean };
export type McpList = { nova: string | null; servers: McpRow[]; suggested: { id: string; label: string; note: string; kind: string }[] };
export type McpFound = { id: string; label: string; note: string; maker: string | null; host: string | null };

export type StrategyInfo = { id: string; name: string; rule: string; trust: number | null; win: number | null; avg: number | null; n: number | null };
export type Advice = { verdict: "do" | "skip"; wait: boolean; title: string; why: string; points: { ok: boolean; text: string }[]; checks: Check[]; strategy: StrategyInfo; cash_change: number; sector: string | null;
  impact: { position: [number, number]; sector: [number, number] | null; cash: [number, number] }; risk: number | null; reward: number | null };
export type Plan = Call & { nova: Advice };
export type Named = { name: string; pct: number };
export type Plans = { account: Account | null; position_limit: number; sector_limit: number; plans: Plan[]; over_limit: { symbol: string; pct: number }[]; over_after: number;
  before: { position: Named | null; sector: Named | null; cash: number }; after: { position: Named | null; sector: Named | null; cash: number } };
export type StrategyRow = StrategyInfo & { kind: "rule" | "signal"; trust: number; sample: boolean; signals: number; waiting: number; placed: number; skipped: number };

const VERB = { buy: "Buy", sell: "Sell", trim: "Trim" } as const;
export const planTitle = (c: Pick<Call, "side" | "symbol">) => `${VERB[c.side]} ${c.symbol}`;
export const shares = (n: number) => `${n.toLocaleString("en-US")} share${n === 1 ? "" : "s"}`;
/** What Nova would actually have you do, in one sentence. */
export const planAction = (c: Pick<Call, "side" | "symbol" | "qty" | "stop">, verdict: "do" | "skip") => {
  if (verdict === "skip") return "Skip it. You still have the last word in Ideas.";
  if (c.side === "buy") return `Buy ${shares(c.qty)}${c.stop ? `, and leave if it falls below ${usd(c.stop, 2)}` : ""}.`;
  return c.side === "sell" ? `Sell all ${shares(c.qty)}.` : `Sell ${shares(c.qty)} and keep the rest.`;
};
/** Strategy colours follow the design: one colour per signal, everywhere. */
export const STRAT_COLOR: Record<string, string> = { limit: "var(--ink)", core: "var(--c1)", quality: "var(--c2)", breakout: "var(--c3)", drift: "var(--c6)", sector: "var(--c5)", other: "var(--c7)" };
