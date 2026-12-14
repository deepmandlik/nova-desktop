import { contextBridge, ipcRenderer } from "electron";

contextBridge.exposeInMainWorld("nova", {
  api: (method: string, route: string, body?: unknown) => ipcRenderer.invoke("api", method, route, body),
  authConfigured: () => ipcRenderer.invoke("auth:configured"),
  signIn: (provider: "google" | "apple") => ipcRenderer.invoke("auth:signin", provider),
  devSignIn: () => ipcRenderer.invoke("auth:dev"),
  notify: (title: string, body: string) => ipcRenderer.invoke("notify", title, body),
  version: () => ipcRenderer.invoke("app:version"),
  dev: process.argv.includes("--nova-dev"),
});
