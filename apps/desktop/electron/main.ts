import fs from "node:fs";
import path from "node:path";
import { app, BrowserWindow, ipcMain, Notification, shell } from "electron";
import { emailSignIn, emailSignUp, handleCallback, localUser, resetPassword, signIn, signOut, updatePassword } from "./auth";
import { Engine, startEngine } from "./engine";

let engine: Engine | null = null;
let win: BrowserWindow | null = null;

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
  if (!engine) throw new Error("engine not running");
  const r = await fetch(engine.url + route, {
    method,
    headers: { Authorization: `Bearer ${engine.token}`, "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await r.json().catch(() => null);
  if (!r.ok) throw new Error(data?.detail ?? `HTTP ${r.status}`);
  return data;
}

function createWindow() {
  win = new BrowserWindow({
    width: 1440, height: 900, minWidth: 1100, minHeight: 720, titleBarStyle: "hiddenInset", backgroundColor: "#F6F6F8",
    webPreferences: { preload: path.join(__dirname, "preload.js"), contextIsolation: true, sandbox: true, additionalArguments: process.env.NOVA_DEV ? ["--nova-dev"] : [] },
  });
  win.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: "deny" }; });
  if (process.env.NOVA_DEV) win.loadURL("http://localhost:5173");
  else win.loadFile(path.join(__dirname, "../dist/index.html"));
}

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
  engine = await startEngine((l) => process.env.NOVA_DEV && process.stdout.write("[engine] " + l));
  // Only these routes are reachable from the UI. The renderer never sees the token.
  ipcMain.handle("api", (_e, method: string, route: string, body?: unknown) => {
    if (!/^\/v1\/[a-z0-9_/-]*(\?[\w=&.-]*)?$/i.test(route)) throw new Error("bad route");
    return api(method, route, body);
  });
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
  ipcMain.handle("app:version", () => app.getVersion());
  createWindow();
});

app.on("window-all-closed", () => app.quit());
app.on("before-quit", () => engine?.proc.kill());
