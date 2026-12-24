/** Nova's voice: the Mac's own voices, played on this Mac. Nothing is sent anywhere. */
export const voiceOn = () => localStorage.getItem("voice.speak") === "1";
export const setVoiceOn = (on: boolean) => { localStorage.setItem("voice.speak", on ? "1" : "0"); if (!on) hush(); };
export const hush = () => window.speechSynthesis?.cancel();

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

export function say(text: string) {
  if (!window.speechSynthesis) return;
  hush();
  const u = new SpeechSynthesisUtterance(spoken(text));
  const v = voices().find((x) => x.voiceURI === localStorage.getItem("voice.name")) ?? voices()[0];
  if (v) { u.voice = v; u.lang = v.lang; }
  u.rate = Number(localStorage.getItem("voice.rate") ?? "1") || 1;
  window.speechSynthesis.speak(u);
}
