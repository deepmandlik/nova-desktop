import fs from "node:fs";
import path from "node:path";
import { app, BrowserWindow, ipcMain, Notification, shell } from "electron";
import { emailSignIn, emailSignUp, handleCallback, localUser, resetPassword, signIn, signOut, updatePassword } from "./auth";
import { chartUrl } from "./chart";
import { Engine, startEngine } from "./engine";
import { dropKey, readKeys, saveKey } from "./keys";
import { listen, stopListening } from "./listen";

let engine: Engine | null = null;
let win: BrowserWindow | null = null;
let bootError: string | null = null;
let quitting = false;
let chartAt: string | null = null;
const engineLog: string[] = [];

/** Starts the engine; on failure keeps the reason so the UI can show the error screen instead of a blank window. */
async function boot() {
  bootError = null;
  try {
    engine = await startEngine((l) => { engineLog.push(l); if (engineLog.length > 200) engineLog.shift(); if (process.env.NOVA_DEV) process.stdout.write("[engine] " + l); });
    engine.proc.once("exit", (code) => {
      if (quitting) return;
      engine = null;
      bootError = `Nova's engine stopped (exit code ${code ?? "unknown"}).`;
      win?.webContents.send("engine:lost", bootError);
    });
    // The engine keeps keys in memory only, so it gets them again at every start.
    for (const [provider, key] of Object.entries(readKeys())) await api("POST", "/v1/brain/key", { provider, key, test: false }).catch(() => {});
  } catch (e) {
    engine = null;
    bootError = (e as Error).message || "Nova's engine did not start.";
  }
  return { ok: !bootError, error: bootError };
}

