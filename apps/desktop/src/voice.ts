import { api } from "./api";

/** Nova's voice. Its own voice runs in the engine on this Mac; until that is downloaded, the Mac's voices speak. Nothing is sent anywhere. */
export type VoiceStatus = { voice: boolean; ears: boolean; busy: boolean; got: number; left: number; total: number; error: string | null; voices: { id: string; name: string; note: string }[] };
let status: VoiceStatus | null = null;
export const voiceStatus = async (fresh = false) => { if (fresh || !status) status = await api.get<VoiceStatus>("/v1/voice").catch(() => status); return status; };

/** On until you mute it. */
export const voiceOn = () => localStorage.getItem("voice.speak") !== "0";
export const setVoiceOn = (on: boolean) => { localStorage.setItem("voice.speak", on ? "1" : "0"); if (!on) hush(); };
/** Which voice: one of Nova's own (F2, M1 and so on), or "mac". */
export const novaVoice = () => localStorage.getItem("voice.nova") ?? "F2";
export const speed = () => Number(localStorage.getItem("voice.rate") ?? "1") || 1;

/** On-device English voices, best first. The Mac also ships novelty voices, which would be a strange way to hear about your money. */
const ODD = /^(albert|bad news|bahh|bells|boing|bubbles|cellos|good news|jester|organ|superstar|trinoids|whisper|wobble|zarvox|fred|junior|kathy|ralph|deranged|hysterical|pipe organ|princess|bruce|agnes|vicki|victoria|eddy|flo|grandma|grandpa|reed|rocko|sandy|shelley)\b/i;
export function voices(): SpeechSynthesisVoice[] {
  const seen = new Set<string>(), rank = (v: SpeechSynthesisVoice) => (/premium/i.test(v.name) ? 0 : /enhanced/i.test(v.name) ? 1 : v.name.startsWith("Samantha") ? 2 : 3);
  return (window.speechSynthesis?.getVoices() ?? []).filter((v) => v.localService && v.lang.startsWith("en") && !ODD.test(v.name))
    .filter((v) => !seen.has(v.voiceURI) && seen.add(v.voiceURI)).sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
}

/** Drops markdown marks and stops after a few sentences: long answers are for reading. */
export function spoken(text: string, max = 400): string {
  const t = text.replace(/```[\s\S]*?```/g, " ").replace(/\[([^\]]+)\]\([^)]*\)/g, "$1").replace(/^\s*(#+|[-*•]|\d+\.)\s+/gm, "").replace(/[*_`|]/g, "").replace(/\s+/g, " ").trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max), end = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("? "), cut.lastIndexOf("! "));
  return (end > 80 ? cut.slice(0, end + 1) : cut.slice(0, cut.lastIndexOf(" ")) + ".") + " The rest is on screen.";
}

/** Sentences joined up to a length the voice makes quickly, so the first words come soon. */
export function parts(text: string, max = 170): string[] {
  const out: string[] = [];
  for (const s of text.split(/(?<=[.!?])\s+/)) { const last = out[out.length - 1]; if (last && out.length > 1 && last.length + s.length < max) out[out.length - 1] = `${last} ${s}`; else if (s.trim()) out.push(s.trim()); }
  return out;
}

let ctx: AudioContext | null = null, turn = 0, quiet: (() => void) | null = null;
const made = new Map<string, Promise<AudioBuffer>>();
const audio = () => (ctx ??= new AudioContext());
export const bytes = (b64: string) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));

function sound(text: string): Promise<AudioBuffer> {
  const key = `${novaVoice()}|${speed()}|${text}`, have = made.get(key);
  if (have) return have;
  const p = api.post<{ wav: string }>("/v1/voice/say", { text, voice: novaVoice(), speed: speed() }).then((r) => audio().decodeAudioData(bytes(r.wav).buffer));
  p.catch(() => made.delete(key));
  made.set(key, p);
  if (made.size > 30) made.delete(made.keys().next().value!);
  return p;
}
const own = async () => novaVoice() !== "mac" && !!(await voiceStatus())?.voice;

/** Makes the sound for what Nova says next, so there is no gap. */
export async function prepare(text: string) { if (await own()) for (const x of parts(spoken(text)).slice(0, 2)) await sound(x).catch(() => {}); }

export function hush() { turn++; window.speechSynthesis?.cancel(); quiet?.(); quiet = null; }

/** Speaks, and resolves when it is over: true when it was said to the end, false when it was cut short or could not be said. */
export async function say(text: string): Promise<boolean> {
  hush();
  const me = turn, clean = spoken(text);
  if (!(await own())) return me === turn && macSay(clean, me);
  try {
    if (audio().state === "suspended") await Promise.race([audio().resume(), new Promise((r) => setTimeout(r, 800))]);
    if (audio().state !== "running") return false; // the page may not play sound before the first click
    const list = parts(clean);
    for (let i = 0; i < list.length; i++) {
      const now = sound(list[i]);
      if (list[i + 1]) now.then(() => sound(list[i + 1])).catch(() => {});
      const buf = await now;
      if (me !== turn) return false;
      await new Promise<void>((ok) => { const src = audio().createBufferSource(); src.buffer = buf; src.connect(audio().destination); src.onended = () => ok(); quiet = () => { try { src.stop(); } catch { /* already over */ } ok(); }; src.start(); });
      if (me !== turn) return false;
    }
    quiet = null;
    return true;
  } catch { return me === turn && macSay(clean, me); }
}

function macSay(text: string, me: number): Promise<boolean> {
  if (!window.speechSynthesis) return Promise.resolve(false);
  return new Promise((ok) => {
    const u = new SpeechSynthesisUtterance(text), v = voices().find((x) => x.voiceURI === localStorage.getItem("voice.name")) ?? voices()[0];
    if (v) { u.voice = v; u.lang = v.lang; }
    u.rate = speed(); u.onend = () => ok(me === turn); u.onerror = () => ok(false); quiet = () => ok(false);
    window.speechSynthesis.speak(u);
  });
}
