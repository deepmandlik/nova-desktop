import fs from "node:fs";
import path from "node:path";
import { app, BrowserWindow, ipcMain, Notification, shell } from "electron";
import { configured, handleAppleCallback, signInWithApple, signInWithGoogle } from "./auth";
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
app.setAsDefaultProtocolClient("nova");
app.on("open-url", (e, url) => { e.preventDefault(); if (url.startsWith("nova://auth/apple")) handleAppleCallback(url); });

app.whenReady().then(async () => {
  loadEnv();
  engine = await startEngine((l) => process.env.NOVA_DEV && process.stdout.write("[engine] " + l));
  // Only these routes are reachable from the UI. The renderer never sees the token.
  ipcMain.handle("api", (_e, method: string, route: string, body?: unknown) => {
    if (!/^\/v1\/[a-z0-9_/-]*(\?[\w=&.-]*)?$/i.test(route)) throw new Error("bad route");
    return api(method, route, body);
  });
  ipcMain.handle("auth:configured", () => configured());
  ipcMain.handle("auth:signin", async (_e, provider: "google" | "apple") => {
    const u = provider === "google" ? await signInWithGoogle() : await signInWithApple();
    win?.focus();
    return api("POST", "/v1/auth/user", u);
  });
  ipcMain.handle("auth:dev", () => api("POST", "/v1/auth/user", { id: "local|dev", provider: "local", name: "Developer" }));
  ipcMain.handle("notify", (_e, title: string, body: string) => new Notification({ title, body }).show());
  ipcMain.handle("app:version", () => app.getVersion());
  createWindow();
});

app.on("window-all-closed", () => app.quit());
app.on("before-quit", () => engine?.proc.kill());
