import { ChildProcess, spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { app } from "electron";

export type Heard = { ready?: boolean; level?: number; text?: string; done?: boolean; cancelled?: boolean; error?: string };
const SAY: Record<string, string> = {
  speech_denied: "Nova may not use speech recognition yet. Turn it on in System Settings, Privacy and Security, Speech Recognition.",
  mic_denied: "Nova may not use the microphone yet. Turn it on in System Settings, Privacy and Security, Microphone.",
  no_mic: "No microphone was found. Connect one and try again.",
  no_local_speech: "Your Mac has no offline English speech yet. Turn on Dictation in System Settings, Keyboard, then try again.",
  unavailable: "Speech recognition is not ready on this Mac. Try again in a moment.",
  nothing: "I did not hear anything. Try again.",
};
let now: { proc: ChildProcess; end: (h: Heard) => void } | null = null;

/** Listens until you stop talking, or with `hold` until you let go of the key. Speech is turned into words on this Mac only. */
export function listen(tell: (h: Heard) => void, hold = false) {
  stopListening(true);
  const bin = app.isPackaged ? path.join(process.resourcesPath, "nova-listen") : path.join(__dirname, "../build/bin/nova-listen");
  if (!fs.existsSync(bin)) return tell({ done: true, error: "Voice is not part of this build of Nova." });
  const proc = spawn(bin, [app.getSystemLocale(), ...(hold ? ["hold"] : [])], { stdio: ["pipe", "pipe", "ignore"] });
  let over = false, rest = "";
  const end = (h: Heard) => { if (over) return; over = true; if (now?.proc === proc) now = null; proc.stdin?.destroy(); proc.kill(); tell({ ...h, done: true }); };
  now = { proc, end };
  proc.stdin?.on("error", () => {});
  proc.stdout?.on("data", (b: Buffer) => {
    const lines = (rest + b.toString("utf8")).split("\n"); rest = lines.pop() ?? "";
    for (const l of lines) {
      let m: Heard; try { m = JSON.parse(l); } catch { continue; }
      if (over) return;
      if (m.error) end({ error: SAY[m.error] ?? SAY.unavailable });
      else if (m.done) end({ text: m.text });
      else if (m.text) tell({ text: m.text });
      else if (m.ready) tell({ ready: true });
      else if (typeof m.level === "number") tell({ level: m.level });
    }
  });
  proc.on("error", () => end({ error: SAY.unavailable }));
  // macOS ends the program when the app around it may not ask for speech (a development run).
  proc.on("exit", () => end({ error: app.isPackaged ? SAY.unavailable : "Voice works in the Nova app, not in a development run." }));
}

export function stopListening(cancel: boolean) {
  if (!now) return;
  if (cancel) now.end({ cancelled: true }); else now.proc.stdin?.write("stop\n");
}
