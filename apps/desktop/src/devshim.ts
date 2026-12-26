/** Dev only: lets the UI run in a plain browser against an engine started with NOVA_DEV_ORIGIN. Never bundled into the app's behaviour (Electron always provides window.nova). */
export function installDevShim() {
  const url = import.meta.env.VITE_NOVA_ENGINE as string | undefined;
  const token = import.meta.env.VITE_NOVA_TOKEN as string | undefined;
  if (!url) return;
  const api = async (method: string, route: string, body?: unknown) => {
    if (route === "/v1/auth/user" && method === "GET" && new URLSearchParams(location.search).has("new")) return null; // ?new shows the first-run screens
    const r = await fetch(url + route, { method, headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
    const d = await r.json().catch(() => null);
    if (!r.ok) { const x = d?.detail; throw new Error(typeof x === "object" && x ? `${x.code}: ${x.message}` : x ?? `HTTP ${r.status}`); }
    return d;
  };
  const user = { id: "dev", provider: "local", name: "Dev" };
  const fail = new URLSearchParams(location.search).get("fail");
  (window as unknown as { nova: unknown }).nova = {
    api, authConfigured: async () => ({ google: false, apple: false }), signIn: async () => user, localSignIn: () => api("POST", "/v1/auth/user", user),
    emailSignIn: async () => user, emailSignUp: async () => ({ user }), resetPassword: async () => {}, updatePassword: async () => {},
    onAuthChanged: () => () => {}, signOut: async () => {}, saveKey: (provider: string, key: string) => api("POST", "/v1/brain/key", { provider, key }), dropKey: (provider: string) => api("POST", "/v1/brain/key/forget", { kind: "key", provider }), notify: async () => {}, version: async () => "dev", chart: async () => (import.meta.env.VITE_NOVA_CHART as string | undefined) ?? "http://127.0.0.1:47831",
    boot: async () => (fail === "engine" ? { ok: false, error: "Nova engine did not start" } : { ok: true, error: null }),
    retry: async () => ({ ok: true, error: null }), log: async () => "[engine] dev shim: no log", onEngineLost: () => () => {}, dev: true,
    listen: async () => { throw new Error("Download Nova's voice first. It also lets Nova hear you."); }, stopListening: async () => {}, onHeard: () => () => {}, onKey: () => () => {},
  };
}
