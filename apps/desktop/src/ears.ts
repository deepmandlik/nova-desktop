import { api, errCode } from "./api";
import { hush, voiceStatus } from "./voice";

/** Listening. The microphone is open only while the red button is on, and the words are made by the engine on this Mac. */
export type Heard = { ready?: boolean; level?: number; text?: string; done?: boolean; cancelled?: boolean; error?: string };
const RATE = 16000, LONGEST = 45;
let now: { stop: (cancel: boolean) => void } | null = null;

export const level = (a: Float32Array) => { let s = 0; for (const x of a) s += x * x; return Math.max(0, Math.min(1, (20 * Math.log10(Math.max(Math.sqrt(s / (a.length || 1)), 1e-6)) + 52) / 40)); };
/** 16 bit sound as text, for the engine. */
export function pcm64(chunks: Float32Array[]): string {
  const n = chunks.reduce((s, c) => s + c.length, 0), out = new Int16Array(n);
  let i = 0; for (const c of chunks) for (const x of c) out[i++] = Math.max(-1, Math.min(1, x)) * 32767;
  const b = new Uint8Array(out.buffer); let s = "";
  for (let k = 0; k < b.length; k += 32768) s += String.fromCharCode(...b.subarray(k, k + 32768));
  return btoa(s);
}
/** Any speed down to 16 kHz: each new sample is the average of the old ones it covers. */
export function down(a: Float32Array, from: number): Float32Array {
  if (from === RATE) return a.slice();
  const k = from / RATE, out = new Float32Array(Math.floor(a.length / k));
  for (let i = 0; i < out.length; i++) { const s = Math.floor(i * k), e = Math.max(s + 1, Math.floor((i + 1) * k)); let sum = 0; for (let j = s; j < e; j++) sum += a[j]; out[i] = sum / (e - s); }
  return out;
}
/** When you have stopped talking: after speech, `gap` seconds clearly quieter than your voice. Learns how loud the room is. */
export function endpoint(gap = 1.3) {
  let floor = 1, peak = 0, spoke = 0, silent = 0, total = 0;
  return (lv: number, sec: number): "go" | "end" | "nothing" => {
    total += sec; floor = Math.min(floor + 0.02 * sec, lv < floor ? lv : floor + (lv - floor) * 0.02); peak = Math.max(peak * (1 - 0.02 * sec), lv);
    const talking = lv > Math.max(0.18, floor + 0.12) && lv > floor + (peak - floor) * 0.3;
    if (talking) { spoke += sec; silent = 0; } else silent += sec;
    if (spoke < 0.25) return total > 8 ? "nothing" : "go";
    return silent > gap || total > LONGEST ? "end" : "go";
  };
}

const MIC: Record<string, string> = {
  NotAllowedError: "The microphone is blocked. Allow it for Nova in your Mac's System Settings, under Privacy and Security, Microphone.",
  NotFoundError: "No microphone was found. Connect one and try again.", NotReadableError: "Another app is using the microphone. Close it and try again.",
};
const blocked = () => (window.nova.dev ? "This window may not use the microphone. Open Nova in Chrome or in the Nova app and allow the microphone there." : MIC.NotAllowedError);

export function stopListening(cancel: boolean) { if (now) now.stop(cancel); else window.nova.stopListening(cancel); }

/** Listens until you stop talking, or with `hold` until you let go of the key. */
export async function listen(tell: (h: Heard) => void, hold = false): Promise<void> {
  now?.stop(true); hush();
  let over = false, early: "stop" | "cancel" | null = null;
  const mine = { stop: (c: boolean) => { early = c ? "cancel" : "stop"; } }; // pressed again before the microphone is on
  now = mine;
  const st = await voiceStatus(true);
  if (early) { if (now === mine) now = null; return tell({ done: true, cancelled: true }); }
  if (!st?.ears) { // the Mac's own speech recognition, inside the app
    now = null;
    if (window.nova.dev) return tell({ done: true, error: "Download Nova's voice first. It also lets Nova hear you." });
    return window.nova.listen(hold);
  }
  let stream: MediaStream;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); }
  catch (e) { if (now === mine) now = null; const n = (e as Error).name; return tell({ done: true, error: n === "NotAllowedError" ? blocked() : MIC[n] ?? "The microphone did not start. Try again." }); }
  const ctx = new AudioContext(), src = ctx.createMediaStreamSource(stream), tap = ctx.createScriptProcessor(2048, 1, 1), heard: Float32Array[] = [], ended = endpoint();
  await ctx.resume().catch(() => {});
  api.post("/v1/voice/warm").catch(() => {});
  let busy = false, asked = 0, text = "", secs = 0;
  const words = async () => (await api.post<{ text: string }>("/v1/voice/hear", { pcm: pcm64(heard) })).text;
  const close = () => { over = true; if (now === mine) now = null; tap.onaudioprocess = null; tap.disconnect(); src.disconnect(); stream.getTracks().forEach((t) => t.stop()); ctx.close().catch(() => {}); };
  const finish = async (cancel: boolean, nothing = false) => {
    if (over) return;
    close();
    if (cancel) return tell({ done: true, cancelled: true });
    if (nothing) return tell({ done: true, error: "I did not hear anything. Check that the right microphone is on, and try again." });
    try { const said = await words(); tell(said ? { done: true, text: said } : { done: true, error: "I did not catch that. Try again." }); } catch (e) { tell({ done: true, error: errCode(e).message }); }
  };
  mine.stop = (c) => { finish(c); };
  tap.onaudioprocess = (e) => {
    const a = down(e.inputBuffer.getChannelData(0), ctx.sampleRate), lv = level(a), sec = a.length / RATE;
    heard.push(a); secs += sec; tell({ level: lv });
    const s = ended(lv, sec);
    if (hold ? secs > LONGEST : s !== "go") { finish(false, s === "nothing"); return; }
    // The words so far, about once a second, while you are still talking.
    if (!busy && secs > 0.8 && secs - asked > 0.9) { busy = true; asked = secs; words().then((t) => { if (!over && t && t !== text) tell({ text: (text = t) }); }).catch(() => {}).finally(() => { busy = false; }); }
  };
  src.connect(tap); tap.connect(ctx.destination);
  tell({ ready: true });
  if (early) finish(early === "cancel");
}