function loadEnv() {
  // Release builds carry the OAuth client IDs in oauth.json (written at build time); dev reads apps/desktop/.env.
  const baked = path.join(__dirname, "oauth.json");
  if (fs.existsSync(baked)) for (const [k, v] of Object.entries(JSON.parse(fs.readFileSync(baked, "utf8")))) process.env[k] ??= String(v);
  const f = path.resolve(__dirname, "../.env");
  if (!fs.existsSync(f)) return;
  for (const line of fs.readFileSync(f, "utf8").split("\n")) {
    const m = line.match(/^([A-Z_]+)=(.*)$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
  }
}

async function api(method: string, route: string, body?: unknown) {
  if (!engine) throw new Error("ENGINE_DOWN: Nova's engine is not running.");
  const r = await fetch(engine.url + route, {
    signal: AbortSignal.timeout(route.startsWith("/v1/claude/mcp") || route.startsWith("/v1/brain/") ? 200_000 : 60_000),
    method,
    headers: { Authorization: `Bearer ${engine.token}`, "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await r.json().catch(() => null);
  if (!r.ok) {
    const d = data?.detail;
    // Structured errors keep their code so the UI can pick the right recovery screen.
    throw new Error(typeof d === "object" && d ? `${d.code}: ${d.message}` : d ?? `HTTP ${r.status}`);
  }
  return data;
}

/** Only the chart may open its own windows. Any other link goes to the user's browser. */
function guard(w: BrowserWindow) {
  w.webContents.setWindowOpenHandler(({ url }) => {
    if (chartAt && url.startsWith(`${chartAt}/?popout=1`)) return { action: "allow", overrideBrowserWindowOptions: { width: 1100, height: 720, titleBarStyle: "default", backgroundColor: "#1E1E1E", webPreferences: { preload: undefined, contextIsolation: true, sandbox: true } } };
    if (/^https?:/.test(url)) shell.openExternal(url);
    return { action: "deny" };
  });
}

function createWindow() {
  win = new BrowserWindow({
    width: 1440, height: 900, minWidth: 1100, minHeight: 720, titleBarStyle: "hiddenInset", backgroundColor: "#FCFCFD", trafficLightPosition: { x: 20, y: 17 },
    webPreferences: { preload: path.join(__dirname, "preload.js"), contextIsolation: true, sandbox: true, additionalArguments: process.env.NOVA_DEV ? ["--nova-dev"] : [] },
  });
  guard(win);
  // Tab keys work wherever the focus is, also inside the chart's frame.
  win.webContents.on("before-input-event", (e, k) => {
    if (k.type !== "keyDown" || k.isAutoRepeat || k.alt) return;
    const key = k.key.toLowerCase(), what = k.meta && !k.shift ? { t: "new", w: "close" }[key] : k.control && key === "tab" ? (k.shift ? "prev" : "next") : undefined;
    if (what) { e.preventDefault(); win?.webContents.send("tab:key", what); }
  });
  // A chart moved to its own window follows the same rule.
  win.webContents.on("did-create-window", (w) => guard(w));
  if (process.env.NOVA_DEV) win.loadURL("http://localhost:5173");
  else win.loadFile(path.join(__dirname, "../dist/index.html"));
}

// The chart runs in a frame and in its own windows. Both must see the same saved charts, scripts and alerts.
app.commandLine.appendSwitch("disable-features", "ThirdPartyStoragePartitioning");
if (!app.requestSingleInstanceLock()) app.quit();
if (process.defaultApp && process.argv[1]) app.setAsDefaultProtocolClient("nova", process.execPath, [path.resolve(process.argv[1])]);
else app.setAsDefaultProtocolClient("nova");
app.on("open-url", (e, url) => { e.preventDefault(); if (url.startsWith("nova://auth-callback")) onAuthLink(url); });

/** Email confirmation and password-reset links arrive here with no sign-in in progress. */
async function onAuthLink(url: string) {
  win?.show(); win?.focus();
  const r = await handleCallback(url);
  if (r.user) { const saved = await api("POST", "/v1/auth/user", r.user).catch(() => r.user); win?.webContents.send("auth:changed", { user: saved, recovery: r.recovery }); }
  else if (r.error) win?.webContents.send("auth:changed", { error: r.error });
}

app.whenReady().then(async () => {
  loadEnv();
  await boot();
  ipcMain.handle("app:boot", () => ({ ok: !bootError && !!engine, error: bootError }));
  ipcMain.handle("app:retry", async () => { engine?.proc.kill(); engine = null; return boot(); });
  ipcMain.handle("app:log", () => engineLog.slice(-60).join(""));
  // Only these routes are reachable from the UI. The renderer never sees the token.
  ipcMain.handle("api", (_e, method: string, route: string, body?: unknown) => {
    if (!/^\/v1\/[a-z0-9_/-]*(\?[\w=&.-]*)?$/i.test(route)) throw new Error("bad route");
    return api(method, route, body);
  });
  ipcMain.handle("key:save", async (_e, provider: string, key: string) => {
    const r = await api("POST", "/v1/brain/key", { provider, key }); // tested with the provider before it is kept
    saveKey(provider, key);
    return r;
  });
  ipcMain.handle("key:drop", async (_e, provider: string) => { dropKey(provider); return api("POST", "/v1/brain/key/forget", { kind: "key", provider }); });
  ipcMain.handle("auth:configured", () => ({ google: true, apple: true }));
  ipcMain.handle("auth:signin", async (_e, provider: "google" | "apple") => api("POST", "/v1/auth/user", await signIn(provider)));
  ipcMain.handle("auth:email-in", async (_e, email: string, password: string) => api("POST", "/v1/auth/user", await emailSignIn(email, password)));
  ipcMain.handle("auth:email-up", async (_e, name: string, email: string, password: string) => {
    const r = await emailSignUp(name, email, password);
    return r.user ? { user: await api("POST", "/v1/auth/user", r.user) } : r;
  });
  ipcMain.handle("auth:reset", (_e, email: string) => resetPassword(email));
  ipcMain.handle("auth:password", (_e, password: string) => updatePassword(password));
  ipcMain.handle("auth:local", () => api("POST", "/v1/auth/user", localUser()));
  ipcMain.handle("auth:signout", () => signOut());
  ipcMain.handle("notify", (_e, title: string, body: string) => new Notification({ title, body }).show());
  ipcMain.handle("chart:url", async () => (chartAt = await chartUrl()));
  ipcMain.handle("voice:listen", (e, hold) => listen((h) => { if (!e.sender.isDestroyed()) e.sender.send("voice:heard", h); }, hold === true));
  ipcMain.handle("voice:stop", (_e, cancel: boolean) => stopListening(!!cancel));
  ipcMain.handle("app:version", () => app.getVersion());
  createWindow();
});

app.on("window-all-closed", () => app.quit());
app.on("before-quit", () => { quitting = true; stopListening(true); engine?.proc.kill(); });
