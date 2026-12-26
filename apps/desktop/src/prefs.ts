import { useEffect, useState } from "react";

/** The chart's own settings. They live in the chart, and Settings shows and changes them from here. */
export type Prefs = { types: { value: string; label: string }[]; type: string; up: string; down: string; custom: boolean; logos: boolean; tz: string; zones: { value: string; label: string }[]; future: number; ranges: boolean; earnings: boolean; dividends: boolean; splits: boolean;
  mcp: boolean | null; mcpText: string | null; history: { auto: boolean; cap: number; caps: number[]; used: string } | null };
export type PrefKey = "type" | "up" | "down" | "colours" | "logos" | "tz" | "future" | "ranges" | "earnings" | "dividends" | "splits" | "mcp" | "historyAuto" | "historyCap" | "historyDelete" | "export" | "import";
let send: ((m: object) => void) | null = null, last: Prefs | null = null;
const seen = new Set<(p: Prefs | null) => void>();
const tell = () => seen.forEach((f) => f(last));

/** Called by the chart's frame: when it is ready, when it goes, and when it answers. */
export function linkPrefs(f: ((m: object) => void) | null) { send = f; if (!f) last = null; tell(); if (seen.size) f?.({ type: "prefs" }); }
export function gotPrefs(p: Prefs) { last = p; tell(); }

export function usePrefs() {
  const [p, setP] = useState<Prefs | null>(last);
  useEffect(() => { seen.add(setP); send?.({ type: "prefs" }); return () => { seen.delete(setP); }; }, []);
  return { p, set: (key: PrefKey, value?: string | number | boolean) => send?.({ type: "pref", key, value }) };
}
