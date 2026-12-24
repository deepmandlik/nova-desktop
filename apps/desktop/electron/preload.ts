import { contextBridge, ipcRenderer } from "electron";

contextBridge.exposeInMainWorld("nova", {
  api: (method: string, route: string, body?: unknown) => ipcRenderer.invoke("api", method, route, body),
  authConfigured: () => ipcRenderer.invoke("auth:configured"),
  signIn: (provider: "google" | "apple") => ipcRenderer.invoke("auth:signin", provider),
  emailSignIn: (email: string, password: string) => ipcRenderer.invoke("auth:email-in", email, password),
  emailSignUp: (name: string, email: string, password: string) => ipcRenderer.invoke("auth:email-up", name, email, password),
  resetPassword: (email: string) => ipcRenderer.invoke("auth:reset", email),
  updatePassword: (password: string) => ipcRenderer.invoke("auth:password", password),
  onAuthChanged: (cb: (e: unknown) => void) => { const h = (_: unknown, e: unknown) => cb(e); ipcRenderer.on("auth:changed", h); return () => ipcRenderer.removeListener("auth:changed", h); },
  localSignIn: () => ipcRenderer.invoke("auth:local"),
  signOut: () => ipcRenderer.invoke("auth:signout"),
  saveKey: (provider: string, key: string) => ipcRenderer.invoke("key:save", provider, key),
  dropKey: (provider: string) => ipcRenderer.invoke("key:drop", provider),
  notify: (title: string, body: string) => ipcRenderer.invoke("notify", title, body),
  version: () => ipcRenderer.invoke("app:version"),
  boot: () => ipcRenderer.invoke("app:boot"),
  retry: () => ipcRenderer.invoke("app:retry"),
  log: () => ipcRenderer.invoke("app:log"),
  onEngineLost: (cb: (msg: string) => void) => { const h = (_: unknown, m: string) => cb(m); ipcRenderer.on("engine:lost", h); return () => ipcRenderer.removeListener("engine:lost", h); },
  dev: process.argv.includes("--nova-dev"),
});
