import { useEffect, useState } from "react";

/** Live market data from the chart's own server on this Mac. It carries public prices only, never what you own. */
let base: Promise<string> | null = null;
export const chartBase = () => (base ??= window.nova.chart().catch((e) => { base = null; throw e; }));
export async function market<T>(path: string): Promise<T> {
  const r = await fetch(`${await chartBase()}/api/${path}`, { signal: AbortSignal.timeout(20_000) });
  const d = await r.json().catch(() => null);
  if (!r.ok) throw new Error(d?.error ?? "The prices did not load");
  return d as T;
}
export function useMarket<T>(path: string | null) {
  const [s, set] = useState<{ path: string | null; data: T | null; error: string | null }>({ path: null, data: null, error: null });
  const [n, again] = useState(0);
  useEffect(() => {
    if (!path) return;
    let live = true;
    market<T>(path).then((data) => live && set({ path, data, error: null }), (e) => live && set({ path, data: null, error: String((e as Error).message) }));
    return () => { live = false; };
  }, [path, n]);
  return s.path === path ? { data: s.data, error: s.error, reload: () => again((x) => x + 1) } : { data: null, error: null, reload: () => again((x) => x + 1) };
}
/** NVDA for YAHOO:NVDA, TITAN for YAHOO:TITAN.NS. */
export const ticker = (s: string) => s.replace(/^[A-Z]+:/, "").replace(/\.(NS|BO)$/, "");
export const yahoo = (s: string) => s.replace(/^YAHOO:/, "");
/** What people see for a stock, and what the chart opens. */
export type Hit = { symbol: string; name: string; type: string; exchange: string };
