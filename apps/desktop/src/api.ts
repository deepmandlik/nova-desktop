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
export type Summary = { total: number; cash: number; invested: number; day_pct: number; day_abs: number; twr: number; bench_twr: number; max_dd: number; nav_per_unit: number; positions: number; unrealized: number };
export type Position = { account_id: string; symbol: string; qty: number; avg_cost: number; last: number; sector: string | null; value: number; pnl: number };
export type NavRow = { date: string; value: number; nav_per_unit: number; net_flow: number; benchmark: number | null };
export type Call = { id: string; created_at: string; symbol: string; side: "buy" | "sell" | "trim"; entry: number; stop: number; target: number | null; qty: number; reasons: string[]; strategy: string | null; status: string };
export type Check = { rule: string; ok: boolean; detail: string };
export type Order = { id: string; call_id: string | null; account_id: string; symbol: string; side: string; qty: number; limit_price: number | null; stop: number | null; state: string; reject_reason: string | null; checks: Check[]; created_at: string };
export type Account = { id: string; broker: string; label: string; base_ccy: string; kind: "paper" | "live"; tradable: number };
export type Limits = { position_pct: number; risk_pct: number; open_risk_pct: number; daily_loss_pct: number; dd_halt_pct: number };
export type Note = { id: number; ts: string; kind: string; title: string; body: string; read: number };
export type Tx = { id: number; ts: string; type: string; symbol: string | null; qty: number | null; price: number | null; amount: number };

export const api = {
  get: <T,>(r: string) => window.nova.api("GET", r) as Promise<T>,
  post: <T,>(r: string, b?: unknown) => window.nova.api("POST", r, b ?? {}) as Promise<T>,
  put: <T,>(r: string, b?: unknown) => window.nova.api("PUT", r, b ?? {}) as Promise<T>,
};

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
export type McpRow = { name: string; source: "claude.ai" | "plugin" | "local"; transport: "http" | "stdio"; state: string; status: string; is_nova: boolean; usable?: boolean };
