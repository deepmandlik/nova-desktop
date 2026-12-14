/**
 * Sign-in through Supabase Auth (project "nova-cloud"). Supabase hosts the Apple and Google flows;
 * the app opens the system browser with PKCE and gets the code back on nova://auth-callback.
 * Only the login lives in Supabase. Portfolio data stays in the local SQLite database.
 */
import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { app, safeStorage, shell } from "electron";

export type SignedInUser = { id: string; provider: string; email?: string; name?: string };

// Public by design: the project URL and publishable key are meant to ship inside apps.
const DEFAULT_URL = "https://kctfsmrpieoenjuvvoyi.supabase.co";
const DEFAULT_KEY = "sb_publishable_4oFL1Wp9yMmuwfuXPO-oJA_4uDAwJzZ";
export const REDIRECT = "nova://auth-callback";

/** Session storage encrypted with the macOS Keychain-backed safeStorage. */
function fileStorage() {
  const file = path.join(app.getPath("userData"), "auth.bin");
  const read = (): Record<string, string> => {
    try {
      const raw = fs.readFileSync(file);
      return JSON.parse(safeStorage.isEncryptionAvailable() ? safeStorage.decryptString(raw) : raw.toString());
    } catch {
      return {};
    }
  };
  const write = (d: Record<string, string>) => {
    const s = JSON.stringify(d);
    fs.writeFileSync(file, safeStorage.isEncryptionAvailable() ? safeStorage.encryptString(s) : Buffer.from(s));
  };
  return {
    getItem: (k: string) => read()[k] ?? null,
    setItem: (k: string, v: string) => write({ ...read(), [k]: v }),
    removeItem: (k: string) => { const d = read(); delete d[k]; write(d); },
  };
}

let client: SupabaseClient | null = null;
export function supabase() {
  client ??= createClient(process.env.SUPABASE_URL || DEFAULT_URL, process.env.SUPABASE_PUBLISHABLE_KEY || DEFAULT_KEY, {
    auth: { flowType: "pkce", persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storage: fileStorage() },
  });
  return client;
}

const toUser = (u: { id: string; email?: string; app_metadata: Record<string, unknown>; user_metadata: Record<string, unknown> }): SignedInUser => ({
  id: `supabase|${u.id}`,
  provider: String(u.app_metadata.provider ?? "supabase"),
  email: u.email,
  name: (u.user_metadata.full_name ?? u.user_metadata.name) as string | undefined,
});

let pending: { resolve: (u: SignedInUser) => void; reject: (e: Error) => void } | null = null;

export async function signIn(provider: "google" | "apple"): Promise<SignedInUser> {
  const { data, error } = await supabase().auth.signInWithOAuth({ provider, options: { redirectTo: REDIRECT, skipBrowserRedirect: true } });
  if (error || !data.url) throw new Error(error?.message ?? "could not start sign-in");
  await shell.openExternal(data.url);
  return new Promise((resolve, reject) => {
    pending = { resolve, reject };
    setTimeout(() => { if (pending) { pending.reject(new Error("Sign-in timed out. Try again.")); pending = null; } }, 5 * 60_000);
  });
}

/** Handles nova://auth-callback?code=… (or ?error_description=…) from the browser. */
export async function handleCallback(url: string) {
  const p = pending;
  pending = null;
  if (!p) return;
  const u = new URL(url);
  const err = u.searchParams.get("error_description") ?? new URLSearchParams(u.hash.slice(1)).get("error_description");
  if (err) return p.reject(new Error(err));
  const code = u.searchParams.get("code");
  if (!code) return p.reject(new Error("No sign-in code came back."));
  const { data, error } = await supabase().auth.exchangeCodeForSession(code);
  if (error || !data.user) return p.reject(new Error(error?.message ?? "sign-in failed"));
  p.resolve(toUser(data.user));
}

export async function currentUser(): Promise<SignedInUser | null> {
  const { data } = await supabase().auth.getSession();
  return data.session ? toUser(data.session.user) : null;
}

export async function signOut() {
  await supabase().auth.signOut().catch(() => {});
}

/** No account: everything stays on this Mac. */
export function localUser(): SignedInUser {
  return { id: `local|${randomUUID()}`, provider: "local", name: "On this Mac" };
}
